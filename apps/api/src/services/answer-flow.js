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

// The evidence must come from the same authorized retrieval response as the guard.
export async function runAnswerFlow({ guard, evidence, generate }) {
  if (guard.decision === 'allow_generation') {
    return { generated: true, result: await generate(evidence) };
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
  return { generated: false, result: { value: 'ABSTAIN', reason: guard.reason, citations, conflicts } };
}
