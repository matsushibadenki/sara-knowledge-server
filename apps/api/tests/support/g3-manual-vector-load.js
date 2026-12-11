import { expect } from 'bun:test';
import { sql } from '../../src/db/client.js';
import { chunkRecordSearchText, encodeSearchText, ENCODER } from '../../src/services/search-encoder.js';
import { withWorkspaceFixture } from './workspace-fixture.js';

const clients = 20;
const languages = ['en-US', 'ja', 'zh-CN'];

const describe = (values) => {
  const ordered = values.toSorted((a, b) => a - b);
  return { count: ordered.length, p95_ms: ordered[Math.ceil(ordered.length * 0.95) - 1] ?? null };
};

const searchIntervals = [
  ['dispatch_and_auth', 'start', 'handler'], ['query_input', 'handler', 'queued'],
  ['admission', 'queued', 'pool'], ['pool_and_begin', 'pool', 'transaction'],
  ['transaction_settings', 'transaction', 'configured'], ['sql_construction', 'configured', 'query'],
  ['search_sql_round_trip', 'query', 'result'], ['commit_and_release', 'result', 'settled'],
  ['response', 'settled', 'end'],
];

function summarizeSearchTiming(rows) {
  const successful = rows.filter(({ status }) => status === 200);
  const slowest = successful.toSorted((a, b) => b.elapsed - a.elapsed).slice(0, Math.ceil(successful.length / 20));
  const duration = (row, from, to) => row.timing[to] - row.timing[from];
  expect(successful.every((row) => searchIntervals.every(([, from, to]) => {
    const interval = duration(row, from, to);
    return Number.isFinite(interval) && interval >= 0;
  }))).toBe(true);
  const elapsed = (samples) => describe(samples.map(({ elapsed }) => elapsed));
  return {
    ...elapsed(successful),
    stages: Object.fromEntries(searchIntervals.map(([name, from, to]) => [name, {
      ...describe(successful.map((row) => duration(row, from, to))),
      slowest_5pct_mean_ms: slowest.length ? slowest.reduce((sum, row) => sum + duration(row, from, to), 0) / slowest.length : null,
    }])),
  };
}

function summarizeQueryTiming(reads) {
  const groups = new Map();
  for (const row of reads) {
    if (!Number.isFinite(row.timing.pool) || !Number.isFinite(row.timing.settled)) continue;
    if (!groups.has(row.q)) groups.set(row.q, []);
    groups.get(row.q).push(row.timing);
  }
  return [...groups].map(([query, samples]) => {
    const occupied = samples.map(({ pool, settled }) => settled - pool);
    return {
      query, calls: samples.length,
      total_slot_ms: occupied.reduce((sum, ms) => sum + ms, 0),
      slot: describe(occupied),
      sql: describe(samples.filter(({ result }) => Number.isFinite(result)).map(({ query: start, result }) => result - start)),
      admission: describe(samples.map(({ queued, pool }) => pool - queued)),
    };
  }).sort((a, b) => b.total_slot_ms - a.total_slot_ms);
}

function reportSearchTiming(reads, writes, waveWindows) {
  const overlaps = (row, { start, end }) => row.start < end && start < row.timing.end;
  const active = reads.filter((row) => waveWindows.some((wave) => overlaps(row, wave)));
  const activeRows = new Set(active);
  const startedInWave = reads.filter(({ start }) => waveWindows.some((wave) => wave.start <= start && start < wave.end));
  const startedInWaveRows = new Set(startedInWave);
  const stageNames = [...new Set(writes.map(({ stage }) => stage))];
  // A request can overlap more than one write stage, even within a single wave.
  const byWrite = Object.fromEntries(stageNames.map((stage) => {
    const windows = writes.filter((write) => write.stage === stage);
    return [stage, {
      write: describe(windows.map(({ start, end }) => end - start)),
      searches: summarizeSearchTiming(active.filter((row) => windows.some((window) => overlaps(row, window)))),
    }];
  }));
  console.log(JSON.stringify({ g3_search_timing: {
    all: summarizeSearchTiming(reads),
    correction_wave: summarizeSearchTiming(active),
    between_waves: summarizeSearchTiming(reads.filter((row) => !activeRows.has(row))),
    starts_in_wave: summarizeSearchTiming(startedInWave),
    starts_between_waves: summarizeSearchTiming(reads.filter((row) => !startedInWaveRows.has(row))),
    by_query: summarizeQueryTiming(reads),
    by_write: byWrite,
  } }));
}

async function reportHnswAllocation() {
  await sql.begin(async (tx) => {
    // The same vector rows are used for all four independent temporary builds.
    await tx`CREATE TEMP TABLE g3_hnsw_sample ON COMMIT DROP AS
      SELECT row_number() OVER (ORDER BY record_version_id, encoder, ordinal) AS position, embedding
      FROM dataset.record_search_chunks ORDER BY record_version_id, encoder, ordinal LIMIT 12000`;
    await tx`CREATE TEMP TABLE g3_hnsw_probe (embedding vector(256)) ON COMMIT DROP`;
    const [{ vectors }] = await tx`SELECT count(*)::int AS vectors FROM pg_temp.g3_hnsw_sample`;
    const builds = [];
    for (const reverse of [false, true, true, false]) {
      await tx`TRUNCATE pg_temp.g3_hnsw_probe`;
      await tx`INSERT INTO pg_temp.g3_hnsw_probe
        SELECT embedding FROM pg_temp.g3_hnsw_sample ORDER BY CASE WHEN ${reverse} THEN -position ELSE position END`;
      await tx`CREATE INDEX g3_hnsw_probe_idx ON pg_temp.g3_hnsw_probe USING hnsw (embedding vector_cosine_ops)`;
      const [{ bytes }] = await tx`SELECT pg_relation_size('pg_temp.g3_hnsw_probe_idx')::float8 AS bytes`;
      builds.push({ order: reverse ? 'reverse' : 'forward', bytes });
      await tx`DROP INDEX pg_temp.g3_hnsw_probe_idx`;
    }
    console.log(JSON.stringify({ g3_manual_hnsw_probe: { vectors, builds } }));
  });
}

export async function runManualVectorLoad({
  documents, otherSections, absent, correctionWaves = [], noIntactTerms = false, repetitions = 8, wavePauseMs = 0,
  scale = 100_000, longDistractors = false, mixedContent = false, measurePhases = false, probeHnsw = false,
  sustainedCycles = 0, fixedCorpus, seedOnly = false, profileSearch = false, explainSearch = false,
}) {
  if (seedOnly && !fixedCorpus) throw new Error('Set G3_FIXED_CORPUS to seed a reusable corpus.');
  const namespace = fixedCorpus || 'g3-manual-' + crypto.randomUUID();
  const distractorCount = scale - documents.length;
  await withWorkspaceFixture(async ({ request, headers, roleHeaders, scope }) => {
    const reviewer = await roleHeaders('reviewer');
    const writes = [];
    async function write(path, method, status, payload, auth = headers, stage) {
      const start = profileSearch && stage ? performance.now() : undefined;
      const reply = await request('/api/v1' + path, { method, headers: auth, body: JSON.stringify(payload) });
      if (start !== undefined) writes.push({ stage, start, end: performance.now() });
      expect(reply.response.status, method + ' ' + path).toBe(status);
      return reply.body.data;
    }
    async function approve(record, inWave = false) {
      const review = await write(`/records/${record.id}/submit-review`, 'POST', 201, {}, headers, inWave ? 'submit_review' : undefined);
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200,
        { decision: 'approved' }, reviewer, inWave ? 'approve' : undefined);
    }
    const index = (record, inWave = false) => write(`/search/records/${record.id}/versions/${record.current_version.id}/index`,
      'PUT', 200, {}, headers, inWave ? 'index' : undefined);
    const entries = [];
    const corpusText = [...documents.map((doc) => `${doc.title} ${doc.excerpt}`), ...otherSections]
      .join('\n').normalize('NFKC').toLowerCase();
    for (const doc of seedOnly ? [] : documents) {
      if (noIntactTerms) {
        expect(doc.q.toLowerCase().split(' ').every((term) => !corpusText.includes(term))).toBe(true);
      }
      const source = await write('/sources', 'POST', 201, { title: doc.title, source_type: 'manual', url: doc.url });
      const body = { title: doc.title, plain_text: doc.excerpt, content: doc.content ?? { text: doc.excerpt }, source_id: source.id };
      const record = await write('/records', 'POST', 201, { ...body, record_type: 'plain_text' });
      await approve(record);
      const indexed = await index(record);
      if (doc.minimumChunks) expect(indexed.chunk_count).toBeGreaterThanOrEqual(doc.minimumChunks);
      entries.push({ ...doc, source, record, body });
    }
    if (!fixedCorpus) scope.defer(() => sql.begin(async (tx) => {
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));
    const templates = Array.from({ length: longDistractors ? 96 : 768 }, (_, n) => {
      const body = otherSections[n % otherSections.length] + ` [${n}]`;
      const title = longDistractors ? `Development note ${n}` : body;
      const layout = mixedContent ? Math.floor(n / otherSections.length) % 3 : 0;
      const content = [
        { text: body },
        { text: body, layout: 'supplemented', settings: { mode: 'preview', approved_for: 'diagnostics' } },
        { text: otherSections[n % otherSections.length].split('\n\n')[0], layout: 'distinct',
          settings: { mode: 'validation', approved_for: 'maintenance logging' } },
      ][layout];
      const chunks = longDistractors ? chunkRecordSearchText({ title, text: body, content })
        : [{ ordinal: 0, content: body, embedding: encodeSearchText(body) }];
      if (longDistractors) expect(chunks.length).toBeGreaterThan(1);
      return { n, title, body, content, chunks };
    });
    const loadStart = performance.now();
    if (fixedCorpus && !seedOnly) {
      const [{ count }] = await sql`SELECT count(*)::int AS count FROM dataset.records WHERE external_system=${namespace}`;
      expect(count).toBe(distractorCount);
    } else await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE manual_templates (n int, title text, body text, content jsonb, chunks jsonb) ON COMMIT DROP`;
      await tx`INSERT INTO manual_templates
        SELECT n, title, body, content, chunks FROM jsonb_to_recordset(${JSON.stringify(templates)}::jsonb)
          AS t(n int, title text, body text, content jsonb, chunks jsonb)`;
      await tx`INSERT INTO dataset.records (id, record_type, title, status, external_system, external_id)
        SELECT md5(${namespace} || i)::uuid, 'plain_text', t.title, 'approved', ${namespace}, i::text
        FROM generate_series(1, ${distractorCount}::int) seed(i)
        JOIN manual_templates t ON t.n=i%${templates.length}::int`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, plain_text, is_current, source_pin_state, context_snapshot)
        SELECT md5(r.id::text)::uuid, r.id, 1, t.content,
          t.body, true, 'none', jsonb_build_object('title', r.title)
        FROM dataset.records r JOIN manual_templates t ON t.n=r.external_id::int%${templates.length}::int
        WHERE r.external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`CREATE TEMP TABLE manual_chunks ON COMMIT DROP AS
        SELECT t.n, c.ordinal, c.content, c.embedding::vector(256) AS embedding
        FROM manual_templates t CROSS JOIN LATERAL jsonb_to_recordset(t.chunks)
          AS c(ordinal int, content text, embedding text)`;
      await tx`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT r.current_version_id, ${ENCODER}, c.ordinal, c.content, c.embedding FROM dataset.records r
        JOIN manual_chunks c ON c.n=r.external_id::int%${templates.length}::int WHERE r.external_system=${namespace}`;
    });
    const loadMs = performance.now() - loadStart;
    await sql`ANALYZE dataset.records, dataset.record_versions, dataset.record_search_chunks`;
    if (seedOnly) return;
    async function reportStorage() {
      const [storage] = await sql`SELECT count(*)::int AS chunks,
        pg_total_relation_size('dataset.record_search_chunks')::float8 AS total_bytes,
        pg_table_size('dataset.record_search_chunks')::float8 AS table_bytes,
        pg_relation_size('dataset.record_search_chunks_cosine_idx')::float8 AS hnsw_bytes
        FROM dataset.record_search_chunks`;
      console.log(JSON.stringify({ g3_manual_storage: { records: scale, ...storage } }));
    }
    if (longDistractors && !measurePhases) await reportStorage();
    async function search(q, reportHybridPlan) {
      const start = performance.now();
      const timing = profileSearch ? { start } : undefined;
      const environment = timing || reportHybridPlan ? {
        ...(timing ? { markHybridSearch: (stage) => { timing[stage] = performance.now(); } } : {}),
        reportHybridPlan,
      } : undefined;
      const { response, body } = await request('/api/v1/search/hybrid?' + new URLSearchParams({
        q, mode: 'confirmed', limit: '10',
      }), { headers }, environment);
      const end = performance.now();
      if (timing) timing.end = end;
      return { q, start, status: response.status, elapsed: end - start, rows: body.data ?? [], timing };
    }
    const variants = [
      ...entries.flatMap((doc) => [doc.q, doc.alternate].filter(Boolean).map((q) => ({ doc, q }))),
      ...absent.map((q) => ({ q })),
    ];
    // A stride that shares a factor with the fixture size would skip variants.
    const stride = variants.length % 7 === 0 ? 1 : 7;
    async function readQueries(rounds) {
      const readings = await Promise.all(Array.from({ length: clients }, async (_, client) => {
        const rows = [];
        for (let step = client; step < variants.length * rounds; step += clients) {
          const { doc, q } = variants[step * stride % variants.length];
          rows.push({ ...await search(q), doc, q });
        }
        return rows;
      }));
      return readings.flat();
    }
    const hit = ({ doc, rows }) => rows.some(({ id }) => entries.find((entry) => entry.record.id === id)?.operation === doc.operation);
    const firstHit = (row) => hit({ ...row, rows: row.rows.slice(0, 1) });
    const summarizeQueries = (observed) => {
      const positives = observed.filter(({ doc }) => doc);
      const negatives = observed.filter(({ doc }) => !doc);
      return {
        ...describe(observed.filter(({ status }) => status === 200).map(({ elapsed }) => elapsed)),
        queries: observed.length, errors: observed.filter(({ status }) => status !== 200).length,
        statuses: Object.fromEntries([...new Set(observed.map(({ status }) => status))]
          .map((status) => [status, observed.filter((row) => row.status === status).length])),
        positives: positives.length, hits: positives.filter(hit).length, negative_queries: negatives.length,
        first_hits: positives.filter(firstHit).length,
        false_hits: negatives.filter(({ rows }) => rows.length).length,
        load_ms: loadMs,
        by_language: Object.fromEntries(languages.map((language) => [language,
          positives.filter(({ doc }) => doc.language === language).filter(hit).length])),
        latency_by_language: Object.fromEntries(languages.map((language) => [language, describe(positives
          .filter(({ doc, status }) => doc.language === language && status === 200).map(({ elapsed }) => elapsed))])),
      };
    };
    let observed;
    if (measurePhases) {
      const first = summarizeQueries(await readQueries(1));
      console.log(JSON.stringify({ g3_manual_first: first }));
      const warmup = summarizeQueries(await readQueries(2));
      console.log(JSON.stringify({ g3_manual_warmup: warmup }));
      for (let trial = 1; trial <= 3; trial++) {
        observed = await readQueries(repetitions);
        console.log(JSON.stringify({ g3_manual_warmed: { trial, ...summarizeQueries(observed) } }));
      }
      if (longDistractors) await reportStorage();
    } else {
      observed = await readQueries(repetitions);
    }
    const positives = observed.filter(({ doc }) => doc);
    const negatives = observed.filter(({ doc }) => !doc);
    const steady = summarizeQueries(observed);
    if (noIntactTerms) {
      expect(observed.flatMap(({ rows }) => rows).some((row) => row.lexical_match || row.typo_match)).toBe(false);
    }
    console.log(JSON.stringify({ g3_manual_steady: steady }));
    if (profileSearch) console.log(JSON.stringify({ g3_steady_timing: summarizeSearchTiming(observed) }));
    const wrongFirst = positives.filter((row) => row.rows.length && !firstHit(row));
    for (const q of new Set(wrongFirst.map((row) => row.q))) {
      const misses = wrongFirst.filter((row) => row.q === q);
      const [sample] = misses;
      console.log(JSON.stringify({ g3_manual_wrong_first: { q, language: sample.doc.language,
        operation: sample.doc.operation, misses: misses.length, first: sample.rows[0].label,
        similarity: sample.rows[0].similarity } }));
    }
    for (const q of new Set(positives.filter((row) => !hit(row)).map((row) => row.q))) {
      const missed = positives.filter((row) => row.q === q && !hit(row));
      console.log(JSON.stringify({ g3_manual_missed_query: { q, language: missed[0].doc.language,
        operation: missed[0].doc.operation, misses: missed.length } }));
    }
    for (const q of new Set(negatives.filter(({ rows }) => rows.length).map((row) => row.q))) {
      const sample = negatives.find((row) => row.q === q && row.rows.length > 0);
      console.log(JSON.stringify({ g3_manual_negative_hit: { q,
        hits: negatives.filter((row) => row.q === q && row.rows.length > 0).length,
        first: sample.rows[0].label } }));
    }
    for (const row of observed.filter(({ status }) => status !== 200)
      .filter((row, i, failures) => failures.findIndex(({ q, status }) => q === row.q && status === row.status) === i)) {
      console.log(JSON.stringify({ g3_manual_failed_query: { q: row.q, status: row.status } }));
    }

    const explainQueries = async () => {
      // Run serially after the load interval so plan collection cannot occupy a measured slot.
      const failed = [];
      for (const q of new Set(variants.map(({ q }) => q))) {
        let plan;
        const result = await search(q, (value) => { plan = value; });
        if (result.status !== 200 || !plan?.Plan) {
          failed.push({ q, status: result.status });
        } else {
          console.log(JSON.stringify({ g3_query_plan: { q, plan } }));
        }
      }
      expect(failed).toEqual([]);
    };
    if (!correctionWaves.length) {
      if (explainSearch) await explainQueries();
      return;
    }
    const groups = correctionWaves.map((operation) => entries.filter((entry) => entry.operation === operation));
    const waves = Array.from({ length: sustainedCycles || 1 }, () => groups).flat();
    const changing = groups.flat();
    expect(waves.every((wave) => wave.length > 0)).toBe(true);
    const expired = new Set();
    const concurrent = [];
    let working = true;
    const readers = Promise.allSettled(Array.from({ length: clients }, async (_, client) => {
      for (let n = 0; working; n++) {
        const doc = changing[(client + n) % changing.length];
        const probe = (client + n) % 2 === 0;
        const { doc: target, q } = probe ? { doc, q: doc.fallback } : variants[(client + n) % variants.length];
        // Capture only corrections known to have committed before the request.
        // Reads already in flight may legally run against an earlier snapshot.
        const expiredBeforeRead = [...expired];
        const result = await search(q);
        const ids = result.rows.map(({ version_id }) => version_id);
        concurrent.push({ ...result, guarded: expiredBeforeRead.length > 0, probe, target,
          leaked: ids.some((id) => expiredBeforeRead.includes(id)) });
      }
    }));
    const correct = async (doc) => {
      const oldVersion = doc.record.current_version.id;
      const source = await write(`/sources/${doc.source.id}`, 'PATCH', 200, {
        expected_revision: doc.source.revision, title: `${doc.title} (revision ${doc.source.revision + 1})`,
      }, headers, 'source_patch');
      doc.source = source;
      const committed = performance.now();
      expired.add(oldVersion);
      const expiredAfterCorrection = [...expired];
      const old = await search(doc.fallback);
      expect(old.status).toBe(200);
      expect(old.rows.some(({ version_id }) => expiredAfterCorrection.includes(version_id))).toBe(false);
      const [oldChunk] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks WHERE record_version_id=${oldVersion}`;
      expect(oldChunk.count).toBeGreaterThan(0);
      const replacement = await write(`/records/${doc.record.id}`, 'PATCH', 200, {
        ...doc.body, expected_version: doc.record.current_version.version_number,
      }, headers, 'record_patch');
      doc.record = replacement;
      const version = replacement.current_version.id;
      await approve(replacement, true);
      const expiredBeforeIndex = [...expired];
      const beforeIndex = await search(doc.fallback);
      expect(beforeIndex.status).toBe(200);
      expect(beforeIndex.rows.some(({ version_id }) => version_id === version || expiredBeforeIndex.includes(version_id))).toBe(false);
      const indexStart = performance.now();
      const indexedVersion = await index(replacement, true);
      const indexed = performance.now();
      for (let attempt = 0; attempt < 10; attempt++) {
        const after = await search(doc.fallback);
        if (after.rows.some(({ version_id }) => version_id === version)) {
          const visible = performance.now();
          return { language: doc.language, operation: doc.operation, source_id: source.id, source_revision: source.revision,
            old_chunks: oldChunk.count, new_chunks: indexedVersion.chunk_count, index_ms: indexed - indexStart,
            pre_index_ms: indexStart - committed, index_commit_to_visible_ms: visible - indexed,
            correction_to_visible_ms: visible - committed, index_to_visible_ms: visible - indexStart };
        }
      }
      return { language: doc.language, operation: doc.operation, old_chunks: oldChunk.count, index_ms: indexed - indexStart, correction_to_visible_ms: null };
    };
    const updates = [];
    const waveWindows = [];
    const loadStarted = performance.now();
    try {
      for (const [i, wave] of waves.entries()) {
        if (i > 0 && wavePauseMs > 0) {
          const delay = sustainedCycles ? loadStarted + i * wavePauseMs - performance.now() : wavePauseMs;
          if (delay > 0) await Bun.sleep(delay);
        }
        const waveStart = profileSearch ? performance.now() : undefined;
        const settled = await Promise.allSettled(wave.map(correct));
        if (waveStart !== undefined) waveWindows.push({ start: waveStart, end: performance.now() });
        updates.push(...settled);
        if (settled.some(({ status }) => status === 'rejected')) break;
      }
    } finally {
      working = false;
    }
    const reads = await readers;
    const loadMsWithCorrections = performance.now() - loadStarted;
    for (const result of [...updates, ...reads]) if (result.status === 'rejected') throw result.reason;
    const guarded = concurrent.filter(({ guarded, status }) => guarded && status === 200);
    expect(guarded.length).toBeGreaterThan(0);
    const leaks = guarded.filter(({ leaked }) => leaked);
    expect(leaks).toHaveLength(0);
    const discovery = concurrent.filter(({ target, probe }) => target && !probe);
    const noAnswer = concurrent.filter(({ target, probe }) => !target && !probe);
    const corrections = updates.map(({ value }) => value);
    const failedSearches = concurrent.filter(({ status }) => status !== 200).map(({ q, status }) => ({ q, status }));
    let jobWaits = [];
    if (sustainedCycles) {
      expect(corrections.filter(({ correction_to_visible_ms }) => correction_to_visible_ms !== null)).toHaveLength(changing.length * sustainedCycles);
      // checked_at uses the Worker statement's now(). Wait after the timed
      // writes and reads so polling does not affect search or index timings.
      const keys = corrections.map(({ source_id, source_revision }) => ({ source_id, source_revision }));
      const deadline = performance.now() + 10_000;
      while (performance.now() < deadline) {
        jobWaits = await sql`SELECT j.source_id,j.source_revision,extract(epoch FROM (j.checked_at-j.queued_at))::float8 * 1000 AS wait_ms
          FROM jsonb_to_recordset(${JSON.stringify(keys)}::jsonb) AS expected(source_id uuid, source_revision int)
          JOIN memory.evidence_revalidation_jobs j USING (source_id, source_revision) WHERE j.checked_at IS NOT NULL`;
        if (jobWaits.length === keys.length) break;
        await Bun.sleep(100);
      }
      expect(jobWaits).toHaveLength(keys.length);
    }
    console.log(JSON.stringify({ g3_manual_overlap: {
      ...describe(concurrent.filter(({ status }) => status === 200).map(({ elapsed }) => elapsed)),
      clients, waves: waves.length, wall_ms: loadMsWithCorrections, queries: concurrent.length, errors: failedSearches.length,
      failed_searches: failedSearches,
      discovery: discovery.length, discovery_hits: discovery.filter(({ target: doc, rows }) => hit({ doc, rows })).length,
      discovery_latency_by_language: Object.fromEntries(languages.map((language) => [language, describe(discovery
        .filter(({ target, status }) => target.language === language && status === 200).map(({ elapsed }) => elapsed))])),
      negative_queries: noAnswer.length, false_hits: noAnswer.filter(({ rows }) => rows.length > 0).length,
      guarded: guarded.length, stale: leaks.length, corrections,
      revalidation_wait: describe(jobWaits.map(({ wait_ms }) => wait_ms)),
      pre_index: describe(corrections.flatMap(({ pre_index_ms }) => pre_index_ms ?? [])),
      index_to_visible: describe(corrections.flatMap(({ index_to_visible_ms }) => index_to_visible_ms ?? [])),
      index_request: describe(corrections.map(({ index_ms }) => index_ms)),
      index_commit_to_visible: describe(corrections.flatMap(({ index_commit_to_visible_ms }) => index_commit_to_visible_ms ?? [])),
      correction_to_visible: describe(corrections.flatMap(({ correction_to_visible_ms }) => correction_to_visible_ms ?? [])),
    } }));
    if (profileSearch) reportSearchTiming(concurrent, writes, waveWindows);
    if (explainSearch) await explainQueries();
    if (sustainedCycles) {
      expect(failedSearches).toEqual([]);
      expect(noAnswer.filter(({ rows }) => rows.length > 0)).toHaveLength(0);
    }
    if (probeHnsw) await reportHnswAllocation();
  });
}
