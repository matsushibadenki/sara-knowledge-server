import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { encodeSearchText, ENCODER } from '../src/services/search-encoder.js';
import manifest from './support/g3-manual-vector-development-sources.json';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G3_MANUAL_VECTOR_LOAD === '1' ? test : test.skip;
const scale = 100_000;
const clients = 20;
const queries = {
  'en-US': {
    'AbortController.abort': ['asynchronouz operatoin', 'asynchronouz operation'],
    'URLSearchParams.getAll': ['parameterr valuse', 'parameterr values'],
    'ResizeObserver.observe': ['observign svgElemant', 'observign SVGElement'],
  },
  ja: {
    'AbortController.abort': ['非同期操業 フェッチリクエス卜', '非同期操作 リクエス卜'],
    'URLSearchParams.getAll': ['検索パラメータ列 関連付け値', '検索パラメーター 関連付け値'],
    'ResizeObserver.observe': ['指定さえた 監視を開姶', '指定された 監視を開姶'],
  },
  'zh-CN': {
    'AbortController.abort': ['异步操做完成 响应主休', '异步操作 响应主休'],
    'URLSearchParams.getAll': ['指定查询参量 所有值列表', '指定查询参数 所有值列表'],
    'ResizeObserver.observe': ['监听指订 SVGelemant', '监听指定 svgElemant'],
  },
};
const documents = manifest.sources.map((doc) => {
  const [q, fallback] = queries[doc.language][doc.operation];
  return { ...doc, title: doc.operation, q, fallback };
});
const otherSections = [
  'NetworkStatus changes when a browser goes offline. The event is used to refresh a connectivity indicator.',
  'Map keys compare by identity. The entries iterator returns pairs in insertion order.',
  'The MutationObserver disconnect method stops delivering notices for changes to the DOM tree.',
  '履歴の状態が変わると popstate イベントが発生します。現在の履歴項目の状態を参照できます。',
  '画面外の作業には requestIdleCallback を使い、メインスレッドの空き時間に実行します。',
  '要素が画面に入るタイミングは IntersectionObserver を使って検出できます。',
  '通过 Web Storage 记录偏好设置。会话存储在关闭页面后清除。',
  '使用变更观察器检测节点树的变化。停止时可调用 disconnect。',
  '在空闲时段安排任务，让浏览器优先处理动画和输入。',
];
const absent = ['asynchronism collaterral', 'speciefied entrustmant', 'パラメータ職位 検索人員',
  '要素色味差 調色見本', '指定时间戳 响应公文', '历史文献表 存档签章'];
const describe = (values) => {
  const ordered = values.toSorted((a, b) => a - b);
  return { count: ordered.length, p95_ms: ordered[Math.ceil(ordered.length * 0.95) - 1] ?? null };
};

benchmark('G3 multilingual manual search and overlapping corrections across 100k Records', async () => {
  const namespace = 'g3-manual-' + crypto.randomUUID();
  await withWorkspaceFixture(async ({ request, headers, roleHeaders, scope }) => {
    const reviewer = await roleHeaders('reviewer');
    async function write(path, method, status, payload, auth = headers) {
      const reply = await request('/api/v1' + path, { method, headers: auth, body: JSON.stringify(payload) });
      expect(reply.response.status, method + ' ' + path).toBe(status);
      return reply.body.data;
    }
    async function approve(record) {
      const review = await write(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
    }
    const index = (record) => write(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', 200, {});
    const entries = [];
    const corpusText = [...documents.map((doc) => `${doc.title} ${doc.excerpt}`), ...otherSections]
      .join('\n').normalize('NFKC').toLowerCase();
    for (const doc of documents) {
      expect(doc.q.toLowerCase().split(' ').every((term) => !corpusText.includes(term))).toBe(true);
      const source = await write('/sources', 'POST', 201, { title: doc.title, source_type: 'manual', url: doc.url });
      const body = { title: doc.title, plain_text: doc.excerpt, content: { text: doc.excerpt }, source_id: source.id };
      const record = await write('/records', 'POST', 201, { ...body, record_type: 'plain_text' });
      await approve(record);
      await index(record);
      entries.push({ ...doc, source, record, body, old: record.current_version.id });
    }
    scope.defer(() => sql.begin(async (tx) => {
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));
    const templates = Array.from({ length: 768 }, (_, n) => {
      const body = otherSections[n % otherSections.length] + ` [${n}]`;
      return { n, body, embedding: JSON.stringify(encodeSearchText(body)) };
    });
    await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE manual_templates (n int, body text, embedding vector(256)) ON COMMIT DROP`;
      await tx`INSERT INTO manual_templates SELECT n, body, embedding::vector
        FROM jsonb_to_recordset(${JSON.stringify(templates)}::jsonb) AS t(n int, body text, embedding text)`;
      await tx`INSERT INTO dataset.records (id, record_type, title, status, external_system, external_id)
        SELECT md5(${namespace} || i)::uuid, 'plain_text', t.body, 'approved', ${namespace}, i::text
        FROM generate_series(1, ${scale - entries.length}::int) seed(i)
        JOIN manual_templates t ON t.n=i%${templates.length}::int`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, plain_text, is_current, source_pin_state, context_snapshot)
        SELECT md5(r.id::text)::uuid, r.id, 1, jsonb_build_object('text', r.title),
          r.title, true, 'none', jsonb_build_object('title', r.title)
        FROM dataset.records r WHERE r.external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT r.current_version_id, ${ENCODER}, 0, t.body, t.embedding FROM dataset.records r
        JOIN manual_templates t ON t.n=r.external_id::int%${templates.length}::int WHERE r.external_system=${namespace}`;
    });
    await sql`ANALYZE dataset.records, dataset.record_versions, dataset.record_search_chunks`;
    async function search(q) {
      const start = performance.now();
      const { response, body } = await request('/api/v1/search/hybrid?' + new URLSearchParams({
        q, mode: 'confirmed', limit: '10',
      }), { headers });
      return { start, status: response.status, elapsed: performance.now() - start, rows: body.data ?? [] };
    }
    const variants = [
      ...entries.map((doc) => ({ doc, q: doc.q })),
      ...absent.map((q) => ({ q })),
    ];
    const readings = await Promise.all(Array.from({ length: clients }, async (_, client) => {
      const rows = [];
      for (let step = 0; step < 6; step++) {
        const { doc, q } = variants[(client + clients * step) * 7 % variants.length];
        const result = await search(q);
        rows.push({ ...result, doc });
      }
      return rows;
    }));
    const observed = readings.flat();
    const positives = observed.filter(({ doc }) => doc);
    const negatives = observed.filter(({ doc }) => !doc);
    const hit = ({ doc, rows }) => rows.some(({ id }) => entries.find((entry) => entry.record.id === id)?.operation === doc.operation);
    const steady = {
      ...describe(observed.filter(({ status }) => status === 200).map(({ elapsed }) => elapsed)),
      queries: observed.length, errors: observed.filter(({ status }) => status !== 200).length,
      positives: positives.length, hits: positives.filter(hit).length, negative_queries: negatives.length,
      false_hits: negatives.filter(({ rows }) => rows.length).length,
      by_language: Object.fromEntries(['en-US', 'ja', 'zh-CN'].map((language) => [language,
        positives.filter(({ doc }) => doc.language === language).filter(hit).length])),
    };
    expect(observed.flatMap(({ rows }) => rows).some((row) => row.lexical_match || row.typo_match)).toBe(false);
    console.log(JSON.stringify({ g3_manual_steady: steady }));

    const changing = entries.filter(({ operation }) => operation === 'AbortController.abort');
    const concurrent = [];
    let working = true;
    const readers = Promise.allSettled(Array.from({ length: clients }, async (_, client) => {
      for (let n = 0; working; n++) {
        const doc = changing[(client + n) % changing.length];
        const probe = (client + n) % 2 === 0;
        const { doc: target, q } = probe ? { doc, q: doc.fallback } : variants[(client + n) % variants.length];
        const corrected = changing.filter(({ committed }) => committed);
        const result = await search(q);
        const ids = result.rows.map(({ version_id }) => version_id);
        concurrent.push({ ...result, guarded: corrected.length > 0, probe, target,
          leaked: corrected.some(({ old }) => ids.includes(old)) });
      }
    }));
    const updates = await Promise.allSettled(changing.map(async (doc) => {
      await write(`/sources/${doc.source.id}`, 'PATCH', 200, { expected_revision: 1, title: doc.title + ' (revised)' });
      doc.committed = performance.now();
      const old = await search(doc.fallback);
      expect(old.status).toBe(200);
      expect(old.rows.some(({ version_id }) => version_id === doc.old)).toBe(false);
      const [oldChunk] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks WHERE record_version_id=${doc.old}`;
      expect(oldChunk.count).toBeGreaterThan(0);
      const replacement = await write(`/records/${doc.record.id}`, 'PATCH', 200, { ...doc.body, expected_version: 1 });
      const version = replacement.current_version.id;
      await approve(replacement);
      const beforeIndex = await search(doc.fallback);
      expect(beforeIndex.rows.some(({ version_id }) => version_id === version)).toBe(false);
      const indexStart = performance.now();
      await index(replacement);
      const indexed = performance.now();
      for (let attempt = 0; attempt < 10; attempt++) {
        const after = await search(doc.fallback);
        if (after.rows.some(({ version_id }) => version_id === version)) {
          return { language: doc.language, old_chunks: oldChunk.count, index_ms: indexed - indexStart,
            correction_to_visible_ms: performance.now() - doc.committed, index_to_visible_ms: performance.now() - indexStart };
        }
      }
      return { language: doc.language, old_chunks: oldChunk.count, index_ms: indexed - indexStart, correction_to_visible_ms: null };
    }));
    working = false;
    const reads = await readers;
    for (const result of [...updates, ...reads]) if (result.status === 'rejected') throw result.reason;
    const guarded = concurrent.filter(({ guarded, status }) => guarded && status === 200);
    expect(guarded.length).toBeGreaterThan(0);
    const leaks = guarded.filter(({ leaked }) => leaked);
    expect(leaks).toHaveLength(0);
    const discovery = concurrent.filter(({ target, probe }) => target && !probe);
    console.log(JSON.stringify({ g3_manual_overlap: {
      ...describe(concurrent.filter(({ status }) => status === 200).map(({ elapsed }) => elapsed)),
      clients, queries: concurrent.length, errors: concurrent.filter(({ status }) => status !== 200).length,
      discovery: discovery.length, discovery_hits: discovery.filter(({ target: doc, rows }) => hit({ doc, rows })).length,
      guarded: guarded.length, stale: leaks.length, corrections: updates.map(({ value }) => value),
    } }));
  });
}, 600_000);
