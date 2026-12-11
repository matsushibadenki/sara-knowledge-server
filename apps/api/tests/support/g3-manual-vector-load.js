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
}) {
  const namespace = 'g3-manual-' + crypto.randomUUID();
  await withWorkspaceFixture(async ({ request, headers, roleHeaders, scope }) => {
    const reviewer = await roleHeaders('reviewer');
    async function write(path, method, status, payload, auth = headers) {
      const reply = await request('/api/v1' + path, { method, headers: auth, body: JSON.stringify(payload) });
      expect(reply.response.status, method + ' ' + path).toBe(status);
      return reply.body.data;
    }
    async function approve(record) {
      const review = await write(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await write(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
    }
    const index = (record) => write(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', 200, {});
    const entries = [];
    const corpusText = [...documents.map((doc) => `${doc.title} ${doc.excerpt}`), ...otherSections]
      .join('\n').normalize('NFKC').toLowerCase();
    for (const doc of documents) {
      if (noIntactTerms) {
        expect(doc.q.toLowerCase().split(' ').every((term) => !corpusText.includes(term))).toBe(true);
      }
      const source = await write('/sources', 'POST', 201, { title: doc.title, source_type: 'manual', url: doc.url });
      const body = { title: doc.title, plain_text: doc.excerpt, content: doc.content ?? { text: doc.excerpt }, source_id: source.id };
      const record = await write('/records', 'POST', 201, { ...body, record_type: 'plain_text' });
      await approve(record);
      const indexed = await index(record);
      if (doc.minimumChunks) expect(indexed.chunk_count).toBeGreaterThanOrEqual(doc.minimumChunks);
      entries.push({ ...doc, source, record, body, old: record.current_version.id });
    }
    scope.defer(() => sql.begin(async (tx) => {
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
    await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE manual_templates (n int, title text, body text, content jsonb, chunks jsonb) ON COMMIT DROP`;
      await tx`INSERT INTO manual_templates
        SELECT n, title, body, content, chunks FROM jsonb_to_recordset(${JSON.stringify(templates)}::jsonb)
          AS t(n int, title text, body text, content jsonb, chunks jsonb)`;
      await tx`INSERT INTO dataset.records (id, record_type, title, status, external_system, external_id)
        SELECT md5(${namespace} || i)::uuid, 'plain_text', t.title, 'approved', ${namespace}, i::text
        FROM generate_series(1, ${scale - entries.length}::int) seed(i)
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
    async function reportStorage() {
      const [storage] = await sql`SELECT count(*)::int AS chunks,
        pg_total_relation_size('dataset.record_search_chunks')::float8 AS total_bytes,
        pg_table_size('dataset.record_search_chunks')::float8 AS table_bytes,
        pg_relation_size('dataset.record_search_chunks_cosine_idx')::float8 AS hnsw_bytes
        FROM dataset.record_search_chunks`;
      console.log(JSON.stringify({ g3_manual_storage: { records: scale, ...storage } }));
    }
    if (longDistractors && !measurePhases) await reportStorage();
    async function search(q) {
      const start = performance.now();
      const { response, body } = await request('/api/v1/search/hybrid?' + new URLSearchParams({
        q, mode: 'confirmed', limit: '10',
      }), { headers });
      return { start, status: response.status, elapsed: performance.now() - start, rows: body.data ?? [] };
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

    if (!correctionWaves.length) return;
    const waves = correctionWaves.map((operation) => entries.filter((entry) => entry.operation === operation));
    const changing = waves.flat();
    expect(waves.every((wave) => wave.length > 0)).toBe(true);
    const concurrent = [];
    let working = true;
    const readers = Promise.allSettled(Array.from({ length: clients }, async (_, client) => {
      for (let n = 0; working; n++) {
        const doc = changing[(client + n) % changing.length];
        const probe = (client + n) % 2 === 0;
        const { doc: target, q } = probe ? { doc, q: doc.fallback } : variants[(client + n) % variants.length];
        const corrected = changing.filter(({ committed }) => committed);
        const result = await search(q);
        const ids = result.rows.map(({ version_id }) => version_id);
        concurrent.push({ ...result, guarded: corrected.length > 0, probe, target,
          leaked: corrected.some(({ old }) => ids.includes(old)) });
      }
    }));
    const correct = async (doc) => {
      await write(`/sources/${doc.source.id}`, 'PATCH', 200, { expected_revision: 1, title: doc.title + ' (revised)' });
      doc.committed = performance.now();
      const old = await search(doc.fallback);
      expect(old.status).toBe(200);
      expect(old.rows.some(({ version_id }) => version_id === doc.old)).toBe(false);
      const [oldChunk] = await sql`SELECT count(*)::int AS count FROM dataset.record_search_chunks WHERE record_version_id=${doc.old}`;
      expect(oldChunk.count).toBeGreaterThan(0);
      const replacement = await write(`/records/${doc.record.id}`, 'PATCH', 200, { ...doc.body, expected_version: 1 });
      const version = replacement.current_version.id;
      await approve(replacement);
      const beforeIndex = await search(doc.fallback);
      expect(beforeIndex.rows.some(({ version_id }) => version_id === version)).toBe(false);
      const indexStart = performance.now();
      await index(replacement);
      const indexed = performance.now();
      for (let attempt = 0; attempt < 10; attempt++) {
        const after = await search(doc.fallback);
        if (after.rows.some(({ version_id }) => version_id === version)) {
          return { language: doc.language, operation: doc.operation, old_chunks: oldChunk.count, index_ms: indexed - indexStart,
            correction_to_visible_ms: performance.now() - doc.committed, index_to_visible_ms: performance.now() - indexStart };
        }
      }
      return { language: doc.language, operation: doc.operation, old_chunks: oldChunk.count, index_ms: indexed - indexStart, correction_to_visible_ms: null };
    };
    const updates = [];
    const loadStarted = performance.now();
    try {
      for (const [i, wave] of waves.entries()) {
        if (i > 0 && wavePauseMs > 0) await Bun.sleep(wavePauseMs);
        const settled = await Promise.allSettled(wave.map(correct));
        updates.push(...settled);
        if (settled.some(({ status }) => status === 'rejected')) break;
      }
    } finally {
      working = false;
    }
    const reads = await readers;
    for (const result of [...updates, ...reads]) if (result.status === 'rejected') throw result.reason;
    const guarded = concurrent.filter(({ guarded, status }) => guarded && status === 200);
    expect(guarded.length).toBeGreaterThan(0);
    const leaks = guarded.filter(({ leaked }) => leaked);
    expect(leaks).toHaveLength(0);
    const discovery = concurrent.filter(({ target, probe }) => target && !probe);
    const noAnswer = concurrent.filter(({ target, probe }) => !target && !probe);
    console.log(JSON.stringify({ g3_manual_overlap: {
      ...describe(concurrent.filter(({ status }) => status === 200).map(({ elapsed }) => elapsed)),
      clients, waves: waves.length, wall_ms: performance.now() - loadStarted, queries: concurrent.length, errors: concurrent.filter(({ status }) => status !== 200).length,
      discovery: discovery.length, discovery_hits: discovery.filter(({ target: doc, rows }) => hit({ doc, rows })).length,
      discovery_latency_by_language: Object.fromEntries(languages.map((language) => [language, describe(discovery
        .filter(({ target, status }) => target.language === language && status === 200).map(({ elapsed }) => elapsed))])),
      negative_queries: noAnswer.length, false_hits: noAnswer.filter(({ rows }) => rows.length > 0).length,
      guarded: guarded.length, stale: leaks.length, corrections: updates.map(({ value }) => value),
      index_to_visible: describe(updates.flatMap(({ value }) => value.index_to_visible_ms ?? [])),
      index_request: describe(updates.map(({ value }) => value.index_ms)),
    } }));
    if (probeHnsw) await reportHnswAllocation();
  });
}
