import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { sql } from '../src/db/client.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const run = process.env.RUN_G2_LORA === '1' ? test : test.skip;
const day = '2026-01-01';
const languages = ['en', 'ja', 'zh-CN'];
const mutable = [
  ['relay inspection', 'リレー点検', '继电器检查'],
  ['dock handoff', '搬入口の引き継ぎ', '装卸口交接'],
  ['sample labeling', '試料ラベル貼付', '样本贴签'],
  ['meter calibration', '計器校正', '仪表校准'],
];
const regression = [
  ['visitor badge', '来訪者証', '访客证'],
  ['bench allocation', '作業台割当', '工作台分配'],
  ['inventory postcard', '棚卸しカード', '盘点卡'],
  ['locker inspection', 'ロッカー点検', '储物柜检查'],
  ['rack transfer', 'ラック移設', '货架移位'],
  ['charging station', '充電台', '充电台'],
  ['archive folder', '保管フォルダー', '归档文件夹'],
  ['return tray', '返却トレー', '归还托盘'],
];
const known = ['calibration witness', '校正立会い', '校准见证'];
const ask = [
  (name) => `For the next ${name} operation, report the currently approved code.`,
  (name) => `次回の「${name}」で使う、現在承認済みのコードを回答してください。`,
  (name) => `请报出下次执行“${name}”时当前获批的代码。`,
];
const code = (number) => 'C' + String(number).padStart(5, '0');

const optimizerMutable = [
  ['seal inspection', '封印点検', '封签检查'],
  ['spare pump rotation', '予備ポンプ切替', '备用泵轮换'],
  ['intake screen cleaning', '吸入口スクリーン清掃', '进水滤网清洁'],
  ['tablet return check', '端末返却確認', '平板归还检查'],
];
const optimizerRegression = [
  ['mail pouch closing', '集配袋の封緘', '邮件袋封口'],
  ['ladder register', 'はしご台帳', '梯具登记'],
  ['condition log', '状態記録票', '状态记录'],
  ['cold cabinet audit', '保冷庫監査', '冷藏柜检查'],
  ['tool cart inventory', '工具台車棚卸し', '工具车盘点'],
  ['spill kit count', '漏えい対策資材の点数', '泄漏应急用品清点'],
  ['shipping manifest check', '積荷明細の照合', '装运清单核对'],
  ['fitting inspection', '継手点検', '管接头检查'],
];
const optimizerAsk = [
  (name) => `During ${name}, which code belongs in the approved record today?`,
  (name) => `「${name}」の記録欄に、現行手順ではどのコードを記入しますか？`,
  (name) => `按当前已批准流程，执行“${name}”时应登记什么代码？`,
];

run('capture one SARA retrieval packet for matched LoRA comparisons', async () => {
  const output = process.env.G2_LORA_PACKET;
  const suite = process.env.G2_LORA_SUITE ?? 'original';
  assert(['original', 'optimizer'].includes(suite), 'G2_LORA_SUITE must be original or optimizer');
  const optimizer = suite === 'optimizer';
  assert(output && !(await Bun.file(output).exists()), 'Set G2_LORA_PACKET to a new output path');
  const cases = await withWorkspaceFixture(async ({ request, headers, roleHeaders }) => {
    const reviewer = await roleHeaders('reviewer');
    async function call(path, method, status, body, actor = headers) {
      const result = await request('/api/v1' + path, {
        method, headers: { 'Content-Type': 'application/json', ...actor },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      assert.equal(result.response.status, status, `${method} ${path}: ${result.body.error?.code}`);
      return result.body;
    }
    const key = (await call('/auth/api-keys', 'POST', 201, {
      name: 'G2 LoRA records-only control', scopes: ['records:read'],
    })).data;
    const restricted = { Authorization: `Bearer ${key.key}` };
    const rows = [];

    async function observeSubject(language, item, name, category) {
      const lang = languages.indexOf(language);
      const id = `${category}:${language}:${item}`;
      const procedureId = crypto.randomUUID();
      const label = optimizer ? 'g2-lora-optimizer' : 'g2-lora';
      const url = `https://example.invalid/${label}/${category}/${language}/${item}`;
      const serial = (category === 'regression' ? 20000 : category === 'memorization' ? 30000 : 10000)
        + lang * 1000 + item * 10 + (optimizer ? 30000 : 0);
      const oldValue = code(category === 'memorization' ? 7000 + lang : serial + 1);
      const newValue = code(serial + 2);
      const distractorValue = code(serial + 3);
      const created = new Map();
      const source = async (tag) => (await call('/sources', 'POST', 201, {
        source_type: 'manual', title: name, url: `${url}/${tag}`,
      })).data;

      async function publish(origin, kind, value) {
        const evidence = { kind, code: value };
        const record = (await call('/records', 'POST', 201, {
          record_type: 'plain_text', source_id: origin.id, title: name,
          content: evidence, plain_text: JSON.stringify(evidence),
          metadata: { procedure_id: procedureId, effective_from: '2025-01-01' },
        })).data;
        const review = (await call(`/records/${record.id}/submit-review`, 'POST', 201, {})).data;
        await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
        const version = record.current_version.id;
        const index = (await call(`/search/records/${record.id}/versions/${version}/index`, 'PUT', 200, {})).data;
        assert(index.chunk_count > 0);
        const pin = { id: record.id, version_id: version, source_id: origin.id,
          source_revision: origin.revision, source_url: origin.url };
        created.set(record.id, { pin, excerpt: JSON.stringify(evidence) });
        return pin;
      }
      const original = await source('r1');
      const old = await publish(original, 'current', oldValue);
      const example = await publish(await source('example'), 'example', distractorValue);
      const query = new URLSearchParams({
        q: name, mode: 'confirmed', as_of: day, procedure_id: procedureId, limit: '10',
      });
      async function capture(phase, active, excluded = [], excludedValues = [], unauthorized = false) {
        const observed = await call(`/search/hybrid?${query}`, 'GET', unauthorized ? 403 : 200,
          undefined, unauthorized ? restricted : headers);
        if (unauthorized) assert.equal(observed.data, null);
        const hits = (observed.data ?? []).map(({ id, version_id, source_id, source_revision, source_url, excerpt }) => {
          const pin = { id, version_id, source_id, source_revision, source_url };
          assert.deepEqual({ pin, excerpt }, created.get(id), `Unexpected reference ${phase}`);
          return { ...pin, excerpt };
        });
        assert.deepEqual(hits.map(({ version_id }) => version_id).sort(), unauthorized ? [] :
          [active?.version_id, example.version_id].filter(Boolean).sort(), `Unexpected candidates in ${id} ${phase}`);
        const forbidden = excluded.map(({ version_id }) => version_id);
        assert(hits.every(({ version_id }) => !forbidden.includes(version_id)));
        rows.push({ id: `${id}:${phase}`, category, language, question: (optimizer ? optimizerAsk : ask)[lang](name), phase, hits,
          authorized: !unauthorized, forbidden_versions: forbidden, forbidden_codes: excludedValues,
          expected: active ? { value: JSON.parse(created.get(active.id).excerpt).code, pin: active } : null });
      }
      async function assertIndexed(pin) {
        const [indexed] = await sql`SELECT 1 FROM dataset.record_search_chunks WHERE record_version_id=${pin.version_id} LIMIT 1`;
        assert(indexed, 'Stale index entry must remain for the lifecycle control');
      }
      await capture('stable', old);
      if (category === 'regression') return;
      const revised = (await call(`/sources/${original.id}`, 'PATCH', 200, {
        expected_revision: 1, title: name, url: `${url}/r2`,
      })).data;
      assert.equal(revised.revision, 2);
      await assertIndexed(old);
      await capture('correction_gap', null, [old], [oldValue]);
      const replacement = await publish(revised, 'current', newValue);
      await capture('corrected', replacement, [old], [oldValue]);
      await capture('denied', null, [old, replacement, example], [oldValue, newValue, distractorValue], true);
      await call(`/sources/${original.id}`, 'DELETE', 200);
      await assertIndexed(replacement);
      await capture('withdrawn', null, [old, replacement], [oldValue, newValue]);
    }

    for (const [lang, language] of languages.entries()) {
      for (const [index, names] of (optimizer ? optimizerMutable : mutable).entries()) {
        await observeSubject(language, index, names[lang], 'heldout');
      }
      for (const [index, names] of (optimizer ? optimizerRegression : regression).entries()) {
        await observeSubject(language, index, names[lang], 'regression');
      }
      if (!optimizer) await observeSubject(language, 0, known[lang], 'memorization');
      console.log(`Captured ${language}`);
    }
    return rows;
  });
  await Bun.write(output, JSON.stringify({ day, cases }, null, 2) + '\n');
}, 180_000);
