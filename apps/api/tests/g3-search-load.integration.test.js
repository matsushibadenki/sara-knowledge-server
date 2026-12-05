import { expect, test } from 'bun:test';
import { cpus, totalmem } from 'node:os';
import { sql } from '../src/db/client.js';
import { chunkSearchText, ENCODER } from '../src/services/search-encoder.js';
import { withWorkspaceFixture } from './support/workspace-fixture.js';

const benchmark = process.env.RUN_G3_SEARCH_LOAD === '1' ? test : test.skip;
const clients = 20;
const callsPerClient = 5;
const terms = Array.from({ length: 100 }, (_, i) => `procedure${i.toString().padStart(3, '0')}`);
const title = (term) => `Field manual ${term}`;
const content = (term) => `Check the ${term} inspection schedule before resetting the equipment. ${'x'.repeat(350)}`;

function summary(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  return {
    p50_ms: sorted[Math.ceil(sorted.length * 0.50) - 1] ?? null,
    p95_ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null,
  };
}

benchmark('G3 search scale, job wait and correction visibility before indexing', async () => {
  const scale = Number(process.env.G3_LOAD_SCALE || '10000');
  expect([10000, 100000]).toContain(scale);
  const namespace = `g3-search-${crypto.randomUUID()}`;

  await withWorkspaceFixture(async ({ request, headers, roleHeaders, scope }) => {
    const reviewer = await roleHeaders('reviewer');
    const api = (path, method = 'GET', body, auth = headers) => request('/api/v1' + path, {
      method, headers: auth, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    async function checked(path, method, status, body, auth) {
      const reply = await api(path, method, body, auth);
      expect(reply.response.status, `${method} ${path}`).toBe(status);
      return reply.body.data;
    }
    scope.defer(() => sql.begin(async (tx) => {
      await tx`UPDATE dataset.records SET current_version_id=NULL WHERE external_system=${namespace}`;
      await tx`DELETE FROM dataset.record_versions v USING dataset.records r
        WHERE v.record_id=r.id AND r.external_system=${namespace}`;
      await tx`DELETE FROM dataset.records WHERE external_system=${namespace}`;
    }));

    const seedStarted = performance.now();
    await sql.begin(async (tx) => {
      await tx`CREATE TEMP TABLE g3_search_templates (number int, title text, body text, chunk text, embedding vector(256)) ON COMMIT DROP`;
      for (const [number, term] of terms.entries()) {
        const body = content(term);
        const [chunk] = chunkSearchText([title(term), body, JSON.stringify({ text: body })].join(' '));
        await tx`INSERT INTO g3_search_templates VALUES
          (${number}, ${title(term)}, ${body}, ${chunk.content}, ${JSON.stringify(chunk.embedding)}::vector)`;
      }
      await tx`INSERT INTO dataset.records (id, record_type, title, status, external_system, external_id)
        SELECT md5(${namespace} || n)::uuid, 'plain_text', t.title, 'approved', ${namespace}, n::text
        FROM generate_series(1, ${scale}::int) n JOIN g3_search_templates t ON t.number=n%100`;
      await tx`INSERT INTO dataset.record_versions (id, record_id, version_number, content, plain_text, is_current)
        SELECT md5(r.id::text)::uuid, r.id, 1, jsonb_build_object('text', t.body), t.body, true
        FROM dataset.records r JOIN g3_search_templates t ON t.number=r.external_id::int%100
        WHERE r.external_system=${namespace}`;
      await tx`UPDATE dataset.records SET current_version_id=md5(id::text)::uuid WHERE external_system=${namespace}`;
      await tx`INSERT INTO dataset.record_search_chunks (record_version_id, encoder, ordinal, content, embedding)
        SELECT r.current_version_id, ${ENCODER}, 0, t.chunk, t.embedding
        FROM dataset.records r JOIN g3_search_templates t ON t.number=r.external_id::int%100
        WHERE r.external_system=${namespace}`;
    });
    await sql`ANALYZE dataset.records, dataset.record_versions, dataset.record_search_chunks`;
    const seedMs = performance.now() - seedStarted;
    const search = (mode, q, limit = '10') => api(`/search${mode === 'lexical' ? '' : '/hybrid'}?` +
      new URLSearchParams({ q, kind: 'record', mode: 'confirmed', limit }));
    const load = {};
    for (const mode of ['lexical', 'hybrid', 'hybrid-typo', 'hybrid-vector']) {
      const statuses = {};
      const samples = [];
      let wrong = 0;
      let targetHits = 0;
      let typoHits = 0;
      const fallback = mode === 'hybrid-typo' || mode === 'hybrid-vector';
      const iterations = fallback ? 1 : callsPerClient;
      const batchStarted = performance.now();
      await Promise.all(Array.from({ length: clients }, async (_, client) => {
        for (let i = 0; i < iterations; i++) {
          const q = terms[client * callsPerClient + i];
          const started = performance.now();
          const typo = q.replace('procedure', 'procedur');
          // A second, absent term bypasses both literal and identifier recovery.
          const query = mode === 'hybrid-vector' ? `${typo} trigramcontrol` : mode === 'hybrid-typo' ? typo : q;
          const reply = await search(mode, query);
          const elapsed = performance.now() - started;
          statuses[reply.response.status] = (statuses[reply.response.status] ?? 0) + 1;
          if (reply.response.ok) {
            samples.push(elapsed);
            if (reply.body.data.some((row) => row.label === title(q))) targetHits++;
            if (fallback) {
              if (reply.body.data.some((row) => row.lexical_match || (mode === 'hybrid-vector' && row.typo_match))) wrong++;
              if (reply.body.data.some((row) => row.typo_match && row.label === title(q))) typoHits++;
            } else if (reply.body.data.length !== 10 || reply.body.data.some((row) => row.label !== title(q))) wrong++;
          }
        }
      }));
      expect(wrong).toBe(0);
      load[mode] = { requested: clients * iterations, statuses, wrong, target_hits: targetHits, ...(mode === 'hybrid-typo' ? { typo_hits: typoHits } : {}), wall_ms: performance.now() - batchStarted, ...summary(samples) };
      console.log(JSON.stringify({ search_load_phase: { mode, ...load[mode] } }));
    }

    const correctionCount = 12;
    const canaries = [];
    async function approve(record) {
      const review = await checked(`/records/${record.id}/submit-review`, 'POST', 201, {});
      await checked(`/records/${record.id}/reviews/${review.id}/decision`, 'POST', 200, { decision: 'approved' }, reviewer);
    }
    async function indexRecord(record) {
      await checked(`/search/records/${record.id}/versions/${record.current_version.id}/index`, 'PUT', 200, {});
    }
    async function checkVersions({ term, record }, expected, checkVector = false) {
      for (const mode of ['lexical', 'hybrid']) {
        const reply = await search(mode, term, mode === 'hybrid' ? '1' : '10');
        expect(reply.response.status, mode).toBe(200);
        const matches = reply.body.data.filter((row) => row.id === record.id);
        expect(matches.map((row) => row.version_id)).toEqual(expected);
        if (checkVector && mode === 'hybrid') expect(matches[0]?.similarity).toBeGreaterThan(0);
      }
    }
    for (let i = 0; i < correctionCount; i++) {
      const term = `correction-${namespace}-${i.toString().padStart(2, '0')}`;
      const source = await checked('/sources', 'POST', 201, { source_type: 'manual', title: term });
      const body = { title: term, plain_text: term, content: { text: term }, source_id: source.id };
      const record = await checked('/records', 'POST', 201, { ...body, record_type: 'plain_text' });
      const witness = await checked('/records', 'POST', 201, {
        record_type: 'plain_text', title: `Control ${term}`, content: { text: term },
      });
      await approve(witness);
      await approve(record);
      await indexRecord(record);
      const relation = await checked('/memory/relations', 'POST', 201, {
        relation_uid: term, relation_type: 'references', proposal_source: 'human',
        source_type: 'record', source_id: record.id, target_type: 'record', target_id: witness.id,
        verification_state: 'candidate',
      });
      const linked = await checked(`/memory/relations/${relation.id}/evidence`, 'POST', 201, {
        expected_revision: relation.revision, evidence_uid: term, evidence_type: 'document',
        reference_type: 'source', reference_id: source.id, supports: true,
      });
      await checked(`/memory/verification/relation/${relation.id}`, 'POST', 200, {
        expected_revision: linked.relation.revision, expected_state: 'candidate', state: 'verified',
      }, reviewer);
      const canary = { source, record, relation, term, body, oldId: record.current_version.id };
      await checkVersions(canary, [canary.oldId], true);
      canaries.push(canary);
    }

    // Settle all requests before fixture cleanup, including on assertion failure.
    async function acrossCanaries(operation) {
      const results = await Promise.allSettled(canaries.map(operation));
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) throw failure.reason;
    }
    const sourceIds = canaries.map(({ source }) => source.id);
    const jobRows = () => sql`
      SELECT source_id, checked_at, affected_count, review_required, extract(epoch FROM (checked_at - queued_at))*1000 AS start_ms
      FROM memory.evidence_revalidation_jobs
      WHERE source_id = ANY(${sourceIds}::uuid[]) AND source_revision=2`;

    const overlap = process.env.G3_OVERLAP_SEARCH === '1';
    const concurrentReads = [];
    let writing = overlap;
    const readers = overlap ? Array.from({ length: clients }, async (_, client) => {
      for (let iteration = 0; writing; iteration++) {
        const canary = canaries[(client + iteration) % correctionCount];
        const term = terms[(client * callsPerClient + iteration) % terms.length];
        // Two canary reads, two normal reads and a typo read per cycle.
        const lane = (client + iteration) % 5;
        const probe = lane < 2;
        const mode = lane % 2 === 0 ? 'lexical' : 'hybrid';
        const query = probe ? canary.term : lane === 4 ? term.replace('procedure', 'procedur') : term;
        const staleForbidden = probe && canary.correctionCommitted === true;
        const started = performance.now();
        const reply = await search(lane === 4 ? 'hybrid' : mode, query, probe ? '1' : '10');
        concurrentReads.push({
          lane: ['lexical-canary', 'hybrid-canary', 'lexical', 'hybrid', 'hybrid-typo'][lane],
          status: reply.response.status,
          elapsedMs: performance.now() - started,
          guarded: staleForbidden,
          stale: staleForbidden && reply.response.ok && reply.body.data.some((row) => row.version_id === canary.oldId),
        });
      }
    }) : [];
    const readersSettled = Promise.allSettled(readers);
    let corrections;
    let percentiles;
    let peakPending = 0;
    try {
      // Sample backlog independently of API progress. Only count this burst.
      let stopSampling = false;
      const sampleBacklog = async () => {
        const jobs = await jobRows();
        peakPending = Math.max(peakPending, jobs.filter((job) => !job.checked_at).length);
        return jobs;
      };
      const sampling = (async () => {
        while (!stopSampling) {
          await sampleBacklog();
          await Bun.sleep(50);
        }
      })();
      // Observe sampler errors immediately and rethrow them when the burst ends.
      sampling.catch(() => {});
      let jobs;
      try {
        await acrossCanaries(async (canary) => {
          canary.corrected = performance.now();
          await checked(`/sources/${canary.source.id}`, 'PATCH', 200, {
            expected_revision: 1, title: `Corrected ${canary.term}`,
          });
          canary.correctionCommitted = true;
          await checkVersions(canary, []);
          canary.excludedMs = performance.now() - canary.corrected;
          const [oldChunk] = await sql`SELECT count(*)::int AS count
            FROM dataset.record_search_chunks WHERE record_version_id=${canary.oldId}`;
          expect(oldChunk.count).toBeGreaterThan(0);
          canary.oldChunks = oldChunk.count;
        });
        const jobDeadline = performance.now() + 20_000;
        do {
          jobs = await sampleBacklog();
          if (jobs.length === correctionCount && jobs.every(({ checked_at }) => checked_at)) break;
          await Bun.sleep(50);
        } while (performance.now() < jobDeadline);
        expect(jobs.filter(({ checked_at }) => checked_at)).toHaveLength(correctionCount);
        expect(jobs.every((job) => job.affected_count === 1 && job.review_required)).toBe(true);
        const relationIds = canaries.map(({ relation }) => relation.id);
        const demoted = await sql`
          SELECT id FROM memory.relations
          WHERE id = ANY(${relationIds}::uuid[]) AND verification_state='candidate'`;
        expect(demoted).toHaveLength(correctionCount);
      } finally {
        stopSampling = true;
        await sampling;
      }

      // Refresh in parallel after the exclusion checks and Worker observation.
      await acrossCanaries(async (canary) => {
        const refreshStarted = performance.now();
        canary.record = await checked(`/records/${canary.record.id}`, 'PATCH', 200, {
          ...canary.body, expected_version: canary.record.current_version.version_number,
        });
        await approve(canary.record);
        const version = canary.record.current_version.id;
        const [beforeIndex] = await sql`SELECT count(*)::int AS count
          FROM dataset.record_search_chunks WHERE record_version_id=${version}`;
        expect(beforeIndex.count).toBe(0);
        const unindexed = await search('lexical', canary.term);
        expect(unindexed.response.status).toBe(200);
        expect(unindexed.body.data.filter((row) => row.id === canary.record.id).map((row) => row.version_id)).toEqual([version]);
        const indexStarted = performance.now();
        await indexRecord(canary.record);
        await checkVersions(canary, [version], true);
        const verified = performance.now();
        canary.indexMs = verified - indexStarted;
        canary.refreshMs = verified - refreshStarted;
        canary.visibleMs = verified - canary.corrected;
      });
      const waits = new Map(jobs.map(({ source_id, start_ms }) => [source_id, Number(start_ms)]));
      corrections = canaries.map((canary) => ({
        old_excluded_ms: canary.excludedMs,
        index_and_check_ms: canary.indexMs,
        refresh_and_check_ms: canary.refreshMs,
        new_vector_visible_ms: canary.visibleMs,
        old_chunk_count_during_exclusion: canary.oldChunks,
        revalidation_statement_start_ms: waits.get(canary.source.id),
      }));
      percentiles = Object.fromEntries([
        'old_excluded_ms', 'index_and_check_ms', 'refresh_and_check_ms',
        'new_vector_visible_ms', 'revalidation_statement_start_ms',
      ].map((metric) => [metric, summary(corrections.map((sample) => sample[metric]))]));

    } finally {
      writing = false;
      const failedReader = (await readersSettled).find((result) => result.status === 'rejected');
      if (failedReader) throw failedReader.reason;
    }
    const concurrentSearch = {};
    if (overlap) {
      expect(concurrentReads.filter(({ guarded, status }) => guarded && status === 200).length).toBeGreaterThan(0);
      expect(concurrentReads.filter(({ stale }) => stale)).toHaveLength(0);
      for (const lane of new Set(concurrentReads.map((read) => read.lane))) {
        const reads = concurrentReads.filter((read) => read.lane === lane);
        const successes = reads.filter(({ status }) => status === 200);
        const statuses = {};
        for (const { status } of reads) statuses[status] = (statuses[status] ?? 0) + 1;
        concurrentSearch[lane] = {
          requested: reads.length, statuses, guarded_successes: successes.filter(({ guarded }) => guarded).length,
          ...summary(successes.map(({ elapsedMs }) => elapsedMs)),
        };
      }
    }

    const [environment] = await sql`SELECT version() AS postgres, current_setting('shared_buffers') AS shared_buffers,
      current_setting('max_connections') AS max_connections, pg_database_size(current_database())::float8 AS database_bytes`;
    console.log(JSON.stringify({ g3_search: {
      scale, clients, calls_per_path: clients * callsPerClient, seed_ms: seedMs,
      load, ...(overlap ? { concurrent_search: concurrentSearch } : {}), correction: {
        samples: corrections, percentiles, peak_sampled_pending_jobs: peakPending,
        backlog_sampling_ms: 50, relations_demoted: correctionCount, forbidden_versions: 0,
      },
      fixture: { terms: terms.length, text_bytes: content(terms[0]).length, hot_query_fraction: 0,
        encoder: ENCODER, source_corrections: correctionCount },
      environment: { ...environment, logical_cpus: cpus().length, ram_bytes: totalmem(),
        topology: 'in-process API to isolated Docker PostgreSQL over bridge' },
    } }));
  });
}, 600_000);
