// Offline source-ledger replay. The cache is disposable and never serves production reads.
import assert from 'node:assert/strict';

function compile(state, ids, role) {
  return ids.flatMap((id) => {
    const item = state.get(id);
    return item?.active && (item.scope === 'reader' || role === 'editor')
      ? [{ id, revision: item.revision, text: item.text }] : [];
  });
}

function simulate({ stream, initial, definitions, events, slots }, replacementUses) {
  let state = new Map(initial);
  const cache = new Map();
  const observations = new Map();
  const results = [];
  const stats = { compiles: 0, hits: 0, admissions: 0, evictions: 0, invalidated: 0, coldResets: 0, maxRetainedEntries: 0 };
  const invalidate = (changes) => {
    const changed = new Set(changes.map(([id]) => id));
    // Dependencies include absent and unauthorized entries, which can later become eligible.
    for (const entries of [cache, observations]) {
      for (const key of entries.keys()) {
        if (!definitions.get(key).some((id) => changed.has(id))) continue;
        if (entries === cache) stats.invalidated++;
        entries.delete(key);
      }
    }
  };
  for (const [index, key] of stream.entries()) {
    const event = events.get(index);
    if (event?.snapshot) {
      state = new Map(event.snapshot);
      cache.clear();
      observations.clear();
      stats.coldResets++;
    } else if (event?.changes) {
      for (const [id, value] of event.changes) {
        if (value === null) state.delete(id);
        else state.set(id, value);
      }
      invalidate(event.changes);
    }
    if (cache.has(key)) {
      const value = cache.get(key);
      cache.delete(key);
      cache.set(key, value);
      stats.hits++;
      results.push(value);
      continue;
    }
    const result = compile(state, definitions.get(key), key.split(':')[0]);
    stats.compiles++;
    results.push(result);
    if (replacementUses === null) continue;
    const uses = (observations.get(key) ?? 0) + 1;
    observations.delete(key);
    if (uses < (cache.size < slots ? 2 : replacementUses)) {
      // Marker and result stores each have the same fixed entry cap.
      if (observations.size === slots) observations.delete(observations.keys().next().value);
      observations.set(key, uses);
    } else {
      if (cache.size === slots) {
        cache.delete(cache.keys().next().value);
        stats.evictions++;
      }
      cache.set(key, result);
      stats.admissions++;
    }
    stats.maxRetainedEntries = Math.max(stats.maxRetainedEntries, cache.size + observations.size);
  }
  return { stats, results };
}

export function runCacheAdmissionExperiment() {
  const source = (revision, text, scope = 'reader') => ({ revision, text, scope, active: true });
  const initial = new Map(Array.from({ length: 8 }, (_, i) => [i, source(1, `Manual passage ${i}`)]));
  const definitions = new Map(Array.from({ length: 16 }, (_, i) => [
    `${i < 8 ? 'reader' : 'editor'}:${i % 8}`, [i % 8, 8],
  ]));
  const block = (keys) => Array.from({ length: 10 }, () => keys).flat();
  const workloads = {
    cyclic: block(['reader:0', 'reader:1', 'reader:2', 'reader:3', 'editor:4', 'reader:5', 'reader:6', 'reader:7']),
    skewed: block(['reader:0', 'reader:0', 'editor:1', 'reader:2', 'reader:0', 'editor:1', 'reader:2', 'reader:5']),
  };
  const output = {};
  for (const [name, requests] of Object.entries(workloads)) {
    const warm = ['reader:0', 'reader:0', 'editor:1', 'editor:1', 'reader:2', 'reader:2'];
    const stream = [...warm, ...requests, ...requests];
    const snapshot = new Map(initial);
    snapshot.set(0, source(2, 'Corrected manual passage'));
    snapshot.set(1, source(2, 'Restricted manual passage', 'editor'));
    snapshot.set(8, source(1, 'Previously missing appendix'));
    snapshot.delete(2);
    snapshot.delete(5);
    const events = new Map([
      [22, { changes: [[0, snapshot.get(0)]] }],
      [38, { changes: [[2, null]] }],
      [54, { changes: [[1, snapshot.get(1)], [8, snapshot.get(8)]] }],
      [86, { snapshot }], // Cold restore plus a withdrawal missed by the local feed.
    ]);
    const input = { stream, definitions, initial, events, slots: 3 };
    const evaluated = [null, 2, 4].map((uses) => simulate(input, uses));
    for (const arm of evaluated.slice(1)) assert.deepEqual(arm.results, evaluated[0].results, name);
    output[name] = {
      requests: stream.length, slots: input.slots, exactComparisons: stream.length * 2,
      uncached: evaluated[0].stats, secondUse: evaluated[1].stats, fourthOnReplacement: evaluated[2].stats,
    };
  }
  return output;
}

if (import.meta.main) console.log(JSON.stringify(runCacheAdmissionExperiment(), null, 2));
