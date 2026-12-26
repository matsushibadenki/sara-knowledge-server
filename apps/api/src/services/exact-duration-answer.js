import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/client.js';
import { selectUniqueDuration } from './duration-evidence.js';
import { withVerifiedEvidenceRelease } from './exact-path-answer.js';
import { discoverDurationProcedure } from './duration-procedure.js';
import { editionEligibility, procedureIdentifier, procedureIdSchema, procedureMatches, recordEligibility } from './record-search-eligibility.js';

const requestOptions = {
  as_of: z.iso.date(),
  language: z.enum(['en', 'ja', 'zh-CN']),
  expected_version_id: z.uuid().optional(),
};
export const exactDurationRequest = z.union([
  z.strictObject({ procedure_id: procedureIdSchema, ...requestOptions }),
  z.strictObject({ question: z.string().trim().min(1).max(240), ...requestOptions }),
]);
const durationValue = z.strictObject({
  operator: z.enum(['minimum', 'maximum', 'exact']), value: z.int().nonnegative(), unit: z.enum(['minute', 'second']),
});
const citation = z.strictObject({
  id: z.uuid(), version_id: z.uuid(), source_id: z.uuid(), source_revision: z.int().positive(), source_url: z.url(),
});
export const exactDurationResult = z.discriminatedUnion('decision', [
  z.strictObject({
    decision: z.literal('answer'), reason: z.null(), value: durationValue, text: z.string(), citations: z.array(citation).length(1),
  }),
  z.strictObject({
    decision: z.literal('abstain'),
    reason: z.enum(['missing_evidence', 'ambiguous_evidence', 'invalid_evidence', 'procedure_mismatch', 'evidence_changed',
      'unresolved_procedure', 'ambiguous_procedure', 'candidate_limit', 'assertion_mismatch']),
    value: z.null(), text: z.null(), citations: z.array(citation).length(0),
  }),
]);
const candidateLimit = 3;
export const durationDiscoveryLimit = 128;

const abstain = (reason) => ({ decision: 'abstain', reason, value: null, text: null, citations: [] });

async function findProcedure(tx, request) {
  const candidates = await tx.execute(sql`
    SELECT left(v.context_snapshot->>'title', 501) AS title,
           left(v.plain_text, 2001) AS passage,
           left(v.context_snapshot->'metadata'->'edition_assertion'->>'value', 201) AS assertion,
           v.context_snapshot->'metadata'->>'procedure_id' AS procedure_id
    FROM dataset.record_versions v
    JOIN dataset.records r ON r.current_version_id = v.id AND r.id = v.record_id
    JOIN dataset.sources s ON s.id = v.source_id
    WHERE ${recordEligibility(true)} AND ${editionEligibility(request.as_of)}
      AND jsonb_typeof(${procedureIdentifier}) = 'string'
      AND v.context_snapshot->'metadata'->'edition_assertion'->>'key' = 'duration'
      AND strpos(v.context_snapshot->>'title', '\`') > 0
    LIMIT ${durationDiscoveryLimit + 1}
  `);
  if (candidates.length > durationDiscoveryLimit) return { reason: 'candidate_limit' };
  return discoverDurationProcedure(request.question,
    candidates.filter(({ procedure_id }) => procedureIdSchema.safeParse(procedure_id).success), request.language);
}

async function readDuration(tx, request, lock = false) {
  const resolved = request.question ? await findProcedure(tx, request) : { id: request.procedure_id };
  if (!resolved.id) return { rows: [], result: abstain(resolved.reason) };
  const rows = await tx.execute(sql`
    SELECT r.id, v.id AS version_id, s.id AS source_id, v.source_revision, s.url AS source_url,
           v.context_snapshot->'metadata'->>'procedure_id' AS procedure_id,
           v.context_snapshot->'metadata'->'edition_assertion' AS edition_assertion
    FROM dataset.record_versions v
    JOIN dataset.records r ON r.current_version_id = v.id AND r.id = v.record_id
    JOIN dataset.sources s ON s.id = v.source_id
    WHERE ${procedureMatches(resolved.id)} AND ${recordEligibility(true)}
      AND ${editionEligibility(request.as_of)}
    ORDER BY r.id LIMIT ${candidateLimit + 1}
    ${lock ? sql`FOR SHARE OF r, v, s` : sql``}
  `);
  const candidates = rows.slice(0, candidateLimit);
  const truncated = rows.length > candidateLimit;
  const selection = selectUniqueDuration(resolved.id, candidates, truncated, request.language);
  let result;
  if (selection.reason) result = abstain(selection.reason);
  else if (resolved.operator && selection.fact.operator !== resolved.operator) result = abstain('assertion_mismatch');
  else if (request.expected_version_id && request.expected_version_id !== selection.citation.version_id) {
    result = abstain('evidence_changed');
  } else result = { decision: 'answer', reason: null,
    value: selection.fact, text: selection.text, citations: [selection.citation] };
  return { procedureId: resolved.id, basis: resolved.basis, rows: candidates, truncated, result };
}

export function prepareExactDuration(request) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL statement_timeout = '1500ms'`);
    return readDuration(tx, request);
  }, { isolationLevel: 'repeatable read' });
}

export function finishExactDuration({ request, initial, ...context }) {
  return withVerifiedEvidenceRelease(context, async (tx) => {
    if (initial.result.decision === 'abstain') return initial.result;
    const current = await readDuration(tx, request, true);
    return current.procedureId === initial.procedureId && JSON.stringify(current.result) === JSON.stringify(initial.result)
      ? current.result : abstain('evidence_changed');
  });
}
