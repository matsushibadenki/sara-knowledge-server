import { expect, test } from 'bun:test';
import { eq, sql } from 'drizzle-orm';
import { db } from '../src/db/client.js';
import { memoryRelationEvidence } from '../src/db/schema/index.js';
import { cjkQuestion } from '../src/services/cjk-search.js';
import { chunkSearchText, ENCODER, encodeSearchText } from '../src/services/search-encoder.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';
import gitManuals from './support/g3-git-development-sources.json';

const integrationTest = process.env.RUN_INTEGRATION === '1' ? test : test.skip;

integrationTest('CJK bigrams preserve run boundaries and supplementary characters', async () => {
  const lastHanPair = String.fromCodePoint(0x323AE, 0x323AF);
  const outsideRange = String.fromCodePoint(0x323B0);
  const sample = `日本語。日本語。簡体中文。简体中文。かなーか 甲X乙 𠀀𠀁😀𠀂𠀃 豈更 ${lastHanPair}${outsideRange}文`;
  const [row] = await db.execute(sql`SELECT dataset.search_cjk_bigrams(${sample}) AS grams,
    dataset.search_cjk_bigrams('ascii only') AS ascii,
    dataset.search_cjk_bigrams(NULL) AS missing`);
  expect(row.grams.toSorted()).toEqual([
    '日本', '本語', '簡体', '体中', '中文', '简体', 'かな', 'なー', 'ーか', '𠀀𠀁', '𠀂𠀃', '豈更', lastHanPair,
  ].toSorted());
  expect(row.ascii).toEqual([]);
  expect(row.missing).toBeNull();
});

integrationTest('multilingual literal search separates candidates and excludes stale confirmed knowledge', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const suffix = crypto.randomUUID();
    const write = (path, method, body) => request('/api/v1' + path, { method, headers, body: JSON.stringify(body) });
    const find = (q, mode, extra = {}) => request('/api/v1/search?' + new URLSearchParams({ q, mode, ...extra }), { headers });
    const source = (await write('/sources', 'POST', { source_type: 'manual', title: suffix })).body.data;
    const title = `再起動手順 Ｒｅｃｏｖｅｒｙ 恢复指南 ${suffix}`;
    const record = (await write('/records', 'POST', { record_type: 'plain_text', source_id: source.id, title, content: { text: title } })).body.data;
    const second = (await write('/records', 'POST', { record_type: 'plain_text', title, content: { text: title } })).body.data;
    const indexPath = `/search/records/${record.id}/versions/${record.current_version.id}/index`;
    const [indexed, concurrentIndex] = await Promise.all([write(indexPath, 'PUT', {}), write(indexPath, 'PUT', {})]);
    expect(indexed.response.status).toBe(200);
    expect(indexed.body.data.chunk_count).toBe(1);
    expect(concurrentIndex.response.status).toBe(200);
    expect(concurrentIndex.body.data).toEqual(indexed.body.data);
    expect((await write(indexPath, 'PUT', {})).body.data).toEqual(indexed.body.data);
    const hybrid = (mode) => request('/api/v1/search/hybrid?' + new URLSearchParams({ q: suffix, mode }), { headers });
    const candidates = await hybrid('candidate');
    expect(candidates.response.status).toBe(200);
    expect(candidates.body.data[0]).toMatchObject({ id: record.id, lexical_match: true });
    expect(candidates.body.data[0].similarity).toBeGreaterThan(0);
    for (const term of ['再起動', 'RECOVERY', '恢复指南']) {
      const result = await find(`${term} ${suffix}`, 'candidate', { kind: 'record' });
      expect(result.response.status).toBe(200);
      expect(result.body.data.map((row) => row.id)).toContain(record.id);
    }
    expect((await find(`% ${suffix}`, 'candidate')).body.data).toEqual([]);
    const first = await find(suffix, 'candidate', { kind: 'record', limit: '1' });
    const cursor = first.body.meta.next_cursor;
    expect(cursor).toBeTruthy();
    const next = await find(suffix, 'candidate', { kind: 'record', limit: '1', cursor });
    expect(new Set([first.body.data[0].id, next.body.data[0].id])).toEqual(new Set([record.id, second.id]));
    expect((await find(suffix, 'confirmed', { cursor })).response.status).toBe(400);

    const relation = (await write('/memory/relations', 'POST', {
      relation_uid: suffix, source_type: 'record', source_id: record.id, target_type: 'record', target_id: second.id,
      relation_type: 'references', proposal_source: 'human', verification_state: 'candidate', context: { text: title },
    })).body.data;
    const evidencePath = `/memory/relations/${relation.id}/evidence`;
    const addEvidence = (revision, predecessor) => write(evidencePath, 'POST', {
      expected_revision: revision, evidence_uid: crypto.randomUUID(), reference_type: 'source',
      reference_id: source.id, evidence_type: 'document', supports: true, supersedes_evidence_id: predecessor,
    });
    const verify = (revision) => write(`/memory/verification/relation/${relation.id}`, 'POST', {
      expected_revision: revision, expected_state: 'candidate', state: 'verified',
    });
    const original = (await addEvidence(relation.revision)).body.data;
    expect((await find(suffix, 'confirmed')).body.data).toEqual([]);
    expect((await verify(original.relation.revision)).response.status).toBe(200);
    const confirmed = () => find(`恢复指南 recovery ${suffix}`, 'confirmed', { kind: 'relation' });
    expect((await confirmed()).body.data.map((row) => row.id)).toEqual([relation.id]);

    const retrieve = (options = {}) => write('/memory/retrieve', 'POST', {
      start_nodes: [{ type: 'record', id: record.id }], direction: 'outgoing', ...options,
    });
    const initialContext = await retrieve({ max_depth: 1 });
    expect(initialContext.response.status).toBe(200);
    expect(initialContext.body.data.evidence).toMatchObject([{ id: original.evidence.id, source_revision: 1 }]);
    expect(initialContext.body.meta.stop_reasons).toContain('max_depth');
    const bounded = await retrieve({ max_nodes: 1 });
    expect(bounded.body.meta.stop_reasons).toContain('max_nodes');
    expect(bounded.body.data.relations).toEqual([]);
    await db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE memory.relations IN ACCESS EXCLUSIVE MODE`);
      const timedOut = await retrieve({ timeout_ms: 100 });
      expect(timedOut.response.status).toBe(503);
      expect(timedOut.body.meta.stop_reasons).toEqual(['timeout']);
      expect(timedOut.body.data).toBeNull();
    });

    const [incomplete] = await db.insert(memoryRelationEvidence).values({
      relationId: relation.id, evidenceUid: crypto.randomUUID(), evidenceType: 'document',
      referenceType: 'source', referenceId: source.id, supports: true,
      referenceSnapshot: { pin: { source_id: source.id } }, createdBy: original.evidence.created_by,
    }).returning();
    try {
      expect((await confirmed()).body.data).toEqual([]);
    } finally {
      await db.delete(memoryRelationEvidence).where(eq(memoryRelationEvidence.id, incomplete.id));
    }

    const review = (await write(`/records/${record.id}/submit-review`, 'POST', {})).body.data;
    expect((await request(`/api/v1/records/${record.id}/reviews/${review.id}/decision`, {
      method: 'POST', headers: reviewer, body: JSON.stringify({ decision: 'approved' }),
    })).response.status).toBe(200);
    expect((await hybrid('confirmed')).body.data.map((row) => row.id)).toEqual([record.id]);
    const confirmedRecords = () => find(`再起動 ${suffix}`, 'confirmed', { kind: 'record' });
    expect((await confirmedRecords()).body.data.map((row) => row.id)).toEqual([record.id]);
    expect((await find(suffix, 'candidate', { kind: 'record' })).body.data.map((row) => row.id)).toEqual([second.id]);

    expect((await write(`/sources/${source.id}`, 'PATCH', { expected_revision: 1, title: 'Corrected' })).response.status).toBe(200);
    expect((await confirmed()).body.data).toEqual([]);
    expect((await confirmedRecords()).body.data).toEqual([]);
    expect((await hybrid('confirmed')).body.data).toEqual([]);
    expect((await retrieve()).body.data.evidence).toEqual([]);
    const current = (await request(`/api/v1/memory/relations/${relation.id}`, { headers })).body.data;
    let replacementResponse = await addEvidence(current.revision, original.evidence.id);
    if (replacementResponse.body.error?.code === 'REVISION_CONFLICT') {
      // The Worker can demote the relation while it revalidates the corrected source.
      const { current_revision } = replacementResponse.body.error.details[0];
      replacementResponse = await addEvidence(current_revision, original.evidence.id);
    }
    expect(replacementResponse.body.error).toBeNull();
    expect(replacementResponse.response.status).toBe(201);
    const replacement = replacementResponse.body.data;
    expect((await verify(replacement.relation.revision)).response.status).toBe(200);
    expect((await confirmed()).body.data.map((row) => row.id)).toEqual([relation.id]);

    expect((await retrieve()).body.data.evidence).toMatchObject([{ id: replacement.evidence.id, source_revision: 2 }]);
    expect((await write(`/sources/${source.id}`, 'DELETE')).response.status).toBe(200);
    expect((await confirmed()).body.data).toEqual([]);
    expect((await retrieve()).body.data.evidence).toEqual([]);
    expect((await request('/api/v1/search?q=test&mode=confirmed')).response.status).toBe(401);
  });
}, 30_000);

integrationTest('hybrid ranking fills literal results first and then scores each Record once', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const q = `fallback-${crypto.randomUUID()}`;
    async function createRecord(text) {
      const reply = await request('/api/v1/records', {
        method: 'POST', headers, body: JSON.stringify({ record_type: 'plain_text', content: { text } }),
      });
      expect(reply.response.status).toBe(201);
      return reply.body.data;
    }
    const literal = await createRecord(q);
    const candidate = await createRecord('Unrelated literal text');
    const belowThreshold = await createRecord('Below cosine cutoff');
    const vector = encodeSearchText(q);
    const chunk = JSON.stringify(vector);
    const opposite = JSON.stringify(vector.map((value) => -value));
    await db.execute(sql`
      INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
      VALUES (${candidate.current_version.id}, ${ENCODER}, 0, 'first', ${chunk}::vector),
             (${candidate.current_version.id}, ${ENCODER}, 1, 'second', ${opposite}::vector),
             (${candidate.current_version.id}, ${ENCODER}, 2, 'third', ${chunk}::vector),
             (${belowThreshold.current_version.id}, ${ENCODER}, 0, 'opposite', ${opposite}::vector)`);
    const search = async (limit) => {
      const reply = await request('/api/v1/search/hybrid?' + new URLSearchParams({
        q, mode: 'candidate', limit: String(limit),
      }), { headers });
      expect(reply.response.status).toBe(200);
      return reply.body.data;
    };
    expect((await search(1)).map(({ id }) => id)).toEqual([literal.id]);
    const both = await search(3);
    expect(both.map(({ id, lexical_match }) => [id, lexical_match]))
      .toEqual([[literal.id, true], [candidate.id, false]]);
    expect(both[1].similarity).toBeCloseTo(1);
  });
}, 30_000);

integrationTest('unscoped vector scores need independent text fragments for noisy queries', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const query = 'observign svgElemant';
    const vector = JSON.stringify(encodeSearchText(query));
    async function add(text, embedding = vector) {
      const reply = await request('/api/v1/records', { method: 'POST', headers,
        body: JSON.stringify({ record_type: 'plain_text', title: text, content: { text } }) });
      expect(reply.response.status).toBe(201);
      const record = reply.body.data;
      // Force both chunks to have the same cosine score so this exercises the text check.
      await db.execute(sql`INSERT INTO dataset.record_search_chunks
        (record_version_id, encoder, ordinal, content, embedding)
        VALUES (${record.current_version.id}, ${ENCODER}, 0, ${text}, ${embedding}::vector)`);
      return record.id;
    }
    const matching = await add('Starts observing an SVGElement.');
    await add('Starts observing pressure changes.');
    const reply = await request('/api/v1/search/hybrid?' + new URLSearchParams({ q: query, mode: 'candidate' }), { headers });
    expect(reply.response.status).toBe(200);
    expect(reply.body.data.map(({ id, lexical_match }) => [id, lexical_match])).toEqual([[matching, false]]);

    const question = 'How do I rotate the certificate for my ingress controller?';
    const naturalVector = JSON.stringify(encodeSearchText(question));
    const ingress = await add('Rotate the ingress controller certificate.', naturalVector);
    await add('Containers reporting readiness can receive service traffic.', naturalVector);
    const natural = await request('/api/v1/search/hybrid?' + new URLSearchParams({ q: question, mode: 'candidate' }), { headers });
    expect(natural.response.status).toBe(200);
    expect(natural.body.data.map(({ id }) => id)).toEqual([ingress]);

    const oneCue = 'How do I see which tag a signing key signed?';
    await add('A merge conflict occurs when both sides modify the same lines.', JSON.stringify(encodeSearchText(oneCue)));
    const params = new URLSearchParams({ q: oneCue, mode: 'candidate' });
    const noEvidence = await request('/api/v1/search/hybrid?' + params, { headers });
    expect(noEvidence.response.status).toBe(200);
    expect(noEvidence.body.data).toEqual([]);
    const literal = await add(oneCue);
    const withEvidence = await request('/api/v1/search/hybrid?' + params, { headers });
    expect(withEvidence.body.data).toMatchObject([{ id: literal, lexical_match: true }]);
  });
}, 30_000);

integrationTest('localized prompts recover two-character cues without admitting a one-cue collision', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const q = '就绪探针 失败时服务会把这个容器摘掉吗？';
    const vector = JSON.stringify(encodeSearchText(cjkQuestion(q.normalize('NFKC')).embeddingText));
    async function seed(text, count) {
      const reply = await request('/api/v1/records', { method: 'POST', headers,
        body: JSON.stringify({ record_type: 'plain_text', title: text, plain_text: text, content: { text } }) });
      expect(reply.response.status).toBe(201);
      const record = reply.body.data;
      await db.execute(sql`INSERT INTO dataset.record_search_chunks
        (record_version_id, encoder, ordinal, content, embedding)
        SELECT ${record.current_version.id}, ${ENCODER}, n, ${text}, ${vector}::vector
        FROM generate_series(0, ${count - 1}::int) n`);
      return record.id;
    }
    const expected = await seed('容器未就绪时不会接收流量。', 1);
    await seed('容器的每日例行任务。', 129);
    const params = new URLSearchParams({ q, mode: 'candidate', limit: '10' });
    const reply = await request('/api/v1/search/hybrid?' + params, { headers });
    expect(reply.response.status).toBe(200);
    expect(reply.body.data.map(({ id, lexical_match }) => [id, lexical_match])).toEqual([[expected, false]]);
    const [result] = await db.execute(sql`SELECT dataset.search_cjk_bigrams('就绪 CPU 容器') AS terms`);
    expect(result.terms.toSorted()).toEqual(['就绪', '容器'].sort());
  });
}, 30_000);

integrationTest('localized search reserves candidates for an intersection of saturated cues', async () => {
  await withWorkspaceFixture(async ({ request, headers, scope }) => {
    const namespace = crypto.randomUUID();
    const query = '回線の遅延が続くときはどこを調べますか？';
    const samples = ['回線の定期監視手順。', '遅延の計測手順。', '回線の遅延を計測する手順。'];
    const vectors = samples.map((sample) => JSON.stringify(encodeSearchText(sample)));
    scope.defer(() => db.transaction(async (tx) => {
      await tx.execute(sql`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`);
      await tx.execute(sql`DELETE FROM dataset.record_versions v USING dataset.records r
        WHERE v.record_id=r.id AND r.external_system=${namespace}`);
      await tx.execute(sql`DELETE FROM dataset.records WHERE external_system=${namespace}`);
    }));
    const [target] = await db.transaction(async (tx) => {
      // Insert the one-cue records first so a bounded probe for either cue can
      // fill before reaching the Record that contains both cues.
      await tx.execute(sql`INSERT INTO dataset.records (id, title, record_type, external_system, external_id)
        SELECT md5(${namespace} || i)::uuid, CASE WHEN i <= 70 THEN ${samples[0]} ELSE ${samples[1]} END,
          'plain_text', ${namespace}, i::text
        FROM generate_series(1, 140) i`);
      const [row] = await tx.execute(sql`INSERT INTO dataset.records (title, record_type, external_system, external_id)
        VALUES (${samples[2]}, 'plain_text', ${namespace}, '141') RETURNING id`);
      await tx.execute(sql`INSERT INTO dataset.record_versions
          (id, record_id, version_number, content, plain_text, is_current, source_pin_state)
        SELECT md5(r.id::text)::uuid, r.id, 1, '{}', r.title, true, 'none'
        FROM dataset.records r WHERE r.external_system=${namespace}
        ORDER BY r.external_id::int`);
      await tx.execute(sql`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`);
      await tx.execute(sql`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT current_version_id, ${ENCODER}, 0, title,
          (CASE WHEN external_id::int<=70 THEN ${vectors[0]} WHEN external_id::int<=140 THEN ${vectors[1]}
            ELSE ${vectors[2]} END)::vector
        FROM dataset.records WHERE external_system=${namespace}`);
      return [row];
    });
    const reply = await request('/api/v1/search/hybrid?' + new URLSearchParams({
      q: query, mode: 'candidate', limit: '1',
    }), { headers });
    expect(reply.response.status).toBe(200);
    expect(reply.body.data.map(({ id }) => id)).toEqual([target.id]);
  });
}, 30_000);

integrationTest('localized ranking uses the strongest corroboration and cosine from one chunk', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const q = '父仓库如何指定嵌套仓库使用哪个提交？';
    const queryEmbedding = encodeSearchText(cjkQuestion(q.normalize('NFKC')).embeddingText);
    const separateTerms = '仓库。' + '常规日志。'.repeat(15) + '提交。';
    async function seed(operation) {
      const { title, excerpt } = gitManuals.sources.find((doc) => doc.operation === operation && doc.language === 'zh-CN');
      const context = [title, excerpt, JSON.stringify({ text: excerpt })].join(' ');
      const reply = await request('/api/v1/records', { method: 'POST', headers,
        body: JSON.stringify({ record_type: 'plain_text', title, content: { text: context + separateTerms } }) });
      expect(reply.response.status).toBe(201);
      const record = reply.body.data;
      await db.execute(sql`INSERT INTO dataset.record_search_chunks
        (record_version_id, encoder, ordinal, content, embedding)
        VALUES (${record.current_version.id}, ${ENCODER}, 0, ${context}, ${JSON.stringify(encodeSearchText(context))}::vector),
          (${record.current_version.id}, ${ENCODER}, 1, ${separateTerms}, ${JSON.stringify(queryEmbedding)}::vector)`);
      return record.id;
    }
    const expected = await seed('submodule');
    const competing = await seed('bisect');
    const reply = await request('/api/v1/search/hybrid?' + new URLSearchParams({ q, mode: 'candidate' }), { headers });
    expect(reply.response.status).toBe(200);
    expect(reply.body.data.map(({ id }) => id)).toEqual([expected, competing]);
    // The second chunk qualifies for the whole-query fallback but has no nearby pair.
    // Its forced cosine of one must not be combined with the first chunk's evidence.
    expect(reply.body.data.every(({ similarity }) => similarity < 0.2)).toBe(true);
  });
}, 30_000);

integrationTest('explicit reindex adds deduplicated paragraphs and confirmed search still excludes stale chunks', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const title = 'Element observation reference';
    const paragraph = '使用 borderBoxSize 获取被观察元素的边框盒尺寸。返回值是数组，可分别表示不同的布局片段。';
    const common = 'Log a message for each component during the verification run. '.repeat(12).trim();
    const text = [paragraph, common, common, common].join('\n\n');
    const content = { text };
    const write = (path, method, payload, auth = headers) =>
      request('/api/v1' + path, { method, headers: auth, body: JSON.stringify(payload) });
    const sourceReply = await write('/sources', 'POST', { title, source_type: 'manual' });
    expect(sourceReply.response.status).toBe(201);
    const source = sourceReply.body.data;
    const created = await request('/api/v1/records', { method: 'POST', headers,
      body: JSON.stringify({ title, record_type: 'plain_text', source_id: source.id, plain_text: text, content,
        metadata: { procedure_id: 'element-observation', effective_from: '2025-01-01' } }) });
    expect(created.response.status).toBe(201);
    const record = created.body.data;
    const version = record.current_version.id;
    const legacy = chunkSearchText([title, text, JSON.stringify(content)].join(' '));
    for (const chunk of legacy) {
      await db.execute(sql`INSERT INTO dataset.record_search_chunks
        (record_version_id, encoder, ordinal, content, embedding)
        VALUES (${version}, ${ENCODER}, ${chunk.ordinal}, ${chunk.content}, ${JSON.stringify(chunk.embedding)}::vector)`);
    }
    const index = () => request(`/api/v1/search/records/${record.id}/versions/${version}/index`, { method: 'PUT', headers });
    const result = await index();
    expect(result.response.status).toBe(200);
    expect((await index()).body.data).toEqual(result.body.data);
    const rows = await db.execute(sql`SELECT ordinal, content FROM dataset.record_search_chunks
      WHERE record_version_id=${version} AND encoder=${ENCODER} ORDER BY ordinal`);
    expect(rows).toHaveLength(result.body.data.chunk_count);
    expect(rows.slice(0, legacy.length)).toEqual(legacy.map(({ ordinal, content }) => ({ ordinal, content })));
    expect(rows.slice(legacy.length).map((row) => row.content)).toEqual([paragraph, common]);

    const submitted = await write(`/records/${record.id}/submit-review`, 'POST', {});
    expect(submitted.response.status).toBe(201);
    const approved = await write(`/records/${record.id}/reviews/${submitted.body.data.id}/decision`, 'POST',
      { decision: 'approved' }, reviewer);
    expect(approved.response.status).toBe(200);
    const query = new URLSearchParams({ q: '如何获取每个布局片段对应的边框盒尺寸？', mode: 'confirmed' });
    const search = () => request('/api/v1/search/hybrid?' + query, { headers });
    expect((await search()).body.data).toMatchObject([{ version_id: version, lexical_match: false }]);
    const historicalQuery = new URLSearchParams(query);
    historicalQuery.set('as_of', '2025-01-01');
    historicalQuery.set('procedure_id', 'element-observation');
    const historical = (auth = headers) => request('/api/v1/search/hybrid?' + historicalQuery, { headers: auth });
    expect((await historical()).body.data).toMatchObject([{ version_id: version, source_revision: 1 }]);
    const key = await write('/auth/api-keys', 'POST', { name: 'Long manual access', scopes: ['records:read'] });
    expect(key.response.status).toBe(201);
    const denied = await historical({ Authorization: `Bearer ${key.body.data.key}` });
    expect(denied.response.status).toBe(403);
    expect(denied.body.data).toBeNull();
    const corrected = await write(`/sources/${source.id}`, 'PATCH', { expected_revision: 1, title: title + ' corrected' });
    expect(corrected.response.status).toBe(200);
    const stale = await search();
    expect(stale.response.status).toBe(200);
    expect(stale.body.data).toEqual([]);
    expect((await historical()).body.data).toEqual([]);
    const [remaining] = await db.execute(sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks
      WHERE record_version_id=${version} AND encoder=${ENCODER}`);
    expect(remaining.count).toBe(rows.length);
  });
}, 30_000);

integrationTest('new indexes retain vector evidence from unique JSON fields next to a repeated body', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const title = 'Layout diagnostics';
    const text = 'Recheck the inspection panel and save diagnostic logs. '.repeat(47);
    const detail = '使用 borderBoxSize 获取被观察元素的边框盒尺寸。返回值是数组，可分别表示不同的布局片段。';
    const content = { text, settings: { reference: detail.repeat(8) } };
    const created = await request('/api/v1/records', { method: 'POST', headers,
      body: JSON.stringify({ title, record_type: 'plain_text', plain_text: text, content }) });
    expect(created.response.status).toBe(201);
    const record = created.body.data;
    const version = record.current_version.id;
    const indexed = await request(`/api/v1/search/records/${record.id}/versions/${version}/index`,
      { method: 'PUT', headers });
    expect(indexed.response.status).toBe(200);
    expect(indexed.body.data.chunk_count).toBeLessThan(chunkSearchText([title, text, JSON.stringify(content)].join(' ')).length);
    const query = new URLSearchParams({ q: '如何获取每个布局片段对应的边框盒尺寸？', mode: 'candidate' });
    const result = await request('/api/v1/search/hybrid?' + query, { headers });
    expect(result.response.status).toBe(200);
    expect(result.body.data).toMatchObject([{ version_id: version, lexical_match: false, typo_match: false }]);
  });
}, 30_000);

integrationTest('hybrid typo and vector matches respect approval and current source revisions', async () => {
  await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    const tag = crypto.getRandomValues(new Uint32Array(1))[0].toString().padStart(10, '0');
    const term = `procedure${tag}`;
    const typo = `procedur${tag}`;
    const vectorOnly = `vectorcontrol ${tag}`;
    async function seedVector(version) {
      const embedding = JSON.stringify(encodeSearchText(vectorOnly));
      await db.execute(sql`INSERT INTO dataset.record_search_chunks
        (record_version_id, encoder, ordinal, content, embedding)
        VALUES (${version}, ${ENCODER}, 10, 'control', ${embedding}::vector)`);
    }
    async function write(path, method, body, status, auth = headers) {
      const reply = await request('/api/v1' + path, { method, headers: auth, body: JSON.stringify(body) });
      expect(reply.response.status).toBe(status);
      return reply.body.data;
    }
    async function find(q, mode = 'confirmed') {
      const reply = await request('/api/v1/search/hybrid?' + new URLSearchParams({ q, mode, limit: '1' }), { headers });
      expect(reply.response.status).toBe(200);
      return reply.body.data;
    }
    const source = await write('/sources', 'POST', { source_type: 'manual', title: term }, 201);
    const record = await write('/records', 'POST', {
      record_type: 'plain_text', source_id: source.id, title: term, content: { text: term },
    }, 201);
    const version = record.current_version.id;
    expect(await find(typo, 'candidate')).toMatchObject([{ version_id: version, lexical_match: false }]);
    expect(await find(typo)).toEqual([]);
    async function approve() {
      const review = await write(`/records/${record.id}/submit-review`, 'POST', {}, 201);
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', { decision: 'approved' }, 200, reviewer);
    }
    await approve();
    await write(`/search/records/${record.id}/versions/${version}/index`, 'PUT', {}, 200);
    expect(await find(term)).toMatchObject([{ version_id: version, lexical_match: true, typo_match: false }]);
    const [match] = await find(typo);
    expect(match).toMatchObject({ version_id: version, lexical_match: false });
    expect(match.typo_match).toBe(true);
    await seedVector(version);
    expect(await find(vectorOnly)).toMatchObject([{ version_id: version, lexical_match: false, typo_match: false }]);
    await write(`/sources/${source.id}`, 'PATCH', { expected_revision: 1, title: `Corrected ${term}` }, 200);
    const [indexed] = await db.execute(sql`SELECT 1 FROM dataset.record_search_chunks WHERE record_version_id=${version}`);
    expect(indexed).toBeDefined();
    expect(await find(typo)).toEqual([]);
    expect(await find(vectorOnly)).toEqual([]);
    const replacement = await write(`/records/${record.id}`, 'PATCH', {
      expected_version: record.current_version.version_number,
      source_id: source.id, title: term, content: { text: term },
    }, 200);
    await approve();
    expect(await find(typo)).toMatchObject([{
      version_id: replacement.current_version.id, typo_match: true, similarity: null,
    }]);
    await seedVector(replacement.current_version.id);
    expect(await find(vectorOnly)).toMatchObject([{ version_id: replacement.current_version.id, lexical_match: false, typo_match: false }]);
    await write(`/sources/${source.id}`, 'DELETE', undefined, 200);
    expect(await find(typo)).toEqual([]);
    expect(await find(vectorOnly)).toEqual([]);
  });
}, 30_000);
