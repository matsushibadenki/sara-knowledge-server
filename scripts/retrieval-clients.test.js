import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function runClient(server, script, ...args) {
  const child = Bun.spawn([process.execPath, script, ...args], {
    stdout: 'pipe', stderr: 'pipe',
    env: { ...process.env, SARA_API_URL: server.url.href, SARA_API_TOKEN: 'test-token' },
  });
  const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
  return { code, stdout, stderr };
}

test('retrieval clients handle API responses and only publish a verified download', async () => {
  const id = crypto.randomUUID();
  const sha = (value) => `sha256:${createHash('sha256').update(value).digest('hex')}`;
  const payload = [
    { type: 'bundle', schema: 'sara.snapshot-stream/1', snapshot_id: id },
    ...['manifest.json', 'records.jsonl', 'sources.jsonl'].flatMap((path) => [
      { type: 'file', path }, { type: 'end', size_bytes: 0, sha256: sha('') },
    ]),
    { type: 'complete' },
  ].map((frame) => JSON.stringify(frame) + '\n').join('');
  let answerContext = {};
  let corrupt = false;
  let polled = false;
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', async fetch(request) {
    const path = new URL(request.url).pathname;
    if (request.headers.get('Authorization') !== 'Bearer test-token') return new Response(null, { status: 401 });
    if (path === '/api/v1/memory/retrieve') {
      const body = await request.json();
      return Response.json({ data: { nodes: body.start_nodes, evidence: [], ...answerContext }, meta: { truncated: false }, error: null });
    }
    if (path.endsWith('/download')) return new Response(corrupt ? payload.slice(0, -1) : payload, { headers: { 'X-Content-SHA256': sha(payload) } });
    if (request.method === 'GET') polled = true;
    return Response.json({ data: { status: polled ? 'completed' : 'queued', sha256: sha(payload) } });
  } });
  const dir = await mkdtemp(join(tmpdir(), 'sara-client-test-'));
  const run = (script, ...args) => runClient(server, script, ...args);
  try {
    const context = await run('scripts/retrieve-context.js', 'record', id);
    expect(context.code).toBe(0);
    expect(JSON.parse(context.stdout).data.nodes).toEqual([{ type: 'record', id }]);
    const prepare = () => run('scripts/retrieve-context.js', 'record', id, '--prepare-answer');
    expect((await prepare()).code).toBe(1);
    const support = { id: crypto.randomUUID(), relation_id: id, supports: true, source_title: 'Support' };
    const counter = { id: crypto.randomUUID(), relation_id: id, supports: false, source_title: 'Counter' };
    answerContext = {
      evidence: [support, counter],
      answer_guard: { decision: 'abstain', reason: 'conflicting_evidence', conflicts: [{
        relation_id: id, supporting_evidence_ids: [support.id], counterevidence_ids: [counter.id],
      }] },
    };
    const conflict = await prepare();
    expect(conflict.code).toBe(0);
    expect(JSON.parse(conflict.stdout)).toMatchObject({
      decision: 'abstain', value: 'ABSTAIN', citations: [support.id, counter.id],
      conflicts: [{ supporting: [support], counterevidence: [counter] }],
    });
    answerContext.answer_guard = { decision: 'allow_generation', reason: null, conflicts: [] };
    expect((await prepare()).code).toBe(1);
    answerContext.evidence = [support];
    const ready = await prepare();
    expect(ready.code).toBe(0);
    expect(JSON.parse(ready.stdout)).toEqual({ decision: 'allow_generation', evidence: [support] });
    const target = join(dir, 'bundle.ndjson');
    const download = await run('scripts/download-training-bundle.js', id, id, target);
    expect(download.code).toBe(0);
    expect(await readFile(target, 'utf8')).toBe(payload);
    expect(polled).toBe(true);
    expect((await run('scripts/download-training-bundle.js', id, id, target)).code).toBe(1);
    corrupt = true;
    expect((await run('scripts/download-training-bundle.js', id, id, join(dir, 'invalid.ndjson'))).code).toBe(1);
    expect(await readdir(dir)).toEqual(['bundle.ndjson']);
  } finally {
    server.stop(true);
    await rm(dir, { recursive: true, force: true });
  }
}, 10_000);

test('edition CLI verifies exact scope and returns both pinned sources on conflict', async () => {
  const day = '2026-12-09';
  const procedure = 'archive.intake';
  const key = 'request-timeout';
  const first = {
    id: crypto.randomUUID(), version_id: crypto.randomUUID(), revision: 1,
    source_id: crypto.randomUUID(), source_revision: 2, source_url: 'https://example.test/manual/a',
    excerpt: 'Set the request timeout to 30 seconds.', procedure_id: procedure,
    effective_from: '2026-01-01', effective_until: null,
    edition_assertion: { key, value: '30000ms' }, edition_assertion_origin: 'prose',
  };
  const second = {
    ...first, id: crypto.randomUUID(), version_id: crypto.randomUUID(),
    source_id: crypto.randomUUID(), source_url: 'https://example.test/manual/b',
    excerpt: 'リクエストのタイムアウトは1分です。',
    edition_assertion: { key, value: '60000ms' },
  };
  const conflict = {
    decision: 'abstain', reason: 'conflicting_evidence', conflicts: [],
    edition_conflicts: [{ key, values: [first, second].map((row) => ({
      value: row.edition_assertion.value, edition_ids: [row.id],
    })) }],
  };
  const allowed = { decision: 'allow_generation', reason: null, conflicts: [], edition_context_ids: [first.id] };
  const withheld = (reason) => ({ decision: 'abstain', reason, conflicts: [] });
  let respond;
  let requested;
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch(request) {
    requested = new URL(request.url);
    if (request.headers.get('Authorization') !== 'Bearer test-token') return new Response(null, { status: 403 });
    if (request.method !== 'GET' || requested.pathname !== '/api/v1/search/editions') return new Response(null, { status: 404 });
    return respond();
  } });
  const reply = (data, answer_guard, overrides = {}) => Response.json({
    data, meta: { procedure_id: procedure, assertion_key: key, as_of: day, limit: 20,
      truncated: false, answer_guard, ...overrides },
    error: null,
  });
  const run = (...args) => runClient(server, 'scripts/retrieve-context.js', ...args);
  const scope = ['--procedure', procedure, '--as-of', day, '--assertion-key', key];
  const prepare = (...options) => run(...scope, '--prepare-answer', ...options);
  try {
    respond = () => reply([first, second], conflict);
    const held = await prepare();
    expect(held.code).toBe(0);
    expect(Object.fromEntries(requested.searchParams)).toEqual({
      procedure_id: procedure, as_of: day, assertion_key: key, limit: '20',
    });
    expect(JSON.parse(held.stdout)).toMatchObject({
      decision: 'abstain', value: 'ABSTAIN', reason: 'conflicting_evidence', citations: [first.id, second.id],
      edition_conflicts: [{ key, values: [{ editions: [first] }, { editions: [second] }] }],
    });
    expect(JSON.parse((await run(...scope)).stdout).meta.answer_guard).toEqual(conflict);

    respond = () => reply([first], allowed);
    const current = await prepare();
    expect(current.code).toBe(0);
    expect(JSON.parse(current.stdout)).toEqual({ decision: 'allow_generation', evidence: [first] });

    const series = '入库操作 v2';
    const { procedure_id, ...edition } = first;
    const seriesEvidence = { ...edition, edition_series: series };
    respond = () => reply([seriesEvidence], allowed, { procedure_id: undefined, edition_series: series });
    const exactSeries = await run('--edition-series', series, '--as-of', day, '--assertion-key', key, '--prepare-answer');
    expect(exactSeries.code).toBe(0);
    expect(requested.searchParams.get('edition_series')).toBe(series);
    expect(JSON.parse(exactSeries.stdout)).toEqual({ decision: 'allow_generation', evidence: [seriesEvidence] });

    respond = () => reply([], withheld('insufficient_evidence'));
    expect(JSON.parse((await prepare()).stdout)).toMatchObject({
      decision: 'abstain', reason: 'insufficient_evidence', citations: [],
    });
    respond = () => reply([first], withheld('incomplete_evidence'), { limit: 1, truncated: true });
    expect(JSON.parse((await prepare('--limit', '1')).stdout)).toMatchObject({
      decision: 'abstain', reason: 'incomplete_evidence', citations: [],
    });
    respond = () => reply([{ ...first, edition_assertion: null, edition_assertion_origin: null }], withheld('incomplete_evidence'));
    expect(JSON.parse((await prepare()).stdout)).toMatchObject({ decision: 'abstain', reason: 'incomplete_evidence' });

    for (const invalid of [
      () => reply([first, second], allowed),
      () => reply([first], allowed, { as_of: '2026-12-08' }),
      () => reply([{ ...first, procedure_id: 'different-procedure' }], allowed),
      () => reply([{ ...first, effective_until: day }], allowed),
      () => reply([{ ...first, source_revision: null }], allowed),
      () => reply([first, first], allowed),
    ]) {
      respond = invalid;
      expect(await prepare()).toMatchObject({ code: 1, stdout: '', stderr: expect.stringContaining('consistent answer guard') });
    }
    respond = () => Response.json({ error: { code: 'FORBIDDEN' } }, { status: 403 });
    expect(await prepare()).toMatchObject({ code: 1, stdout: '', stderr: expect.stringContaining('HTTP 403') });

    requested = undefined;
    expect((await prepare('--edition-series', series)).code).toBe(1);
    expect((await prepare('--limit', '101')).code).toBe(1);
    expect((await run('record', first.id, '--as-of', day)).code).toBe(1);
    expect((await run('--procedure', procedure, '--as-of', '2026-02-29')).code).toBe(1);
    expect(requested).toBeUndefined();
  } finally {
    server.stop(true);
  }
}, 10_000);
