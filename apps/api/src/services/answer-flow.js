export function answerGuard(evidence, truncated) {
  const byRelation = new Map();
  for (const item of evidence) {
    if (!byRelation.has(item.relation_id)) {
      byRelation.set(item.relation_id, {
        relation_id: item.relation_id, supporting_evidence_ids: [], counterevidence_ids: [],
      });
    }
    const group = byRelation.get(item.relation_id);
    (item.supports ? group.supporting_evidence_ids : group.counterevidence_ids).push(item.id);
  }
  const conflicts = [...byRelation.values()].filter(
    (group) => group.supporting_evidence_ids.length && group.counterevidence_ids.length,
  );
  if (conflicts.length) return { decision: 'abstain', reason: 'conflicting_evidence', conflicts };
  if (truncated) return { decision: 'abstain', reason: 'incomplete_evidence', conflicts };
  if (!evidence.some((item) => item.supports)) return { decision: 'abstain', reason: 'insufficient_evidence', conflicts };
  return { decision: 'allow_generation', reason: null, conflicts };
}

export function editionAnswerGuard(editions, truncated, { requireAssertion = false } = {}) {
  const valuesByKey = new Map();
  let missingAssertion = false;
  for (const { id, edition_assertion: assertion } of editions) {
    if (!assertion) {
      missingAssertion = true;
      continue;
    }
    if (!valuesByKey.has(assertion.key)) valuesByKey.set(assertion.key, new Map());
    const values = valuesByKey.get(assertion.key);
    if (!values.has(assertion.value)) values.set(assertion.value, []);
    values.get(assertion.value).push(id);
  }
  const editionConflicts = [...valuesByKey]
    .filter(([, values]) => values.size > 1)
    .map(([key, values]) => ({
      key, values: [...values].map(([value, edition_ids]) => ({ value, edition_ids })),
    }));
  if (editionConflicts.length) return {
    decision: 'abstain', reason: 'conflicting_evidence', conflicts: [], edition_conflicts: editionConflicts,
  };
  const guard = answerGuard(editions, truncated || ((requireAssertion || editions.length > 1) && missingAssertion));
  if (guard.decision === 'abstain') return guard;
  const seen = new Set();
  const edition_context_ids = [];
  for (const { id, excerpt, edition_assertion: assertion } of editions) {
    const identical = assertion && excerpt !== null && excerpt !== undefined
      ? JSON.stringify([assertion.key, assertion.value, excerpt]) : null;
    if (identical !== null && seen.has(identical)) continue;
    if (identical !== null) seen.add(identical);
    edition_context_ids.push(id);
  }
  return { ...guard, edition_context_ids };
}

// The evidence must come from the same authorized retrieval response as the guard.
export async function runAnswerFlow({ guard, evidence, generate }) {
  if (guard.decision === 'allow_generation') {
    if (!guard.edition_context_ids) return { generated: true, result: await generate(evidence) };
    const byId = new Map(evidence.map((item) => [item.id, item]));
    const context = guard.edition_context_ids.map((id) => {
      const item = byId.get(id);
      if (!item) throw new Error('Edition context is outside the matching edition evidence');
      return item;
    });
    return { generated: true, result: await generate(context) };
  }
  if (guard.decision !== 'abstain') throw new Error('Invalid answer guard decision');

  const evidenceById = new Map(evidence.map((item) => [item.id, item]));
  const resolve = (ids, relationId, supports) => ids.map((id) => {
    const item = evidenceById.get(id);
    if (!item || item.relation_id !== relationId || item.supports !== supports) {
      throw new Error('Conflict citation is outside the matching retrieval evidence');
    }
    return item;
  });
  const conflicts = guard.conflicts.map((conflict) => ({
    relation_id: conflict.relation_id,
    supporting: resolve(conflict.supporting_evidence_ids, conflict.relation_id, true),
    counterevidence: resolve(conflict.counterevidence_ids, conflict.relation_id, false),
  }));
  const citations = [...new Set(conflicts.flatMap(({ supporting, counterevidence }) =>
    [...supporting, ...counterevidence].map(({ id }) => id)))];
  const editionConflicts = guard.edition_conflicts?.map(({ key, values }) => ({
    key, values: values.map(({ value, edition_ids }) => ({
      value, editions: edition_ids.map((id) => {
        const item = evidenceById.get(id);
        if (item?.edition_assertion?.key !== key || item?.edition_assertion?.value !== value) {
          throw new Error('Conflict citation is outside the matching edition evidence');
        }
        return item;
      }),
    })),
  }));
  const editionIds = editionConflicts?.flatMap(({ values }) =>
    values.flatMap(({ editions }) => editions.map(({ id }) => id))) ?? [];
  return { generated: false, result: {
    value: 'ABSTAIN', reason: guard.reason, citations: [...new Set([...citations, ...editionIds])], conflicts,
    ...(editionConflicts ? { edition_conflicts: editionConflicts } : {}),
  } };
}
