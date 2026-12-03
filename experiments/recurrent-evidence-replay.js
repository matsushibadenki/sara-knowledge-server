// Offline provenance check. SHA-256 chaining stands in for a recurrent update.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function replay(scope, evidence, checkpoint) {
  const prefix = checkpoint?.count ?? 0;
  const reusable = checkpoint && prefix <= evidence.length
    && checkpoint.scope === scope && checkpoint.lineage === hash(evidence.slice(0, prefix));
  const start = reusable ? prefix : 0;
  let state = reusable ? checkpoint.state : hash(['initial', scope]);
  for (const item of evidence.slice(start)) state = hash([state, item]);
  return { scope, count: evidence.length, lineage: hash(evidence), state,
    reused: Boolean(reusable), updates: evidence.length - start };
}

export function recurrentEvidenceExperiment() {
  const originals = Array.from({ length: 64 }, (_, id) => ({ id, revision: 1, text: `Fact ${id}` }));
  const scope = 'fixture-model-v1:reader';
  const cached = replay(scope, originals);
  const corrected = originals.map((item) => item.id === 7 ? { ...item, revision: 2, text: 'Corrected' } : item);
  const appended = [...originals, { id: 64, revision: 1, text: 'New fact' }];
  return [
    ['append', scope, appended, true],
    ['correction', scope, corrected, false],
    ['withdrawal', scope, originals.filter(({ id }) => id !== 7), false],
    ['reorder', scope, [...originals].reverse(), false],
    ['permission-change', 'fixture-model-v1:restricted', originals.slice(0, 32), false],
    ['model-change', 'fixture-model-v2:reader', originals, false],
  ].map(([label, requestScope, evidence, shouldReuse]) => {
    const actual = replay(requestScope, evidence, cached);
    const baseline = replay(requestScope, evidence);
    assert.equal(actual.reused, shouldReuse, label);
    assert.equal(actual.state, baseline.state, label);
    return { label, reused: actual.reused, updates: actual.updates, fullReplayUpdates: baseline.updates };
  });
}

if (import.meta.main) console.log(JSON.stringify(recurrentEvidenceExperiment(), null, 2));
