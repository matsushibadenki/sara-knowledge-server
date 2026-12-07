// Offline paired experiment. Only immutable, caller-independent fragments are shared.
import assert from 'node:assert/strict';

function eligible(row, role) {
  return row?.active && (row.scope === 'reader' || role === 'editor');
}

function render(id, { revision, text, locator }, profile) {
  const citation = { id, revision, locator };
  return JSON.stringify(profile === 'context' ? { ...citation, text } : citation);
}

function compare(snapshot, requests) {
  // Each invocation owns one snapshot and one renderer. No pool crosses epochs.
  const pool = new Map();
  let baselineRenders = 0;
  let baselineFragmentBytes = 0;
  let pooledRenders = 0;
  let pooledFragmentBytes = 0;
  let pooledKeyBytes = 0;

  const baseline = requests.map(({ ids, role, profile }) => ids.flatMap((id) => {
    const row = snapshot.get(id);
    if (!eligible(row, role)) return [];
    const fragment = render(id, row, profile);
    baselineRenders++;
    baselineFragmentBytes += Buffer.byteLength(fragment);
    return [fragment];
  }));

  const pooled = requests.map(({ ids, role, profile }) => ids.flatMap((id) => {
    const row = snapshot.get(id);
    // Recheck on every use, even if an editor has already populated the pool.
    if (!eligible(row, role)) return [];
    const key = JSON.stringify([id, row.revision, profile]);
    if (!pool.has(key)) {
      const fragment = render(id, row, profile);
      pool.set(key, fragment);
      pooledRenders++;
      pooledKeyBytes += Buffer.byteLength(key);
      pooledFragmentBytes += Buffer.byteLength(fragment);
    }
    return [pool.get(key)];
  }));
  assert.deepEqual(pooled, baseline);
  return { packs: pooled.map((pack) => pack.map((fragment) => JSON.parse(fragment))),
    baselineRenders, pooledRenders, baselineFragmentBytes, pooledFragmentBytes, pooledKeyBytes };
}

export function runFragmentPoolExperiment() {
  const source = (id) => ({
    revision: 1, active: true, scope: 'reader', locator: `section-${id}`,
    text: `Manual evidence ${id}. ${'Reference context. '.repeat(12)}`,
  });
  const initial = new Map(Array.from({ length: 320 }, (_, id) => [id, source(id)]));
  const requests = Array.from({ length: 100 }, (_, i) => ({
    ids: [0, 1, 2, 3 + i],
    role: i % 2 === 0 ? 'editor' : 'reader',
    profile: i % 4 < 2 ? 'context' : 'citation',
  }));
  const noOverlap = Array.from({ length: 100 }, (_, i) => ({
    ids: [i * 3, i * 3 + 1, i * 3 + 2], role: 'reader', profile: 'context',
  }));
  const changed = new Map(initial);
  changed.set(0, { ...initial.get(0), revision: 2, text: 'Corrected evidence.' });
  changed.set(1, { ...initial.get(1), active: false });
  changed.set(2, { ...initial.get(2), scope: 'editor' });

  const { packs: _, ...sharedStats } = compare(initial, requests);
  const { packs: isolated, ...isolatedStats } = compare(initial, noOverlap);
  const { packs: after, ...afterStats } = compare(changed, requests);
  assert.equal(isolated.length, 100);
  for (const [i, pack] of after.entries()) {
    assert.deepEqual(pack.map(({ id }) => id), i % 2 === 0 ? [0, 2, 3 + i] : [0, 3 + i]);
    assert.equal(pack[0].revision, 2);
    if (requests[i].profile === 'context') assert.equal(pack[0].text, 'Corrected evidence.');
    else assert.ok(!Object.hasOwn(pack[0], 'text'));
  }
  return { shared: sharedStats, disjoint: isolatedStats, afterChanges: afterStats, comparedPacks: 300 };
}

if (import.meta.main) console.log(JSON.stringify(runFragmentPoolExperiment(), null, 2));
