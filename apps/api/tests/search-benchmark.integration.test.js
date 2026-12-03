import { expect, test } from 'bun:test';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_SEARCH_BENCHMARK === '1' ? test : test.skip;
const cases = [
  ['ja', '非常用発電機', '非常用発電器', '燃料残量を点検する'],
  ['en', 'backup verification', 'backup verificatoin', 'check the recovery archive'],
  ['zh', '备份恢复流程', '备份恢服流程', '检查数据完整性'],
];

function percentile(samples, p) {
  return samples.toSorted((a, b) => a - b)[Math.ceil(samples.length * p) - 1];
}

benchmark('compare lexical and hybrid APIs on a fixed multilingual corpus', async () => {
  await withWorkspaceFixture(async ({ request, headers }) => {
    const post = async (title, text) => {
      const created = await request('/api/v1/records', {
        method: 'POST', headers, body: JSON.stringify({ record_type: 'plain_text', title, content: { text } }),
      });
      expect(created.response.status).toBe(201);
      const record = created.body.data;
      const indexed = await request(`/api/v1/search/records/${record.id}/versions/${record.current_version.id}/index`, { method: 'PUT', headers });
      expect(indexed.response.status).toBe(200);
      return record.id;
    };
    const queries = [];
    for (const [language, exact, typo, body] of cases) {
      const target = await post(exact, `${exact} ${body}`);
      await post(body, body);
      queries.push({ language, type: 'exact', q: exact, target }, { language, type: 'typo', q: typo, target });
    }
    const metrics = { lexical: { hits: 0, ms: [] }, hybrid: { hits: 0, ms: [] } };
    const outcomes = [];
    for (let round = -1; round < 10; round++) {
      for (const query of queries) {
        const modes = round % 2 ? ['hybrid', 'lexical'] : ['lexical', 'hybrid'];
        for (const mode of modes) {
          const url = '/api/v1/search' + (mode === 'hybrid' ? '/hybrid' : '') + '?' +
            new URLSearchParams({ mode: 'candidate', kind: 'record', limit: '5', q: query.q });
          const start = performance.now();
          const result = await request(url, { headers });
          const elapsed = performance.now() - start;
          expect(result.response.status).toBe(200);
          const hit = result.body.data.some(({ id }) => id === query.target);
          if (query.type === 'exact') expect(hit).toBe(true);
          if (round >= 0) {
            metrics[mode].ms.push(elapsed);
            if (round === 0) {
              metrics[mode].hits += Number(hit);
              outcomes.push({ language: query.language, type: query.type, mode, hit });
            }
          }
        }
      }
    }
    console.log(JSON.stringify({
      queries: queries.length, outcomes,
      metrics: Object.fromEntries(Object.entries(metrics).map(([mode, { hits, ms }]) => [
        mode, { hits_at_5: hits, samples: ms.length, p50_ms: percentile(ms, 0.5), p95_ms: percentile(ms, 0.95) },
      ])),
    }));
  });
}, 30_000);
