import { sql } from '../../src/db/client.js';
import { hashSecret } from '../../src/auth/secrets.js';

export function withheld(reason, decision = 'abstain') {
  return { decision, reason, answer: null, citations: [] };
}

// Recheck the credential and both exact pins at one database snapshot. This
// prototype accepts API keys in the single-workspace deployment only.
export async function releasePathAnswer({ token, day, path, candidate }) {
  const pins = path.citations;
  const [snapshot] = await sql`
    WITH authorized AS (
      SELECT 1 FROM auth.api_keys k
      JOIN auth.users u ON u.id = k.user_id
      JOIN auth.workspace_memberships m ON m.user_id = u.id
      JOIN auth.workspaces w ON w.id = m.workspace_id
      WHERE k.key_hash = ${await hashSecret(token)}
        AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > statement_timestamp())
        AND k.scopes @> ARRAY['records:read', 'sources:read']::text[]
        AND u.status = 'active' AND u.deleted_at IS NULL
        AND m.status = 'active' AND m.role IN ('admin', 'editor', 'reviewer', 'viewer')
        AND w.status = 'active' AND w.deleted_at IS NULL
    ), eligible AS (
      SELECT r.id, v.id AS version_id, s.id AS source_id, v.source_revision, s.url AS source_url
      FROM dataset.records r
      JOIN dataset.record_versions v ON r.current_version_id = v.id AND v.record_id = r.id
      JOIN dataset.sources s ON s.id = v.source_id AND s.revision = v.source_revision
      WHERE EXISTS (SELECT 1 FROM authorized)
        AND v.id = ANY(${pins.map(({ version_id }) => version_id)}::uuid[])
        AND r.status = 'approved' AND r.deleted_at IS NULL
        AND v.is_current AND v.deleted_at IS NULL AND v.source_pin_state = 'pinned' AND s.deleted_at IS NULL
        AND v.context_snapshot->'metadata'->>'effective_from' <= ${day}
        AND (v.context_snapshot->'metadata'->>'effective_until' IS NULL
          OR v.context_snapshot->'metadata'->>'effective_until' > ${day})
    )
    SELECT EXISTS (SELECT 1 FROM authorized) AS allowed,
      COALESCE((SELECT json_agg(eligible) FROM eligible), '[]'::json) AS eligible
  `;
  if (!snapshot.allowed) return withheld('access_changed', 'deny');
  const current = new Map(snapshot.eligible.map((row) => [row.version_id, row]));
  if (pins.some((pin) => {
    const row = current.get(pin.version_id);
    return !row || row.id !== pin.id || row.source_id !== pin.source_id ||
      row.source_revision !== pin.source_revision || row.source_url !== pin.url;
  })) return withheld('evidence_changed');
  return candidate;
}
