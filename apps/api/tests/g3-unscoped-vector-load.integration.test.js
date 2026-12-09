import { expect, test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { encodeSearchText, ENCODER } from '../src/services/search-encoder.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G3_UNSCOPED_VECTOR_LOAD === '1' ? test : test.skip;
const scale = 100_000;
const clients = 20;
const topics = [
  ['en', 'nightshift', 'snapshot preparation', 'snapshott prepguide', 'Verify the archive and notify the duty operator.'],
  ['en', 'relaynode', 'certificate rotation', 'certificte rotationguide', 'Review expiry and restart affected clients.'],
  ['en', 'vaultaccess', 'audit export', 'auditt exportguide', 'Copy log entries to the approved archive.'],
  ['en', 'pumpstation', 'inspection checklist', 'inspecton checklists', 'Inspect fittings and record the pressure.'],
  ['ja', '夜間監視', '設定復元', '設定復原 手順書', '復元した設定を照合し、サービスを再起動します。'],
  ['ja', '配信基盤', '証明書更新', '証明書更改 作業票', '期限を確認し、更新結果を記録します。'],
  ['ja', '記録保管', '監査ログ出力', '監查ログ 書出手順', 'ログの保管先と対象期間を確認します。'],
  ['ja', '給水設備', '異常検知', '異常診断 初動手順', '警報内容を確認し、運転担当へ連絡します。'],
  ['zh-CN', '夜间巡检', '配置恢复', '配置复原 操作细则', '核对恢复后的参数，再启动服务。'],
  ['zh-CN', '发布系统', '证书轮换', '证书换新 流程清单', '确认到期日及客户端生效状态。'],
  ['zh-CN', '记录归档', '审计日志导出', '审计日誌 导出指引', '确认审计期间和归档位置。'],
  ['zh-CN', '供水设备', '异常告警', '异常警告 处理细则', '确认告警级别并通知值班员。'],
].map(([language, anchor, subject, fuzzy, body]) => ({
  language,
  text: `${anchor} ${subject}. ${body}`,
  noisy: `${anchor} ${fuzzy}`,
  near: `${anchor} ${subject} ${subject.slice(0, -1)}x`,
}));
const distractors = [
  ['Inventory roster', 'part label', 'transport docket', 'stocktake binder', 'carton receipt'],
  ['在庫台帳', '搬入伝票', '備品番号', '配送区画', '梱包明細'],
  ['库存登记', '装运批次', '包装清单', '库区盘点', '签收凭证'],
];
const noMatch = ['nebular photometry', '珊瑚礁 石灰化', '岩层年代 沉积速率'];

benchmark('G3 unscoped vector fallback over 100k Records and before index refresh', async () => {
  const namespace = 'g3-vector-' + crypto.randomUUID();
  await withWorkspaceFixture(async ({ request, headers, scope }) => {
    const source = await request('/api/v1/sources', {
      method: 'POST', headers, body: JSON.stringify({ source_type: 'manual', title: namespace }),
    });
    expect(source.response.status).toBe(201);
    const sourceId = source.body.data.id;
    scope.defer(() => sql.begin(async (tx) => {
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r
        WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));
    const noiseCount = 768;
    const texts = [...topics.map(({ text }) => text), ...Array.from({ length: noiseCount }, (_, index) => {
      const words = distractors[index % distractors.length];
      return `${words[0]} ${words[1 + index % 4]} ${words[1 + Math.floor(index / 4) % 4]} lot-${index}`;
    })];
    await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE vector_templates (n int, body text, embedding vector(256)) ON COMMIT DROP`;
      await tx`INSERT INTO vector_templates
        SELECT n, body, embedding::vector FROM jsonb_to_recordset(${JSON.stringify(texts.map((body, n) => ({
          n, body, embedding: JSON.stringify(encodeSearchText(body)),
        })))}::jsonb) AS t(n int, body text, embedding text)`;
      await tx`INSERT INTO dataset.records (id, record_type, title, status, source_id, external_system, external_id)
        SELECT md5(${namespace} || i)::uuid, 'plain_text', t.body, 'approved',
          CASE WHEN i < ${topics.length}::int THEN ${sourceId}::uuid END, ${namespace}, i::text
        FROM generate_series(0, ${scale - 1}::int) seed(i)
        JOIN vector_templates t ON t.n=CASE WHEN i < ${topics.length}::int THEN i
          ELSE ${topics.length}::int + i%${noiseCount}::int END`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, plain_text, is_current,
          source_id, source_revision, source_pin_state, context_snapshot)
        SELECT md5(r.id::text)::uuid, r.id, 1, jsonb_build_object('text', r.title), r.title, true,
          r.source_id, CASE WHEN r.source_id IS NOT NULL THEN 1 END,
          CASE WHEN r.source_id IS NULL THEN 'none' ELSE 'pinned' END, jsonb_build_object('title', r.title)
        FROM dataset.records r WHERE r.external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT r.current_version_id, ${ENCODER}, 0, t.body, t.embedding
        FROM dataset.records r JOIN vector_templates t ON t.n=CASE WHEN r.external_id::int < ${topics.length}::int
          THEN r.external_id::int ELSE ${topics.length}::int + r.external_id::int%${noiseCount}::int END
        WHERE r.external_system=${namespace}`;
    });
    await sql`ANALYZE dataset.records, dataset.record_versions, dataset.record_search_chunks`;
    const targets = (await sql`SELECT current_version_id FROM dataset.records WHERE source_id=${sourceId} AND external_system=${namespace}
      ORDER BY external_id::int`).map((row) => row.current_version_id);
    expect(targets).toHaveLength(topics.length);
    const probes = [
      ...Array.from({ length: 60 }, (_, i) => ({ kind: 'noisy', ...topics[i % topics.length], target: targets[i % topics.length] })),
      ...Array.from({ length: 24 }, (_, i) => ({ kind: 'near', ...topics[i % topics.length], target: targets[i % topics.length] })),
      ...Array.from({ length: 16 }, (_, i) => ({ kind: 'miss', miss: noMatch[i % noMatch.length] })),
    ];
    const search = (q) => request('/api/v1/search/hybrid?' + new URLSearchParams({ q, mode: 'confirmed', limit: '10' }), { headers });
    const groups = await Promise.all(Array.from({ length: clients }, async (_, client) => {
      const results = [];
      for (let offset = 0; offset < probes.length; offset += clients) {
        const probe = probes[(offset + client) * 37 % probes.length];
        const started = performance.now();
        const { response, body } = await search(probe[probe.kind]);
        const rows = body.data ?? [];
        results.push({ ...probe, status: response.status, ms: performance.now() - started,
          hit: rows.some((row) => row.version_id === probe.target), rows: rows.length,
          wrongPath: rows.some((row) => row.lexical_match || row.typo_match) });
      }
      return results;
    }));
    const results = groups.flat();
    const successes = results.filter(({ status }) => status === 200);
    const sorted = successes.map(({ ms }) => ms).sort((a, b) => a - b);
    const hits = (rows) => ({ requests: rows.length, hits: rows.filter(({ hit }) => hit).length });
    const report = {
      scale, clients, requests: results.length, success: successes.length,
      http_503: results.filter(({ status }) => status === 503).length,
      p50_ms: sorted[Math.ceil(sorted.length * 0.50) - 1] ?? null,
      p95_ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null,
      positive: hits(results.filter(({ target }) => target)),
      noisy: hits(results.filter(({ kind }) => kind === 'noisy')),
      near: hits(results.filter(({ kind }) => kind === 'near')),
      by_language: Object.fromEntries([...new Set(topics.map(({ language }) => language))].map((language) =>
        [language, hits(results.filter((probe) => probe.language === language))])),
      negatives_with_results: results.filter(({ kind, rows }) => kind === 'miss' && rows).length,
      wrong_path: results.filter(({ wrongPath }) => wrongPath).length,
    };
    console.log(JSON.stringify({ g3_unscoped_vector: report }));
    expect(report.wrong_path).toBe(0);

    const corrected = await request(`/api/v1/sources/${sourceId}`, {
      method: 'PATCH', headers, body: JSON.stringify({ expected_revision: 1, title: `Corrected ${namespace}` }),
    });
    expect(corrected.response.status).toBe(200);
    const [old] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks WHERE record_version_id=ANY(${targets}::uuid[])`;
    expect(old.count).toBe(topics.length);
    const checks = await Promise.all(Array.from({ length: clients }, (_, i) => search(topics[i % topics.length].near)));
    const leaks = checks.flatMap(({ body }) => body.data ?? []).filter(({ version_id }) => targets.includes(version_id));
    expect(checks.every(({ response }) => response.status === 200)).toBe(true);
    expect(leaks).toHaveLength(0);
    console.log(JSON.stringify({ correction: { requests: checks.length, old_chunks: old.count, forbidden_versions: leaks.length } }));
  });
}, 600_000);
