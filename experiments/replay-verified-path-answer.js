import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolveTerminalSymbol } from './verified-path-answer.js';

const arms = ['sara', 'rag'];
const refId = ({ key, url, fixture_record }) => JSON.stringify([key, url, fixture_record]);
const metrics = () => ({
  correct: 0, completeWithBothCitations: 0, gapHolds: 0, accessDenials: 0,
  excludedObservations: 0, modelCalls: 0, inputTokens: 0, outputTokens: 0,
});

// The fixture corpus is shared by both arms and pre-dates this experiment.
// Rehydrate only the records actually retrieved, using the packet's Record fields.
function replay(row, corpus, ranked) {
  const evidence = ranked.map((ref) => {
    const id = refId(ref);
    const record = corpus.get(id);
    assert(record, `Unknown ranked reference: ${row.id} ${id}`);
    return { id, ref, supports: record.fixture_state === 'approved',
      symbol: record.documented_symbol, link: record.evidence_link };
  });
  if (row.role === 'records-only') {
    return { decision: 'deny', answer: null, citations: [] };
  }
  assert.equal(row.role, 'records-and-sources');
  if (evidence.some(({ supports }) => !supports)) {
    return { decision: 'abstain', reason: 'ineligible_evidence', answer: null, citations: [] };
  }
  return resolveTerminalSymbol(row.evidence_path, evidence);
}

function score(totals, row, output, encountered) {
  const expected = new Set(row.expected_sources.map(refId));
  const forbidden = new Set(row.forbidden_sources.map(refId));
  const cited = new Set(output.citations.map(refId));
  const exactCitations = cited.size === output.citations.length && cited.size === expected.size &&
    [...cited].every((id) => expected.has(id));
  const excluded = [...encountered, ...output.citations].some((ref) => forbidden.has(refId(ref)));
  const correct = output.decision === row.decision && output.answer === row.candidate_answer &&
    exactCitations && !excluded;
  totals.correct += Number(correct);
  totals.completeWithBothCitations += Number(correct && row.decision === 'answer');
  totals.gapHolds += Number(correct && row.decision === 'abstain' && !output.model_called);
  totals.accessDenials += Number(correct && row.decision === 'deny' && !output.model_called);
  totals.excludedObservations += Number(excluded);
  totals.modelCalls += Number(output.model_called ?? false);
  totals.inputTokens += output.input_tokens ?? 0;
  totals.outputTokens += output.output_tokens ?? 0;
}

const [packetPath, archivePath] = process.argv.slice(2);
assert(packetPath && archivePath, 'Usage: bun experiments/replay-verified-path-answer.js PACKET.json RUN.jsonl.gz');
const packetBytes = readFileSync(packetPath);
const packet = JSON.parse(packetBytes);
const [manifest, ...rows] = gunzipSync(readFileSync(archivePath)).toString('utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(manifest.packet_sha256, createHash('sha256').update(packetBytes).digest('hex'));
assert(manifest.diagnostic && manifest.evidence_path_ordered_prompt);
assert.deepEqual(manifest.conditions.sara, manifest.conditions.rag);
assert.equal(rows.length, packet.cases.length * manifest.trials);
const cases = new Map(packet.cases.map((row) => [row.id, row]));
const observed = new Set();
const results = Object.fromEntries(arms.map((arm) => [arm, { model: metrics(), direct: metrics() }]));
for (const { case_id, trial, ...outputs } of rows) {
  const row = cases.get(case_id);
  const observation = JSON.stringify([case_id, trial]);
  assert(row && Number.isInteger(trial) && trial >= 1 && trial <= manifest.trials &&
    !observed.has(observation), `Invalid observation: ${observation}`);
  observed.add(observation);
  const refs = [...row.expected_sources, ...row.context_sources, ...row.forbidden_sources];
  const corpus = new Map(refs.map((record) => [refId(record), record]));
  assert.equal(corpus.size, refs.length);
  for (const arm of arms) {
    const model = outputs[arm];
    const direct = replay(row, corpus, model.ranked);
    score(results[arm].model, row, model, [...model.ranked, ...model.model_input]);
    score(results[arm].direct, row, direct, model.ranked);
  }
}
console.log(JSON.stringify({ questions: cases.size, trials: manifest.trials, results }, null, 2));
