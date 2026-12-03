import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
  async function run(script, ...args) {
    const child = Bun.spawn([process.execPath, script, ...args], {
      stdout: 'pipe', stderr: 'pipe',
      env: { ...process.env, SARA_API_URL: server.url.href, SARA_API_TOKEN: 'test-token' },
    });
    const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return { code, stdout, stderr };
  }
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
