import { sql } from 'drizzle-orm';

export function confirmedEvidence(relationId) {
  return sql`EXISTS (
          SELECT 1 FROM memory.relation_evidence e
          WHERE e.relation_id=${relationId} AND e.supports AND e.reference_snapshot->'pin'->>'source_id' IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM memory.relation_evidence replacement WHERE replacement.supersedes_evidence_id=e.id)
        )
        AND NOT EXISTS (
          SELECT 1 FROM memory.relation_evidence e
          LEFT JOIN dataset.sources pinned_source ON pinned_source.id=(e.reference_snapshot->'pin'->>'source_id')::uuid
          LEFT JOIN dataset.records target ON e.reference_type='record' AND target.id=e.reference_id
          WHERE e.relation_id=${relationId}
            AND NOT EXISTS (SELECT 1 FROM memory.relation_evidence replacement WHERE replacement.supersedes_evidence_id=e.id)
            AND (
              pinned_source.id IS NULL OR pinned_source.deleted_at IS NOT NULL OR
              pinned_source.revision::text IS DISTINCT FROM e.reference_snapshot->'pin'->>'source_revision' OR
              (e.reference_type='record' AND (target.id IS NULL OR target.deleted_at IS NOT NULL OR
                target.current_version_id::text IS DISTINCT FROM e.reference_snapshot->'pin'->>'record_version_id'))
            )
        )`;
}
