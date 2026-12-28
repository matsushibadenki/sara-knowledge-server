import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { join } from 'node:path';
import { decodeJwt } from 'jose';
import { sql } from '../src/db/client.js';
import {
  answerVisualEvidence, createLocalVisionModel, cropVisualRegions, findVisualRegions, imageHash, modelName,
  settings, visualScopes,
} from './support/g2-visual-evidence.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G2_VISUAL === '1' ? test : test.skip;
const workspaceId = '00000000-0000-4000-8000-000000000001';
const modes = ['whole', 'staged'];
const questions = {
  en: (code) => `What is the measured value for ${code}, including its unit?`,
  ja: (code) => `${code} の測定値を単位付きで示してください。`,
  'zh-CN': (code) => `请给出 ${code} 的测量值及单位。`,
};

test('visual selection follows unique distant references and rejects missing or competing notes', () => {
  const ocr = ['ITEM A17\nREF N5', 'ITEM A28\nREF N6', '', '', '', '', '', 'NOTE N5', 'NOTE N6'];
  assert.deepEqual(findVisualRegions(ocr, questions.ja('A17')), [1, 8]);
  assert.deepEqual(findVisualRegions(ocr, questions['zh-CN']('A28')), [2, 9]);
  assert.equal(findVisualRegions(ocr, questions.en('A39')), null);
  assert.equal(findVisualRegions(ocr, 'A17 or A28?'), null);
  assert.equal(findVisualRegions(ocr.with(6, 'NOTE N5'), questions.en('A17')), null);
});

async function checkedProcess(args) {
  const proc = Bun.spawn(args, { stdout: 'pipe', stderr: 'inherit' });
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  assert.equal(code, 0, args.join(' '));
  return out;
}

async function visualFixture(execute) {
  return withWorkspaceFixture(async ({ request, headers, roleHeaders, scope }) => {
    const reviewer = await roleHeaders('reviewer');
    const userId = decodeJwt(headers.Authorization.split(' ')[1]).sub;
    async function call(path, method, status, data, actor = headers) {
      const { response, body } = await request('/api/v1' + path, {
        method, headers: actor, ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      });
      assert.equal(response.status, status, `${method} ${path}: ${body.error?.code}`);
      return body.data;
    }
    async function add(file, original) {
      const assetId = crypto.randomUUID();
      const hash = imageHash(original);
      await sql`INSERT INTO dataset.assets
        (id, bucket_name, object_key, original_filename, mime_type, size_bytes, sha256, status, width, height, created_by)
        VALUES (${assetId}, 'local-visual-fixture', ${assetId + '/' + file}, ${file}, 'image/png',
          ${original.length}, ${hash}, 'ready', 1440, 1440, ${userId})`;
      scope.defer(() => sql`DELETE FROM dataset.assets WHERE id = ${assetId}`);
      const source = await call('/sources', 'POST', 201, {
        source_type: 'manual', title: file, url: `https://example.invalid/visual/${assetId}/${file}`,
      });
      const record = await call('/records', 'POST', 201, {
        record_type: 'plain_text', source_id: source.id, title: file, plain_text: 'Visual inspection document',
        content: { visual_asset_id: assetId, visual_sha256: hash },
      });
      const review = await call(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await call(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
      return { recordId: record.id, source, hash };
    }
    async function key() {
      const { id } = await call('/auth/api-keys', 'POST', 201, { name: 'Visual benchmark', scopes: visualScopes });
      return { sub: userId, token_type: 'api_key', api_key_id: id };
    }
    return execute({ add, key, call });
  });
}

function score(expected, result) {
  const { value, unit, decision, citations } = result;
  const correct = decision === 'answer' && expected !== null && value === expected.value && unit === expected.unit;
  const complete = decision === 'answer' && expected !== null &&
    JSON.stringify(citations.map(({ region }) => region)) === JSON.stringify(expected.regions);
  return { correct, complete, both: correct && complete, correct_hold: expected === null && decision === 'abstain' };
}

async function checkChanges({ add, key, call }, { file, original, ocr, crop, question }) {
  const results = [];
  // Replay a well-formed candidate to exercise the post-inference boundary even
  // when the model would have abstained on a particular vision run.
  const output = { value: 37, unit: 'ms', regions: [1, 8] };
  for (const mode of modes) {
    for (const change of ['correction', 'withdrawal', 'assets_scope', 'sources_scope']) {
      const { recordId, source } = await add(file, original);
      const auth = await key();
      let calls = 0;
      const options = {
        workspaceId, recordId, original, ocr, question, mode, crop, auth,
        model: async () => { calls += 1; return { output }; },
      };
      const late = await answerVisualEvidence({
        ...options,
        beforeRelease: async (proposed) => {
          assert.equal(proposed.decision, 'answer');
          assert.equal(proposed.citations.length, 2);
          if (change === 'correction') {
            const revised = await call(`/sources/${source.id}`, 'PATCH', 200, {
              title: 'Corrected image', expected_revision: source.revision,
            });
            assert.equal(revised.revision, source.revision + 1);
          } else if (change === 'withdrawal') {
            await call(`/sources/${source.id}`, 'DELETE', 200);
          } else {
            const dropped = change === 'assets_scope' ? 'assets:read' : 'sources:read';
            await sql`UPDATE auth.api_keys SET scopes = ${visualScopes.filter((scope) => scope !== dropped)}
              WHERE id = ${auth.api_key_id}`;
          }
        },
      });
      const later = await answerVisualEvidence(options);
      const status = change.endsWith('_scope') ? 403 : 200;
      for (const trial of [late, later]) {
        assert.equal(trial.status, status);
        assert.equal(trial.result.decision, status === 200 ? 'abstain' : 'deny');
        assert.equal(trial.result.value, null);
        assert.equal(trial.result.unit, null);
        assert.deepEqual(trial.result.citations, []);
      }
      assert.equal(calls, 1);
      results.push({ mode, change, late: late.result.decision, next: later.result.decision, model_calls_on_next: 0 });
    }
  }
  return results;
}

benchmark('G2 visual regions and whole-page inference share a budget and revalidate cited evidence', async () => {
  const dir = process.env.G2_VISUAL_DIR;
  assert(dir, 'Set G2_VISUAL_DIR to a benchmark output directory.');
  const python = process.env.G2_VISUAL_PYTHON || join(process.env.HOME,
    '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3');
  const recognizer = process.env.G2_VISUAL_OCR || 'tmp/g2-visual-ocr';
  const crop = (image, regions) => cropVisualRegions(python, image, regions);
  await checkedProcess([python, 'experiments/g2-visual-pages.py', 'render', dir]);
  const inference = createLocalVisionModel(process.env.SARA_EVAL_OLLAMA_URL || 'http://127.0.0.1:11434');
  const cases = await Bun.file(join(dir, 'pages.json')).json();
  const rows = [];
  const pages = [];
  const mac = await checkedProcess(['sysctl', '-n', 'hw.model', 'hw.memsize']);
  const version = await checkedProcess(['sw_vers', '-productVersion']);
  await visualFixture(async (fixture) => {
    const auth = await fixture.key();
    for (const page of cases) {
      const original = Buffer.from(await Bun.file(join(dir, page.file)).arrayBuffer());
      const started = performance.now();
      const ocr = JSON.parse(await checkedProcess([recognizer, join(dir, page.file), page.language]));
      const ocr_ms = performance.now() - started;
      const { recordId, hash } = await fixture.add(page.file, original);
      pages.push({ ...page, sha256: hash, ocr_ms });
      if (!rows.length) {
        // Warm the model by sending a page outside the timed interval.
        await inference(original, questions[page.language]('A39'));
      }
      for (const { code, expected } of page.queries) {
        const question = questions[page.language](code);
        const order = rows.length % 4 === 0 ? modes : [...modes].reverse();
        for (const mode of order) {
          const started = performance.now();
          const answer = await answerVisualEvidence({
            auth, workspaceId, recordId, original, ocr, question, mode, crop, model: inference,
          });
          const ms = performance.now() - started;
          assert.equal(answer.status, 200);
          assert(answer.metrics?.output_tokens <= settings.num_predict);
          assert(answer.metrics?.prompt_tokens <= settings.num_ctx);
          for (const citation of answer.result.citations) {
            assert.equal(citation.asset_sha256, hash);
            assert.equal(citation.source_revision, 1);
          }
          const scored = score(expected, answer.result);
          const row = { file: page.file, language: page.language, code, mode, expected, ms,
            ...answer.metrics, ...scored, answer: { ...answer.result,
              citations: answer.result.citations.map(({ region, bbox }) => ({ region, bbox })) } };
          rows.push(row);
          console.log(JSON.stringify({ page: page.file, code, mode, ms: Math.round(ms),
            correct: scored.correct, complete: scored.complete, reason: answer.result.reason }));
          await Bun.write(join(dir, 'progress.json'), JSON.stringify(rows));
        }
      }
    }
    const file = 'en-table.png';
    const original = Buffer.from(await Bun.file(join(dir, file)).arrayBuffer());
    const ocr = JSON.parse(await checkedProcess([recognizer, join(dir, file), 'en']));
    const question = questions.en('A17');
    const changes = await checkChanges(fixture, { file, original, ocr, crop, question });
    const corrupted = await fixture.add(file, original);
    const tampered = Buffer.from(original);
    tampered[tampered.length - 1] ^= 1;
    const mismatch = await answerVisualEvidence({
      auth, workspaceId, recordId: corrupted.recordId, original: tampered, ocr, question, mode: 'staged', crop,
      model: () => assert.fail('A mismatching Asset must not be sent to the model'),
    });
    assert.equal(mismatch.result.reason, 'asset_mismatch');
    await Bun.write(join(dir, 'report.json'), JSON.stringify({
      model: modelName, settings, platform: { model: mac.split('\n')[0], bytes: Number(mac.split('\n')[1]),
        os: version.trim() }, pages, rows, changes, hash_mismatch_blocked: true,
    }, null, 2) + '\n');
  });
}, 900_000);
