import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { hasRequiredScope } from '../auth/middleware.js';
import { db } from '../db/client.js';
import { checkEvidencePath, orderedPathEvidence } from './evidence-path.js';
import {
  editionEligibility, procedureIdSchema, procedureMatches, recordEligibility,
} from './record-search-eligibility.js';

export const pathScopes = ['records:read', 'sources:read'];
export const pathRoles = ['admin', 'editor', 'reviewer', 'viewer'];
export const pathRecordLimit = 32;

const identifier = z.string().max(200).regex(/^[A-Za-z_][A-Za-z0-9_.:-]*$/u);
export const exactPathRequest = z.strictObject({
  procedure_id: procedureIdSchema,
  as_of: z.iso.date(),
  path: z.strictObject({ start: identifier, relations: z.tuple([identifier, identifier]) }),
});
const edgeSchema = z.strictObject({ symbol: identifier, from: identifier, relation: identifier, to: identifier });
const sourceUrl = z.url({ protocol: /^https?$/u }).max(4096);

function hold(reason) {
  return { decision: 'abstain', reason, value: null, citations: [] };
}

function resolvePath(path, rows) {
  if (rows.length > pathRecordLimit) return { result: hold('candidate_limit') };
  const evidence = [];
  for (const { edge: raw, excerpt, ...citation } of rows) {
    const edge = edgeSchema.safeParse(raw);
    if (!edge.success) return { result: hold('invalid_evidence') };
    const { symbol, ...link } = edge.data;
    evidence.push({ id: citation.record_id, supports: true, symbol, link, excerpt, citation });
  }
  const checked = checkEvidencePath(evidence, path);
  if (checked.status !== 'complete') return { result: hold(checked.status + '_path') };
  const records = orderedPathEvidence(checked, evidence);
  const [first, terminal] = records;
  if (first.symbol !== first.link.from || terminal.symbol !== terminal.link.to ||
      terminal.symbol === 'ABSTAIN' || records.some(({ citation }) => !sourceUrl.safeParse(citation.source_url).success)) {
    return { result: hold('invalid_evidence') };
  }
  return { records, result: {
    decision: 'answer', reason: null, value: terminal.symbol, citations: records.map(({ citation }) => citation),
  } };
}

function lockBudget(tx) {
  return tx.execute(sql`SELECT set_config('statement_timeout', '1500ms', true),
    set_config('lock_timeout', '500ms', true)`);
}

async function readPath(tx, request, lock = false) {
  const rows = await tx.execute(sql`
    SELECT r.id AS record_id, v.id AS record_version_id, s.id AS source_id,
           v.source_revision, s.url AS source_url, v.content->'path_edge' AS edge,
           left(v.plain_text, 2000) AS excerpt
    FROM dataset.record_versions v
    JOIN dataset.records r ON r.current_version_id = v.id AND r.id = v.record_id
    JOIN dataset.sources s ON s.id = v.source_id
    WHERE ${procedureMatches(request.procedure_id)} AND ${recordEligibility(true)}
      AND ${editionEligibility(request.as_of)} AND v.content ? 'path_edge'
    ORDER BY s.id, r.id LIMIT ${pathRecordLimit + 1}
    ${lock ? sql`FOR SHARE OF r, v, s` : sql``}
  `);
  return resolvePath(request.path, rows);
}

async function lockAccess(tx, auth, workspaceId, scopes) {
  const [membership] = await tx.execute(sql`
    SELECT m.role FROM auth.workspace_memberships m
    JOIN auth.users u ON u.id = m.user_id
    JOIN auth.workspaces w ON w.id = m.workspace_id
    WHERE m.user_id = ${auth.sub} AND m.workspace_id = ${workspaceId}
      AND m.status = 'active' AND u.status = 'active' AND u.deleted_at IS NULL
      AND w.status = 'active' AND w.deleted_at IS NULL
    FOR SHARE OF m, u, w
  `);
  if (!membership || !pathRoles.includes(membership.role)) return { status: 403 };
  if (auth.token_type !== 'api_key') return { status: 200, expiresAt: auth.exp * 1000 };
  const [key] = await tx.execute(sql`
    SELECT scopes, extract(epoch FROM expires_at)::float8 AS expires
    FROM auth.api_keys
    WHERE id = ${auth.api_key_id} AND user_id = ${auth.sub} AND revoked_at IS NULL
    FOR SHARE
  `);
  const expiresAt = key?.expires === null ? Infinity : key?.expires * 1000;
  if (!key || !(expiresAt > Date.now())) return { status: 401 };
  const allowed = scopes.every((scope) => hasRequiredScope(key.scopes, scope));
  return { status: allowed ? 200 : 403, expiresAt };
}

export function prepareExactPath(request) {
  return db.transaction(async (tx) => {
    await lockBudget(tx);
    return readPath(tx, request);
  });
}

export function withVerifiedEvidenceRelease({ auth, workspaceId, serialize, scopes = pathScopes }, resolve) {
  // Use one repeatable snapshot for the final access and evidence checks.
  // Writers to the rows we return cannot commit while we assemble the body.
  return db.transaction(async (tx) => {
    await lockBudget(tx);
    const { status, expiresAt } = await lockAccess(tx, auth, workspaceId, scopes);
    if (status !== 200) return serialize(status);
    const outcome = await resolve(tx);
    if (!(expiresAt > Date.now())) return serialize(401);
    return serialize(200, outcome);
  }, { isolationLevel: 'repeatable read' });
}

export function finishExactPath({ request, auth, workspaceId, initial, verification, serialize }) {
  return withVerifiedEvidenceRelease({ auth, workspaceId, serialize }, async (tx) => {
    let outcome = initial.result;
    if (outcome.decision === 'answer') {
      const current = (await readPath(tx, request, true)).result;
      if (current.decision !== 'answer' || current.value !== outcome.value ||
          JSON.stringify(current.citations) !== JSON.stringify(outcome.citations)) {
        outcome = hold('evidence_changed');
      } else if (verification !== undefined && verification !== current.value) {
        outcome = hold('answer_not_supported_by_path');
      } else {
        outcome = current;
      }
    }
    return outcome;
  });
}
