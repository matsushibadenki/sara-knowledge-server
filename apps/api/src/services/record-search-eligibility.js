import { sql } from 'drizzle-orm';
import { z } from 'zod';

export function recordEligibility(confirmed) {
  const state = confirmed ? sql`r.status='approved' AND (
    v.source_pin_state='none' OR
    (v.source_pin_state='pinned' AND s.deleted_at IS NULL AND s.revision=v.source_revision)
  )` : sql`r.status IN ('draft','pending_review')`;
  return sql`r.deleted_at IS NULL AND v.deleted_at IS NULL AND v.is_current AND ${state}`;
}

// Edition applicability is recorded on the immutable Record version. Unknown
// or malformed dates never qualify. The current approval and source pin still apply.
export const editionFrom = sql`v.context_snapshot->'metadata'->>'effective_from'`;
export const editionUntil = sql`v.context_snapshot->'metadata'->>'effective_until'`;
export const editionSeries = sql`v.context_snapshot->'metadata'->>'edition_series'`;
export const procedureIdentifier = sql`v.context_snapshot->'metadata'->'procedure_id'`;
export const procedureIdSchema = z.string().max(200).regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/u);
export const procedureMatches = (procedureId) => sql`${procedureIdentifier} = to_jsonb(${procedureId}::text)`;
export const registeredEdition = sql`jsonb_typeof(v.context_snapshot->'metadata'->'edition_series') = 'string'
  AND ${editionSeries} ~ '[^[:space:]]'`;
export const editionBoundaryMatches = (boundary) => sql`(${editionFrom} = ${boundary} OR ${editionUntil} = ${boundary})`;
export function editionEligibility(day) {
  return sql`v.source_pin_state='pinned'
    AND CASE WHEN ${editionFrom} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      AND pg_input_is_valid(${editionFrom}, 'date')
      THEN (${editionFrom})::date <= ${day}::date ELSE false END
    AND CASE WHEN ${editionUntil} IS NULL THEN true
      WHEN ${editionUntil} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND pg_input_is_valid(${editionUntil}, 'date')
      THEN ${day}::date < (${editionUntil})::date ELSE false END`;
}
