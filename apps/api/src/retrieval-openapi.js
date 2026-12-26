import { proseAssertionKeys } from './services/edition-prose.js';
import { exactPathRequest, pathRecordLimit, pathRoles, pathScopes } from './services/exact-path-answer.js';
import { exactDurationRequest, exactDurationResult } from './services/exact-duration-answer.js';

const uuid = { type: 'string', format: 'uuid' };
const string = { type: 'string' };
const nullableString = { type: ['string', 'null'] };
const integer = (maximum, value) => ({ type: 'integer', minimum: 1, maximum, default: value });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const array = (items) => ({ type: 'array', items });
const json = (schema, description = 'Success') => ({ description, content: { 'application/json': { schema } } });
const envelope = (data, meta = { type: 'object' }) => object({ data, meta, error: { type: 'null' } });
const error = json(object({
  data: { type: 'null' }, meta: { type: 'object' },
  error: object({ code: string, message: string, details: { type: ['array', 'object'] } }),
}), 'Request failed');
const errors = (...statuses) => Object.fromEntries(statuses.map((status) => [status, error]));
const auth = (scopes) => ({ security: [{ bearerAuth: [] }], 'x-required-scopes': scopes });
const node = object({
  type: { enum: ['event', 'experience', 'entity', 'concept', 'record', 'dataset_snapshot', 'model'] },
  id: uuid,
});
const graph = object({
  start_nodes: { ...array({ ...node, additionalProperties: false }), minItems: 1, maxItems: 10 },
  relation_types: { ...array({ type: 'string', minLength: 1, maxLength: 200 }), maxItems: 50 },
  verification_states: { ...array({ enum: ['unverified', 'candidate', 'verified', 'rejected'] }), minItems: 1, maxItems: 4 },
  direction: { enum: ['outgoing', 'incoming', 'both'], default: 'both' },
  timeout_ms: integer(3000, 1500), max_evidence: integer(200, 40),
  max_depth: integer(5, 2), max_nodes: integer(200, 100), max_edges: integer(2000, 500),
  min_confidence: { type: 'number', minimum: 0, maximum: 1, default: 0 },
}, ['start_nodes']);

const graphMeta = object({
  limits: object({ max_depth: integer(5, 2), max_nodes: integer(200, 100), max_edges: integer(2000, 500),
    max_evidence: integer(200, 40), timeout_ms: integer(3000, 1500) }),
  stop_reasons: array({ enum: ['frontier_exhausted', 'max_depth', 'max_nodes', 'max_edges', 'candidate_limit', 'max_evidence', 'timeout'] }),
  truncated: { type: 'boolean' },
});

const emptyConflicts = { ...array({}), maxItems: 0 };
const answerGuard = {
  description: 'Follow this decision before invoking a generator. Conflict IDs reference the evidence in this response.',
  oneOf: [
    object({ decision: { const: 'allow_generation' }, reason: { type: 'null' }, conflicts: emptyConflicts }),
    object({
      decision: { const: 'abstain' }, reason: { enum: ['incomplete_evidence', 'insufficient_evidence'] },
      conflicts: emptyConflicts,
    }),
    object({
      decision: { const: 'abstain' }, reason: { const: 'conflicting_evidence' },
      conflicts: { ...array(object({
        relation_id: uuid,
        supporting_evidence_ids: { ...array(uuid), minItems: 1 },
        counterevidence_ids: { ...array(uuid), minItems: 1 },
      })), minItems: 1 },
    }),
  ],
};

function graphOperation(strict) {
  const fields = {
    nodes: array(object({ ...node.properties, depth: { type: 'integer' } })),
    relations: array(object({ id: uuid, revision: { type: 'integer' }, relation_type: string, verification_state: string })),
    ...(strict ? { evidence: array(object({
      id: uuid, relation_id: uuid, supports: { type: 'boolean' }, weight: { type: 'number' },
      reference_type: string, reference_id: uuid, source_id: uuid, source_revision: { type: 'integer' },
      source_title: nullableString, source_url: nullableString, content_hash: nullableString,
      record_version_id: { ...uuid, type: ['string', 'null'] }, record_excerpt: nullableString,
    })), answer_guard: answerGuard } : {}),
  };
  return {
    summary: strict ? 'Retrieve verified graph relations and current evidence' : 'Explore the graph within explicit limits',
    ...auth(strict ? ['memory:read', 'sources:read', 'records:read'] : ['memory:read']),
    requestBody: { required: true, content: { 'application/json': { schema: { ...graph, additionalProperties: false } } } },
    responses: { 200: json(envelope(object(fields), graphMeta)), ...errors(400, 401, 403, 404, 503) },
  };
}

const parameters = ['id', 'snapshotId'].map((name) => ({ name, in: 'path', required: true, schema: uuid }));
const bundleScopes = ['datasets:read', 'records:read', 'sources:read', 'assets:read'];
const job = json(envelope(object({
  id: uuid, snapshot_id: uuid, status: { enum: ['queued', 'processing', 'completed', 'failed'] },
  attempt_count: { type: 'integer', minimum: 0 }, size_bytes: { type: ['integer', 'null'] },
  sha256: nullableString, error_message: nullableString,
})));
const bundlePath = '/api/v1/datasets/{id}/snapshots/{snapshotId}/bundle-job';
export const retrievalPaths = {
  '/api/v1/search/exact-duration': {
    post: {
      summary: 'Return a unique reviewed duration with its pinned citation',
      description: 'Accepts a procedure ID or a single question about a documented duration. A default, minimum or maximum for a recurrence or response wait can be resolved from a unique shared subject and approved passage. Rechecks evidence and access before serializing. An unresolved question returns no procedure ID.',
      ...auth(pathScopes),
      'x-allowed-user-roles': pathRoles,
      requestBody: { required: true, content: { 'application/json': { schema: exactDurationRequest.toJSONSchema() } } },
      responses: {
        200: json(envelope(exactDurationResult.toJSONSchema(), object({ as_of: { ...string, format: 'date' }, procedure_id: nullableString }))),
        ...errors(400, 401, 403, 413, 503),
      },
    },
  },
  '/api/v1/search/exact-path': {
    post: {
      summary: 'Return an exact terminal symbol with two verified citations',
      description: `Resolves two approved path edges in one procedure as of the requested date. Holds if the path cannot be verified or the scope exceeds ${pathRecordLimit} eligible marked Records. The response is buffered and never cached.`,
      ...auth(pathScopes),
      'x-allowed-user-roles': pathRoles,
      requestBody: { required: true, content: { 'application/json': { schema: exactPathRequest.toJSONSchema() } } },
      responses: {
        200: json(envelope({ oneOf: [
          object({ decision: { const: 'answer' }, reason: { type: 'null' }, value: string,
            citations: { ...array(object({
              record_id: uuid, record_version_id: uuid, source_id: uuid,
              source_revision: { type: 'integer' }, source_url: { ...string, format: 'uri' },
            })), minItems: 2, maxItems: 2 } }),
          object({ decision: { const: 'abstain' }, reason: {
            enum: ['candidate_limit', 'missing_path', 'ambiguous_path', 'invalid_path', 'invalid_evidence', 'evidence_changed'],
          }, value: { type: 'null' }, citations: { ...array({}), maxItems: 0 } }),
        ] }, object({ as_of: { ...string, format: 'date' }, procedure_id: string }))),
        ...errors(400, 401, 403, 413, 503),
      },
    },
  },
  '/api/v1/search/editions': {
    get: {
      summary: 'Read effective editions of one series or procedure and check their assertions',
      description: 'Provide exactly one of edition_series or procedure_id. Evidence is collected without relevance ranking.',
      ...auth(['records:read', 'sources:read']),
      parameters: [
        { name: 'as_of', in: 'query', required: true, schema: { ...string, format: 'date' } },
        { name: 'edition_series', in: 'query', schema: { ...string, minLength: 1, maxLength: 200 } },
        { name: 'procedure_id', in: 'query', schema: { ...string, maxLength: 200, pattern: '^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$' } },
        { name: 'limit', in: 'query', schema: integer(100, 20) },
        { name: 'assertion_key', in: 'query', schema: { enum: proseAssertionKeys },
          description: 'Compare one supported policy setting using a reviewed assertion or an explicit prose assignment.' },
      ],
      responses: {
        200: json(envelope(array(object({
          id: uuid, version_id: uuid, revision: { type: 'integer' }, source_id: uuid,
          source_revision: { type: 'integer' }, source_url: nullableString, excerpt: nullableString,
          edition_series: string, procedure_id: string, effective_from: { ...string, format: 'date' },
          effective_until: { ...nullableString, format: 'date' },
          edition_assertion: { oneOf: [object({ key: string, value: string }), { type: 'null' }] },
          edition_assertion_origin: { enum: ['reviewed', 'prose', null] },
        }, ['id', 'version_id', 'revision', 'source_id', 'source_revision', 'source_url', 'excerpt',
          'effective_from', 'effective_until', 'edition_assertion'])), object({
          as_of: { ...string, format: 'date' }, edition_series: string, procedure_id: string,
          limit: integer(100, 20), truncated: { type: 'boolean' },
          assertion_key: { enum: proseAssertionKeys },
          answer_guard: object({
            decision: { enum: ['allow_generation', 'abstain'] },
            reason: { enum: [null, 'conflicting_evidence', 'incomplete_evidence', 'insufficient_evidence'] },
            conflicts: emptyConflicts,
            edition_context_ids: array(uuid),
            edition_conflicts: array(object({
              key: string, values: array(object({ value: string, edition_ids: array(uuid) })),
            })),
          }, ['decision', 'reason', 'conflicts']),
        }, ['as_of', 'limit', 'truncated', 'answer_guard']))),
        ...errors(400, 401, 403, 503),
      },
    },
  },
  '/api/v1/search/hybrid': {
    get: {
      summary: 'Rank Record versions by literal match and cosine similarity',
      description: 'The optional as_of day requires confirmed mode and sources:read. It selects dated editions with current approval and current Source pins using a half-open effective interval.',
      ...auth(['records:read']),
      parameters: [
        { name: 'q', in: 'query', required: true, schema: { ...string, minLength: 1, maxLength: 200 } },
        { name: 'mode', in: 'query', required: true, schema: { enum: ['candidate', 'confirmed'] } },
        { name: 'limit', in: 'query', schema: integer(100, 20) },
        { name: 'as_of', in: 'query', schema: { ...string, format: 'date' } },
        { name: 'edition_boundary', in: 'query', schema: { ...string, format: 'date' },
          description: 'Requires as_of. Only considers editions starting or ending on this date and effective on as_of.' },
        { name: 'edition_scope', in: 'query', schema: { const: 'series' },
          description: 'Requires as_of. Restricts results to approved editions with a registered edition series.' },
        { name: 'procedure_id', in: 'query', schema: { ...string, maxLength: 200, pattern: '^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$' },
          description: 'Requires confirmed mode, as_of and sources:read. Returns only evidence registered to this procedure. An empty result includes an insufficient_evidence answer guard.' },
      ],
      responses: {
        200: json(envelope(array(object({
          id: uuid, version_id: uuid, revision: { type: 'integer' },
          label: nullableString, state: string, lexical_match: { type: 'boolean' },
          similarity: { type: ['number', 'null'] },
          source_id: uuid, source_revision: { type: 'integer' }, source_url: nullableString, excerpt: nullableString,
          edition_series: string,
          procedure_id: nullableString,
        }, ['id', 'version_id', 'revision', 'label', 'state', 'lexical_match', 'similarity'])), object({
          mode: { enum: ['candidate', 'confirmed'] }, encoder: string, comparison: string,
          as_of: { ...string, format: 'date' }, edition_boundary: { ...string, format: 'date' },
          edition_scope: { const: 'series' }, procedure_id: string,
          answer_guard: object({
            decision: { const: 'abstain' }, reason: { const: 'insufficient_evidence' }, conflicts: emptyConflicts,
          }),
        }, ['mode', 'encoder', 'comparison']))),
        ...errors(400, 401, 403, 503),
      },
    },
  },
  '/api/v1/memory/traverse': { post: graphOperation(false) },
  '/api/v1/memory/retrieve': { post: graphOperation(true) },
  [bundlePath]: {
    parameters,
    post: { summary: 'Queue or reuse a Snapshot bundle job', ...auth([...bundleScopes, 'datasets:write']),
      responses: { 200: job, 202: job, ...errors(400, 401, 403, 404, 409) } },
    get: { summary: 'Read Snapshot bundle job status', ...auth(bundleScopes),
      responses: { 200: job, ...errors(400, 401, 403, 404) } },
  },
  [bundlePath + '/download']: {
    parameters,
    get: { summary: 'Stream the completed NDJSON bundle', ...auth(bundleScopes), responses: {
      200: {
        description: 'Verified bundle stream',
        headers: { 'X-Content-SHA256': { schema: { type: 'string', pattern: '^sha256:[a-f0-9]{64}$' } },
          'Content-Length': { schema: { type: 'integer', minimum: 1 } } },
        content: { 'application/x-ndjson': { schema: { type: 'string', format: 'binary' } } },
      },
      ...errors(400, 401, 403, 404, 409),
    } },
  },
};
