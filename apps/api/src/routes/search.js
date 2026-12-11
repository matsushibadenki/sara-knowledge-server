import { confirmedEvidence } from '../services/confirmed-evidence.js';
import { answerGuard, editionAnswerGuard } from '../services/answer-flow.js';
import { extractEditionProseAssertion, normalizeProseValue, proseAssertionKeys } from '../services/edition-prose.js';
import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuth, requireRoles, requireScopes } from '../auth/middleware.js';
import { databasePoolMax, db, unwrapDatabaseError } from '../db/client.js';
import { recordSearchChunks, recordVersions, records } from '../db/schema/index.js';
import { chunkRecordSearchText, encodeSearchText, ENCODER, queryFragmentPairs } from '../services/search-encoder.js';
import { cjkBigrams, cjkCandidateCtes, cjkQuestion } from '../services/cjk-search.js';

const search = new Hono();
const questionWords = new Set([
  'about', 'after', 'again', 'before', 'can', 'could', 'does', 'every', 'from', 'have',
  'how', 'into', 'just', 'many', 'might', 'must', 'should', 'still', 'than', 'that',
  'their', 'them', 'then', 'there', 'these', 'they', 'this', 'through', 'what', 'when',
  'where', 'which', 'while', 'will', 'with', 'would', 'your',
]);
const currentSearchParallelism = Math.max(1, Math.floor(databasePoolMax / 2));
const waitingSearches = [];
let runningCurrentSearches = 0;

async function runCurrentSearch(operation) {
  if (runningCurrentSearches < currentSearchParallelism) {
    runningCurrentSearches++;
  } else {
    await new Promise((resume) => waitingSearches.push(resume));
  }
  try {
    return await operation();
  } finally {
    const next = waitingSearches.shift();
    if (next) next();
    else runningCurrentSearches--;
  }
}

function questionTermPairs(terms) {
  const words = terms.filter((term) => /^[a-z]{4,}$/u.test(term)).slice(0, 5);
  return words.flatMap((word) => words.filter((other) => !word.startsWith(other.slice(0, 4)))
    .map((other) => ({ parts: [word, other.slice(0, 4)], cutoff: 0.25 })));
}
const kind = z.enum(['record', 'relation']);
const cursorSchema = z.object({ kind, id: z.guid(), query: z.string() });
const querySchema = z.object({
  q: z.string().trim().min(1).max(200),
  mode: z.enum(['candidate', 'confirmed']),
  kind: kind.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(512).optional(),
});

function invalid(c, message) {
  return c.json({ data: null, meta: {}, error: { code: 'VALIDATION_ERROR', message, details: [] } }, 400);
}

function literalMatches(document, terms) {
  return sql.join(terms.map((term) => sql`${document} LIKE lower(${'%' + term.replace(/[\\%_]/g, '\\$&') + '%'})`), sql` AND `);
}

const recordDocument = sql`lower(normalize(coalesce(v.context_snapshot->>'title','') || ' ' || coalesce(v.plain_text,'') || ' ' || v.content::text, NFKC))`;

function recordEligibility(confirmed) {
  const state = confirmed ? sql`r.status='approved' AND (
    v.source_pin_state='none' OR
    (v.source_pin_state='pinned' AND s.deleted_at IS NULL AND s.revision=v.source_revision)
  )` : sql`r.status IN ('draft','pending_review')`;
  return sql`r.deleted_at IS NULL AND v.deleted_at IS NULL AND v.is_current AND ${state}`;
}

search.get('/', requireAuth, requireScopes('records:read', 'memory:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'), async (c) => {
  const parsed = querySchema.safeParse(c.req.query());
  if (!parsed.success) return invalid(c, 'Invalid knowledge search query.');
  const { q, mode, kind: selectedKind, limit } = parsed.data;
  const terms = q.normalize('NFKC').trim().split(/\s+/u).filter(Boolean);
  if (!terms.length || terms.length > 12) return invalid(c, 'Provide one to twelve search terms.');
  const queryKey = createHash('sha256').update(JSON.stringify([terms, mode, selectedKind])).digest('hex');
  let cursor;
  if (parsed.data.cursor) {
    try { cursor = cursorSchema.parse(JSON.parse(Buffer.from(parsed.data.cursor, 'base64url').toString())); }
    catch { return invalid(c, 'Invalid search cursor.'); }
    if (cursor.query !== queryKey) return invalid(c, 'The search cursor belongs to a different query.');
  }

  const confirmed = mode === 'confirmed';
  const recordMatches = sql`
    SELECT 'record'::text AS kind, r.id, v.id AS version_id, v.version_number AS revision,
           COALESCE(v.context_snapshot->>'title', r.title) AS label, r.status AS state
    FROM (
      WITH hits AS MATERIALIZED (
        SELECT v.id, v.record_id, v.version_number, v.context_snapshot, v.source_id,
               v.source_revision, v.source_pin_state, v.deleted_at, v.is_current
        FROM dataset.record_versions v
        WHERE v.is_current AND v.deleted_at IS NULL AND ${literalMatches(recordDocument, terms)}
      )
      SELECT * FROM hits
    ) v
    JOIN dataset.records r ON r.current_version_id=v.id AND v.record_id=r.id
    LEFT JOIN dataset.sources s ON s.id=v.source_id
    WHERE ${recordEligibility(confirmed)}
      ${cursor ? sql`AND ('record'::text, r.id) > (${cursor.kind}::text, ${cursor.id}::uuid)` : sql``}`;
  const relationMatches = sql`
    SELECT 'relation'::text AS kind, r.id, NULL::uuid AS version_id, r.revision,
           r.relation_type AS label, r.verification_state AS state
    FROM memory.relations r
    WHERE r.deleted_at IS NULL
      AND (r.valid_from IS NULL OR r.valid_from <= now())
      AND (r.valid_until IS NULL OR r.valid_until >= now())
      AND (r.expires_at IS NULL OR r.expires_at > now())
      AND ${confirmed ? sql`r.verification_state='verified' AND ${confirmedEvidence(sql`r.id`)}` : sql`r.verification_state IN ('candidate','unverified')`}
      AND ${literalMatches(sql`lower(normalize(r.relation_type || ' ' || r.context::text || ' ' || r.payload::text, NFKC))`, terms)}
      ${cursor ? sql`AND ('relation'::text, r.id) > (${cursor.kind}::text, ${cursor.id}::uuid)` : sql``}`;
  const matches = selectedKind === 'record' ? recordMatches : selectedKind === 'relation'
    ? relationMatches : sql`${recordMatches} UNION ALL ${relationMatches}`;
  const rows = await db.execute(sql`SELECT * FROM (${matches}) matches ORDER BY kind, id LIMIT ${limit + 1}`);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor = rows.length > limit
    ? Buffer.from(JSON.stringify({ kind: last.kind, id: last.id, query: queryKey })).toString('base64url') : null;
  return c.json({ data: page, meta: { mode, next_cursor: nextCursor }, error: null });
});

search.put('/records/:id/versions/:versionId/index',
  requireAuth, requireScopes('records:read', 'records:write'), requireRoles('admin', 'editor'), async (c) => {
    const ids = z.object({ id: z.guid(), versionId: z.guid() }).safeParse(c.req.param());
    if (!ids.success) return invalid(c, 'Invalid Record or Version ID.');
    const [version] = await db.select({ title: recordVersions.contextSnapshot, text: recordVersions.plainText, content: recordVersions.content })
      .from(recordVersions).innerJoin(records, eq(records.id, recordVersions.recordId))
      .where(and(eq(records.id, ids.data.id), eq(recordVersions.id, ids.data.versionId), isNull(records.deletedAt), isNull(recordVersions.deletedAt)));
    if (!version) return c.json({ data: null, meta: {}, error: { code: 'RESOURCE_NOT_FOUND', message: 'Record version was not found.', details: [] } }, 404);
    let chunks;
    try {
      chunks = chunkRecordSearchText({ ...version, title: version.title?.title });
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return c.json({ data: null, meta: {}, error: { code: 'SEARCH_TEXT_TOO_LARGE', message: error.message, details: [] } }, 413);
    }
    const inserted = chunks.length ? await db.insert(recordSearchChunks).values(chunks.map((chunk) => ({
      ...chunk, recordVersionId: ids.data.versionId, encoder: ENCODER,
    }))).onConflictDoNothing().returning({ ordinal: recordSearchChunks.ordinal }) : [];
    let chunkCount = inserted.length;
    // An idempotent replay or concurrent indexer can have inserted earlier.
    if (!chunkCount || chunkCount < chunks.length) {
      const [indexed] = await db.execute(sql`SELECT count(*)::int AS chunk_count
        FROM dataset.record_search_chunks WHERE record_version_id=${ids.data.versionId} AND encoder=${ENCODER}`);
      chunkCount = indexed.chunk_count;
    }
    return c.json({ data: { record_version_id: ids.data.versionId, encoder: ENCODER, chunk_count: chunkCount }, meta: {}, error: null });
  });

// Edition applicability is recorded on the immutable Record version. Unknown
// or malformed dates never qualify. The current approval and source pin still apply.
const editionFrom = sql`v.context_snapshot->'metadata'->>'effective_from'`;
const editionUntil = sql`v.context_snapshot->'metadata'->>'effective_until'`;
const editionSeries = sql`v.context_snapshot->'metadata'->>'edition_series'`;
const procedureIdentifier = sql`v.context_snapshot->'metadata'->'procedure_id'`;
const procedureIdSchema = z.string().max(200).regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/u);
const procedureMatches = (procedureId) => sql`${procedureIdentifier} = to_jsonb(${procedureId}::text)`;
const registeredEdition = sql`jsonb_typeof(v.context_snapshot->'metadata'->'edition_series') = 'string'
  AND ${editionSeries} ~ '[^[:space:]]'`;
const editionBoundaryMatches = (boundary) => sql`(${editionFrom} = ${boundary} OR ${editionUntil} = ${boundary})`;
function editionEligibility(day) {
  return sql`v.source_pin_state='pinned'
    AND CASE WHEN ${editionFrom} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      AND pg_input_is_valid(${editionFrom}, 'date')
      THEN (${editionFrom})::date <= ${day}::date ELSE false END
    AND CASE WHEN ${editionUntil} IS NULL THEN true
      WHEN ${editionUntil} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        AND pg_input_is_valid(${editionUntil}, 'date')
      THEN ${day}::date < (${editionUntil})::date ELSE false END`;
}

const editionAssertion = z.object({ key: z.string().trim().min(1).max(200), value: z.string().trim().min(1).max(200) });

search.get('/editions',
  requireAuth, requireScopes('records:read', 'sources:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'),
  async (c) => {
    const parsed = querySchema.pick({ limit: true }).extend({
      as_of: z.string().date(),
      edition_series: z.string().min(1).max(200).refine((series) => series.trim().length > 0).optional(),
      procedure_id: procedureIdSchema.optional(),
      assertion_key: z.enum(proseAssertionKeys).optional(),
    }).refine((query) => Boolean(query.edition_series) !== Boolean(query.procedure_id)).safeParse(c.req.query());
    if (!parsed.success) return invalid(c, 'Provide an as_of date and exactly one of edition_series or procedure_id.');
    const { as_of: day, edition_series: series, procedure_id: procedureId, assertion_key: key, limit } = parsed.data;
    const scope = procedureId ? procedureMatches(procedureId) : sql`${editionSeries} = ${series} AND ${registeredEdition}`;
    const rows = await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL statement_timeout = '3s'`);
      return tx.execute(sql`
        SELECT r.id, v.id AS version_id, v.version_number AS revision,
          s.id AS source_id, v.source_revision, s.url AS source_url,
          left(v.plain_text, 2000) AS excerpt,
          ${procedureId ? sql`${procedureIdentifier} AS procedure_id` : sql`${editionSeries} AS edition_series`},
          v.context_snapshot->'metadata'->'edition_assertion' AS edition_assertion,
          ${editionFrom} AS effective_from, ${editionUntil} AS effective_until
        FROM dataset.record_versions v
        JOIN dataset.records r ON r.current_version_id=v.id AND r.id=v.record_id
        JOIN dataset.sources s ON s.id=v.source_id
        WHERE ${scope}
          AND ${recordEligibility(true)} AND ${editionEligibility(day)}
        ORDER BY ${editionFrom} DESC, r.id LIMIT ${limit + 1}`);
    }).catch((error) => {
      if (unwrapDatabaseError(error)?.code === '57014') return null;
      throw error;
    });
    if (!rows) return c.json({ data: null, meta: {}, error: { code: 'SEARCH_TIMEOUT', message: 'Edition lookup exceeded its time budget.', details: [] } }, 503);
    const truncated = rows.length > limit;
    const data = rows.slice(0, limit).map((row) => {
      const reviewed = editionAssertion.safeParse(row.edition_assertion).data ?? null;
      if (!key) return { ...row, edition_assertion: reviewed };
      if (reviewed?.key === key) {
        const value = normalizeProseValue(key, reviewed.value);
        return { ...row, edition_assertion: value === null ? null : { key, value },
          edition_assertion_origin: value === null ? null : 'reviewed' };
      }
      const assertion = extractEditionProseAssertion(row.excerpt, key);
      return { ...row, edition_assertion: assertion, edition_assertion_origin: assertion ? 'prose' : null };
    });
    const answer_guard = editionAnswerGuard(data.map((row) => ({ ...row, supports: true })), truncated,
      { requireAssertion: Boolean(key) });
    return c.json({ data, meta: { as_of: day, limit, truncated, answer_guard,
      ...(procedureId ? { procedure_id: procedureId } : { edition_series: series }),
      ...(key ? { assertion_key: key } : {}),
    }, error: null });
  });

search.get('/hybrid',
  requireAuth, requireScopes('records:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'),
  (c, next) => c.req.query('as_of') === undefined ? next() : requireScopes('sources:read')(c, next),
  async (c) => {
    // In-process benchmark hook. An HTTP request cannot supply a callback.
    const mark = c.env?.markHybridSearch;
    const reportPlan = c.env?.reportHybridPlan;
    mark?.('handler');
    const parsed = querySchema.pick({ q: true, mode: true, limit: true })
      .extend({ as_of: z.string().date().optional(), edition_boundary: z.string().date().optional(),
        edition_scope: z.literal('series').optional(),
        procedure_id: procedureIdSchema.optional() })
      .safeParse(c.req.query());
    if (!parsed.success) return invalid(c, 'Invalid hybrid query.');
    const { q, mode, limit, as_of: asOf, edition_boundary: boundary, edition_scope: editionScope,
      procedure_id: procedureId } = parsed.data;
    if (asOf && mode !== 'confirmed') return invalid(c, 'as_of requires confirmed mode.');
    if (boundary && !asOf) return invalid(c, 'edition_boundary requires as_of.');
    if (editionScope && !asOf) return invalid(c, 'edition_scope requires as_of.');
    if (procedureId && !asOf) return invalid(c, 'procedure_id requires as_of.');
    const scopedEvidence = boundary || editionScope || procedureId;
    const procedureCandidates = procedureId
      ? sql`AND v.source_pin_state='pinned' AND ${procedureMatches(procedureId)}` : sql``;
    const terms = q.normalize('NFKC').trim().split(/\s+/u).filter(Boolean);
    const localized = asOf ? null : cjkQuestion(q.normalize('NFKC'));
    const embedding = encodeSearchText(localized?.embeddingText ?? q);
    if (!embedding || terms.length > 12) return invalid(c, 'Provide one to twelve search terms containing letters or numbers.');
    const literal = literalMatches(recordDocument, terms);
    const normalizedQuery = terms.length === 1 ? terms[0].toLowerCase() : '';
    // Insert one missing internal character while preserving every supplied
    // character (including identifier digits). The query contains no LIKE metacharacters.
    const identifierSuffix = normalizedQuery.length <= 32
      ? /^[a-z]{5,}([0-9]{3,})$/.exec(normalizedQuery)?.[1] : undefined;
    const typoPatterns = identifierSuffix
      ? Array.from({ length: normalizedQuery.length - identifierSuffix.length }, (_, i) =>
        '%' + normalizedQuery.slice(0, i + 1) + '_' + normalizedQuery.slice(i + 1) + '%')
      : [];
    const typoMatches = sql.join(typoPatterns.map((pattern) => sql`${recordDocument} LIKE ${pattern}`), sql` OR `);
    const queryVector = JSON.stringify(embedding);
    const distance = sql`c.embedding <=> ${queryVector}::vector`;
    const englishQuestion = !asOf && terms.length >= 6 && /^[\x20-\x7e]+$/u.test(q) && q.endsWith('?');
    const topicalTerms = englishQuestion
      ? [...new Set(terms.map((term) => term.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, ''))
        .filter((term) => term.length >= 4 && !questionWords.has(term)))].toSorted((a, b) => b.length - a.length)
      : terms;
    const anchorGroups = localized ? localized.identifiers.map((word) => [word]) :
      englishQuestion || terms.length < 2 ? [] : terms.filter((term) =>
      /^(?:[a-z][a-z0-9_.:-]{4,}|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{3,})$/iu.test(term))
      .map((term) => [term]);
    const fragments = asOf ? [] : localized?.pairs ?? (englishQuestion ? questionTermPairs(topicalTerms) : queryFragmentPairs(terms));
    const contextSearch = Boolean(localized?.contextPairs.length);
    const lookup = () => {
      mark?.('pool');
      return db.transaction(runSearch);
    };
    const runSearch = async (tx) => {
      mark?.('transaction');
      await tx.execute(asOf ? sql`SET LOCAL statement_timeout = '3s'` : sql`
        SELECT set_config('statement_timeout', '3s', true),
               set_config('jit', 'off', true),
               set_config('hnsw.ef_search', '96', true),
               set_config('hnsw.iterative_scan', 'strict_order', true),
               set_config('hnsw.max_scan_tuples', '2000', true)`);
      mark?.('configured');
      const eligibility = sql`${recordEligibility(mode === 'confirmed')}
        ${asOf ? sql`AND ${editionEligibility(asOf)}` : sql``}
        ${boundary ? sql`AND ${editionBoundaryMatches(boundary)}` : sql``}
        ${editionScope ? sql`AND ${registeredEdition}` : sql``}
        ${procedureId ? sql`AND ${procedureMatches(procedureId)}` : sql``}`;
      const projection = sql`r.id, v.id AS version_id, v.version_number AS revision,
        v.context_snapshot->>'title' AS label, r.status AS state
        ${asOf ? sql`, s.id AS source_id, v.source_revision, s.url AS source_url,
          left(v.plain_text, 2000) AS excerpt` : sql``}
        ${editionScope ? sql`, ${editionSeries} AS edition_series` : sql``}
        ${asOf ? sql`, CASE WHEN jsonb_typeof(${procedureIdentifier}) = 'string' THEN ${procedureIdentifier} END AS procedure_id` : sql``}`;
      const eligibleVector = sql`
        FROM dataset.record_versions v
        JOIN dataset.records r ON r.current_version_id=v.id AND r.id=v.record_id
        LEFT JOIN dataset.sources s ON s.id=v.source_id
        WHERE ${eligibility}`;
      const vectorRoom = sql`(SELECT count(*) FROM lexical_hits) + (SELECT count(*) FROM typo_hits) < ${limit}`;
      const newVersion = sql`
        NOT EXISTS (SELECT 1 FROM lexical_hits h WHERE h.version_id=c.record_version_id)
        AND NOT EXISTS (SELECT 1 FROM typo_hits h WHERE h.version_id=c.record_version_id)`;
      const eligibleChunk = sql`EXISTS (SELECT 1 ${eligibleVector} AND v.id=c.record_version_id OFFSET 0)`;
      const vectorChunks = sql`
        FROM dataset.record_search_chunks c
        WHERE ${vectorRoom} AND c.encoder=${ENCODER} AND ${newVersion}`;
      const literalGroups = [...anchorGroups, ...fragments
        .filter(({ parts }) => !localized || parts.every((part) => !cjkBigrams(part).length))
        .map(({ parts }) => parts)];
      const textCandidates = sql.join(literalGroups.map((words) => literalMatches(recordDocument, words)), sql` OR `);
      const needsText = contextSearch || anchorGroups.length > 0 || fragments.length > 0;
      const minSimilarity = fragments.reduce((minimum, { cutoff }) => Math.min(minimum, cutoff), anchorGroups.length ? 0.3 : 0.5);
      const anchorMatches = sql.join(anchorGroups.map((words) => sql`(
        ${sql.join(words.map((term) => sql`strpos(normalized_text, lower(${term})) > 0`), sql` AND `)}
      )`), sql` OR `);
      const fragmentMatches = sql.join(fragments.map(({ parts, cutoff }) => {
        const matched = englishQuestion
          ? sql`normalized_text ~ ${'\\m' + parts[0] + '\\M'} AND normalized_text ~ ${'\\m' + parts[1]}`
          : sql.join(parts.map((part) => sql`strpos(normalized_text, ${part}) > 0`), sql` AND `);
        return sql`(similarity >= ${cutoff} AND ${matched})`;
      }), sql` OR `);
      const unrankedVersions = sql`${eligibleVector}
        AND NOT EXISTS (SELECT 1 FROM lexical_hits h WHERE h.version_id=v.id)
        AND NOT EXISTS (SELECT 1 FROM typo_hits h WHERE h.version_id=v.id)`;
      const availableVersions = sql`${unrankedVersions}
        AND ${vectorRoom} AND (SELECT count(*) FROM sample_chunks) > 128`;
      const selectedVersions = literalGroups.length ? sql`
        SELECT v.id ${availableVersions} AND (${textCandidates}) LIMIT 129
      ` : sql`SELECT version_id AS id FROM lexical_hits WHERE false`;
      // Keep common terms from filling the shortlist before rarer topics are seen.
      // Each standalone probe lets PostgreSQL plan against its own trigram pattern.
      const englishProbes = englishQuestion ? [...new Set(fragments.map(({ parts }) => parts[0]))] : [];
      const textCandidateCtes = localized?.cues.length
        ? cjkCandidateCtes(localized, unrankedVersions, availableVersions, selectedVersions, vectorRoom)
        : englishProbes.length ? sql`
          english_cue_hits AS MATERIALIZED (
            ${sql.join(englishProbes.map((word) => sql`SELECT ARRAY(
              SELECT v.id ${availableVersions}
              AND ${literalMatches(recordDocument, [word])}
              LIMIT 33
            ) AS ids`), sql` UNION ALL `)}
          ), matching_versions AS MATERIALIZED (
            SELECT hit.id FROM english_cue_hits cue CROSS JOIN LATERAL unnest(cue.ids[1:32]) AS hit(id)
            GROUP BY hit.id
            ORDER BY count(*) FILTER (WHERE cardinality(cue.ids) < 33) DESC, count(*) DESC, hit.id
            LIMIT 128
          )
        ` : sql`matching_versions AS MATERIALIZED (${selectedVersions})`;
      const candidatesSaturated = englishProbes.length
        ? sql`EXISTS (SELECT 1 FROM english_cue_hits WHERE cardinality(ids) = 33)`
        : sql`(SELECT count(*) FROM matching_versions) > 128`;
      // A natural English question without an independent term pair has no
      // text corroboration for vector-only matches. Literal results still apply.
      const vectorScores = englishQuestion && !fragments.length
        ? sql`SELECT version_id AS record_version_id, NULL::double precision AS similarity FROM lexical_hits WHERE false`
        : asOf ? sql`
        SELECT c.record_version_id, max(1 - (${distance})) AS similarity
        ${vectorChunks}
        ${scopedEvidence ? sql`AND c.record_version_id IN (SELECT v.id ${eligibleVector})`
          : sql`AND 1 - (${distance}) >= 0`}
        GROUP BY c.record_version_id
      ` : sql`
        WITH sample_chunks AS MATERIALIZED (
          -- Count up to 129 keys. Read content and vectors only for scoring.
          SELECT c.record_version_id, c.ordinal
          FROM dataset.record_search_chunks c
          WHERE ${vectorRoom} AND c.encoder=${ENCODER} LIMIT 129
        ), ${textCandidateCtes},
        ${needsText ? sql`anchored AS MATERIALIZED (SELECT id FROM matching_versions LIMIT 128),` : sql``}
        nearest AS MATERIALIZED (
          SELECT c.record_version_id, c.content, ${distance} AS distance
            ${contextSearch ? sql`, c.embedding` : sql``}
          ${vectorChunks}
          AND (SELECT count(*) FROM sample_chunks) > 128
          ${contextSearch || fragments.length ? sql`AND ${candidatesSaturated}` : sql``}
          AND ${eligibleChunk}
          ORDER BY distance LIMIT ${Math.max(64, limit * 8)}
        ), scored AS (
          SELECT n.* FROM nearest n
          -- The exact path already scores every chunk of each anchored version.
          ${needsText ? sql`WHERE NOT EXISTS (SELECT 1 FROM anchored a WHERE a.id=n.record_version_id)` : sql``}
          UNION ALL
          SELECT c.record_version_id, c.content, ${distance} AS distance
            ${contextSearch ? sql`, c.embedding` : sql``}
          FROM sample_chunks sample
          JOIN dataset.record_search_chunks c ON c.record_version_id=sample.record_version_id
            AND c.encoder=${ENCODER} AND c.ordinal=sample.ordinal
          WHERE (SELECT count(*) FROM sample_chunks) <= 128 AND ${newVersion} AND ${eligibleChunk}
          ${needsText ? sql`
            UNION ALL
            SELECT c.record_version_id, c.content, ${distance} AS distance
              ${contextSearch ? sql`, c.embedding` : sql``}
            FROM anchored
            JOIN dataset.record_search_chunks c ON c.record_version_id=anchored.id AND c.encoder=${ENCODER}
          ` : sql``}
        ), normalized AS MATERIALIZED (
          SELECT record_version_id, 1 - distance AS similarity
            ${needsText ? sql`, lower(normalize(content, NFKC)) AS normalized_text` : sql``}
            ${contextSearch ? sql`, embedding` : sql``}
          FROM scored ${contextSearch ? sql`` : sql`WHERE 1 - distance >= ${minSimilarity}`}
        ${contextSearch ? sql`
        ), corroborated AS MATERIALIZED (
          SELECT record_version_id, similarity, normalized_text,
            (SELECT count(*) FROM (
              SELECT 1 FROM cjk_specific_pairs pair
              WHERE CASE WHEN strpos(normalized_text, pair.first_term) > 0
                            AND strpos(normalized_text, pair.second_term) > 0
                         THEN normalized_text ~ pair.pattern ELSE false END
                AND ((1 - (embedding <=> pair.first_embedding))
                  + (1 - (embedding <=> pair.second_embedding))) / 2 >= 0.10
              LIMIT 4
            ) matched) AS context_pairs
          FROM normalized
        ` : sql``}
        )
        ${contextSearch ? sql`SELECT DISTINCT ON (record_version_id) record_version_id, similarity, context_pairs`
          : sql`SELECT record_version_id, max(similarity) AS similarity`}
        FROM ${contextSearch ? sql`corroborated` : sql`normalized`}
        WHERE ${fragments.length ? sql`(${fragmentMatches})` : localized ? sql`false` : sql`similarity >= 0.5`}
        ${anchorGroups.length ? sql`OR (similarity >= 0.3 AND (${anchorMatches}))` : sql``}
        ${contextSearch ? sql`OR context_pairs > 0
          ORDER BY record_version_id, context_pairs DESC, similarity DESC` : sql`GROUP BY record_version_id`}
      `;

      // Keep literal matching independent of result ID order so it can use the
      // trigram index. Try word-level typo matches only after a literal miss.
      // When a text check is required and the matching versions fit the budget,
      // score their chunks exactly. Larger sets can also use the HNSW shortlist.
      mark?.('query');
      const statement = sql`
        WITH literal_versions AS MATERIALIZED (
          SELECT v.id
          FROM dataset.record_versions v
          WHERE v.is_current AND v.deleted_at IS NULL AND ${literal}
            ${procedureCandidates}
        ), lexical_hits AS MATERIALIZED (
          SELECT ${projection}
          FROM literal_versions l
          JOIN dataset.record_versions v ON v.id=l.id
          JOIN dataset.records r ON r.current_version_id=v.id AND r.id=v.record_id
          LEFT JOIN dataset.sources s ON s.id=v.source_id
          WHERE ${eligibility}
        ), typo_versions AS MATERIALIZED (
          ${identifierSuffix ? sql`
            SELECT v.id
            FROM dataset.record_versions v
            WHERE NOT EXISTS (SELECT 1 FROM lexical_hits)
              AND v.is_current AND v.deleted_at IS NULL
              ${procedureCandidates}
              AND ${recordDocument} LIKE ${'%' + identifierSuffix + '%'}
              AND (${typoMatches})
          ` : sql`SELECT version_id AS id FROM lexical_hits WHERE false`}
        ), typo_hits AS MATERIALIZED (
          SELECT ${projection}, false AS lexical_match, true AS typo_match
          FROM typo_versions t
          JOIN dataset.record_versions v ON v.id=t.id
          JOIN dataset.records r ON r.current_version_id=v.id AND r.id=v.record_id
          LEFT JOIN dataset.sources s ON s.id=v.source_id
          WHERE ${eligibility}
          ORDER BY r.id LIMIT ${limit}
        ), text_ranked AS (
          SELECT h.*, score.similarity ${contextSearch ? sql`, 0 AS context_pairs` : sql``}
          FROM (
            SELECT h.*, true AS lexical_match, false AS typo_match FROM lexical_hits h
            UNION ALL
            SELECT * FROM typo_hits
          ) h
          LEFT JOIN LATERAL (
            SELECT max(1 - (c.embedding <=> ${queryVector}::vector)) AS similarity
            FROM dataset.record_search_chunks c
            WHERE c.record_version_id=h.version_id AND c.encoder=${ENCODER}
          ) score ON true
        ), vector_scores AS MATERIALIZED (
          ${vectorScores}
        ), vector_ranked AS (
          SELECT ${projection}, false AS lexical_match, false AS typo_match, score.similarity
            ${contextSearch ? sql`, score.context_pairs` : sql``}
          FROM vector_scores score
          JOIN dataset.record_versions v ON v.id=score.record_version_id
          JOIN dataset.records r ON r.current_version_id=v.id AND r.id=v.record_id
          LEFT JOIN dataset.sources s ON s.id=v.source_id
          WHERE ${eligibility}
          ORDER BY ${contextSearch ? sql`score.context_pairs DESC,` : sql``} score.similarity DESC, r.id LIMIT ${limit}
        )
        SELECT * FROM (
          SELECT * FROM text_ranked UNION ALL SELECT * FROM vector_ranked
        ) ranked
        ORDER BY lexical_match DESC, typo_match DESC,
          ${contextSearch ? sql`context_pairs DESC,` : sql``}
          CASE WHEN NOT typo_match THEN similarity END DESC NULLS LAST, id
        LIMIT ${limit}`;
      if (reportPlan) {
        const [row] = await tx.execute(sql`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${statement}`);
        reportPlan(row['QUERY PLAN'][0]);
      }
      const result = tx.execute(statement);
      if (!mark) return result;
      const rows = await result;
      mark('result');
      return rows;
    };
    mark?.('queued');
    const data = await (asOf ? lookup() : runCurrentSearch(lookup)).catch((error) => {
      if (unwrapDatabaseError(error)?.code === '57014') return null;
      throw error;
    });
    mark?.('settled');
    if (!data) return c.json({ data: null, meta: {}, error: { code: 'SEARCH_TIMEOUT', message: 'Hybrid search exceeded its time budget.', details: [] } }, 503);
    return c.json({ data: contextSearch ? data.map(({ context_pairs, ...row }) => row) : data, meta: {
      mode, encoder: ENCODER, comparison: contextSearch ? 'lexical-then-typo-then-cjk-context-then-cosine' : 'lexical-then-typo-then-cosine',
      ...(asOf ? { as_of: asOf } : {}), ...(boundary ? { edition_boundary: boundary } : {}),
      ...(editionScope ? { edition_scope: editionScope } : {}),
      ...(procedureId ? { procedure_id: procedureId, ...(data.length ? {} : { answer_guard: answerGuard([], false) }) } : {}),
    }, error: null });
  });

export default search;
