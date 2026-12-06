// Offline comparison using exact term sets from one authoritative snapshot.
import assert from 'node:assert/strict';

function covers(terms, query) {
  return query.every((term) => terms.has(term));
}

function summarize(children) {
  return { children, terms: new Set(children.flatMap(({ terms }) => [...terms])) };
}

function buildHierarchy(snapshot) {
  const groups = new Map();
  for (const leaf of snapshot.leaves) {
    if (!groups.has(leaf.group)) groups.set(leaf.group, new Map());
    const sections = groups.get(leaf.group);
    if (!sections.has(leaf.section)) sections.set(leaf.section, []);
    sections.get(leaf.section).push(leaf);
  }
  return {
    snapshot,
    groups: [...groups.values()].map((sections) => summarize([...sections.values()].map(summarize))),
  };
}

function lookup(snapshot, query, caller, index) {
  let leaves = 0;
  let summaries = 0;
  const matches = [];
  function inspect(leaf) {
    leaves++;
    if (leaf.active && (leaf.scope === 'public' || leaf.scope === caller) && covers(leaf.terms, query)) {
      matches.push([leaf.id, leaf.revision]);
    }
  }
  if (index?.snapshot === snapshot) {
    for (const group of index.groups) {
      summaries++;
      if (!covers(group.terms, query)) continue;
      for (const section of group.children) {
        summaries++;
        if (covers(section.terms, query)) section.children.forEach(inspect);
      }
    }
  } else {
    snapshot.leaves.forEach(inspect);
  }
  matches.sort(([left], [right]) => left - right);
  return { matches, leaves, summaries };
}

if (import.meta.main) {
  // Treat snapshots as immutable. Terms are exact routing metadata, not model summaries.
  const snapshot = { leaves: Array.from({ length: 1000 }, (_, id) => ({
    id, group: Math.floor(id / 100), section: Math.floor(id / 10),
    active: true, scope: 'public', revision: 1,
    terms: new Set(['manual', `group-${Math.floor(id / 100)}`, `entry-${id}`]),
  })) };
  function change(id, patch) {
    return { leaves: snapshot.leaves.map((leaf) => leaf.id === id ? { ...leaf, ...patch } : leaf) };
  }
  const initialIndex = buildHierarchy(snapshot);
  const corrected = change(42, { revision: 2, terms: new Set(['manual', 'entry-revised']) });
  const cases = [
    ['selective', snapshot, ['manual', 'entry-42'], initialIndex, [[42, 1]]],
    ['broad', snapshot, ['manual'], initialIndex, snapshot.leaves.map(({ id }) => [id, 1])],
    ['cross-leaf', snapshot, ['entry-42', 'entry-43'], initialIndex, []],
    ['corrected-old', corrected, ['entry-42'], initialIndex, []],
    ['corrected-new', corrected, ['entry-revised'], buildHierarchy(corrected), [[42, 2]]],
    ['withdrawn', change(42, { active: false }), ['entry-42'], null, []],
    ['restricted', change(42, { scope: 'staff' }), ['entry-42'], null, []],
  ];
  console.log(JSON.stringify(cases.map(([name, current, query, index, expected]) => {
    const result = lookup(current, query, 'reader', index ?? buildHierarchy(current));
    assert.deepEqual(result.matches, expected, name);
    assert.deepEqual(result.matches, lookup(current, query, 'reader').matches, name);
    return { name, leafChecks: result.leaves, summaryChecks: result.summaries, matches: result.matches.length };
  }), null, 2));
}
