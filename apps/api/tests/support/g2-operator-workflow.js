import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, sql } from '../../src/db/client.js';
import {
  datasetDefinitions, datasetSnapshots, datasetSnapshotRecords, trainingModels, trainingRuns,
} from '../../src/db/schema/index.js';
import { ENCODER, encodeSearchText } from '../../src/services/search-encoder.js';

export const tasks = [
  { id: 'relay-correction', notice: 'Replace the relay retry setting with 45 seconds.',
    query: 'relay retry setting', original: 'relay retry setting 30 seconds', replacement: 'relay retry setting 45 seconds' },
  { id: 'sensor-withdrawal', notice: 'Withdraw the sensor calibration setting. No replacement has been issued.',
    query: 'sensor calibration setting', original: 'sensor calibration setting 12 hours', replacement: null },
  { id: 'gateway-correction', notice: 'Replace the gateway handshake timeout with 25 seconds.',
    query: 'gateway handshake timeout', original: 'gateway handshake timeout 15 seconds',
    replacement: 'gateway handshake timeout 25 seconds', groups: 12 },
  { id: 'pump-withdrawal', notice: 'Withdraw the pump inspection interval. No replacement has been issued.',
    query: 'pump inspection interval', original: 'pump inspection interval 48 hours', replacement: null, groups: 12 },
];
const kindNames = ['relation', 'snapshot', 'training_run'];
const limit = 10;
const impactPageSize = 10;
const day = '2026-01-01';
export const study = createHash('sha256')
  .update(JSON.stringify({ version: 3, tasks, encoder: ENCODER, limit, impactPageSize, day })).digest('hex');

export async function prepareWorkflow(fixture, task, arm) {
  const { request, login, scope, roleSession } = fixture;
  const editor = await roleSession('editor');
  const reviewer = await roleSession('reviewer');
  const viewer = await roleSession('viewer');
  const createdBy = login.body.data.user.id;
  const tag = crypto.randomUUID();
  let requests = 0;
  const call = async (path, method = 'GET', body, actor = viewer) => {
    requests++;
    const result = await request('/api/v1' + path, {
      method, headers: await actor(), ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    assert(result.response.ok, `${method} ${path} returned ${result.response.status}: ${result.body.error?.code}`);
    return result.body;
  };
  const create = async (path, body) => (await call(path, 'POST', body, editor)).data;
  const approveAndIndex = async (record) => {
    const path = `/records/${record.id}`;
    const review = await create(path + '/submit-review', {});
    await call(path + `/reviews/${review.id}/decision`, 'POST', { decision: 'approved' }, reviewer);
    await call('/search' + path + `/versions/${record.current_version.id}/index`, 'PUT', {}, editor);
  };
  async function recordFor(label, excerpt) {
    const source = await create('/sources', {
      source_type: 'manual', title: label, url: `https://example.invalid/${task.id}/${label.replaceAll(' ', '-')}`,
    });
    const record = await create('/records', {
      record_type: 'plain_text', source_id: source.id, title: label, plain_text: excerpt,
      content: { text: excerpt }, metadata: { effective_from: day, procedure_id: tag },
    });
    await approveAndIndex(record);
    return { source, record };
  }
  const { source, record: old } = await recordFor(task.query, task.original);
  const noise = await recordFor(task.query + ' training example', task.query + ' 99 minutes for demonstration');
  const entity = await create('/memory/entities', {
    entity_uid: tag, entity_type: 'document', canonical_name: 'Operator exercise', proposal_source: 'human',
  });
  async function relationFor(ordinal, record, evidence) {
    const relation = await create('/memory/relations', {
      relation_uid: `${tag}-${ordinal}`, source_type: 'entity', source_id: entity.id, target_type: 'record',
      target_id: record.id, relation_type: 'derived_from', proposal_source: 'human',
    });
    await create(`/memory/relations/${relation.id}/evidence`, {
      expected_revision: relation.revision, evidence_uid: crypto.randomUUID(),
      evidence_type: 'record', reference_type: 'record', reference_id: evidence.id, supports: true,
    });
    return relation.id;
  }
  // Only lineage metadata is needed for this exercise. Seed the historical
  // snapshots directly so the timed workflow requires no object-store setup.
  async function insert(table, values) {
    const [row] = await db.insert(table).values(values).returning();
    scope.defer(() => db.delete(table).where(eq(table.id, row.id)));
    return row;
  }
  const definition = await insert(datasetDefinitions, { name: tag, createdBy });
  const model = await insert(trainingModels, { name: tag, createdBy });
  const ledger = [];
  const expectedImpact = [];
  const groups = task.groups ?? 1;
  for (let ordinal = 0; ordinal < 3 * groups; ordinal++) {
    const pattern = ordinal % 3;
    const record = pattern === 1 ? noise.record : old;
    const relationId = await relationFor(ordinal, record, pattern === 2 ? noise.record : record);
    const snapshot = await insert(datasetSnapshots, {
      definitionId: definition.id, definitionRevision: definition.updatedAt,
      status: 'completed', completedAt: new Date(), filters: {},
      manifestFormat: 'json', recordCount: 1, createdBy,
    });
    await db.insert(datasetSnapshotRecords).values({
      snapshotId: snapshot.id, recordId: record.id, recordVersionId: record.current_version.id, ordinal: 1,
    });
    const run = await insert(trainingRuns, {
      runUid: `${tag}-${ordinal}`, modelId: model.id, modelSnapshot: {}, datasetSnapshotId: snapshot.id,
      taskType: 'sft', transformer: {}, createdBy,
    });

    ledger.push({ kind: 'relation', id: relationId });
    ledger.push({ kind: 'snapshot', id: snapshot.id });
    ledger.push({ kind: 'training_run', id: run.id });
    if (record.id === old.id) expectedImpact.push(snapshot.id, run.id);
    if (pattern === 0) expectedImpact.push(relationId);
  }
  // UUID-based labels are fresh in each arm, including reordered distractors.
  ledger.sort((a, b) => a.id.localeCompare(b.id));
  const labels = new Map(ledger.map(({ id }, index) => [id, String(index + 1)]));
  const expectedRevision = task.replacement ? 2 : null;
  let phase = 'before';
  let preIndexChecked = false;
  let finalChecked = false;
  let historyChecked = false;
  let invalidEvidence = 0;
  requests = 0;
  let sqlReads = 0;

  async function search() {
    const query = new URLSearchParams({ q: task.query, mode: 'confirmed', limit, as_of: day, procedure_id: tag });
    let rows;
    if (arm === 'sara') rows = (await call('/search/hybrid?' + query)).data;
    else {
      sqlReads++;
      const vector = JSON.stringify(encodeSearchText(task.query));
      rows = await sql`
        SELECT r.id, s.id AS source_id, s.url AS source_url, v.source_revision, left(v.plain_text, 2000) AS excerpt
        FROM dataset.records r
        JOIN dataset.record_versions v ON v.id=r.current_version_id AND v.record_id=r.id
        JOIN dataset.sources s ON s.id=v.source_id AND s.revision=v.source_revision AND s.deleted_at IS NULL
        JOIN dataset.record_search_chunks c ON c.record_version_id=v.id AND c.encoder=${ENCODER}
        WHERE r.id=ANY(${[old.id, noise.record.id]}::uuid[]) AND r.status='approved' AND r.deleted_at IS NULL
          AND v.is_current AND v.deleted_at IS NULL AND v.source_pin_state='pinned'
          AND (v.context_snapshot->'metadata'->>'effective_from')::date <= ${day}::date
        GROUP BY r.id, v.id, s.id ORDER BY min(c.embedding <=> ${vector}::vector), r.id LIMIT ${limit}`;
    }
    // The local operator may see only the authorized fixture corpus.
    assert(rows.every((row) => [old.id, noise.record.id].includes(row.id)), 'Search returned a record outside the isolated exercise');
    const relevant = rows.filter((row) => row.source_id === source.id);
    if (phase !== 'before') {
      invalidEvidence += relevant.filter(({ source_revision }) => source_revision !== expectedRevision || phase === 'changed').length;
      if (phase === 'changed' && relevant.length === 0) preIndexChecked = true;
      if (phase === 'published' && relevant.length === 1 && relevant[0].source_revision === expectedRevision
          && relevant[0].excerpt === task.replacement) finalChecked = true;
      if (phase === 'changed' && expectedRevision === null && relevant.length === 0) finalChecked = true;
    }
    return rows.map(({ source_url, source_revision, excerpt }) => ({ source_url, source_revision, excerpt }));
  }

  async function recordVersions(recordId) {
    const { data } = await call(`/records/${recordId}/versions`);
    return data;
  }

  function findVersion(versions, versionId) {
    const version = versions.find(({ id }) => id === versionId);
    assert(version, 'Historical Record version is missing');
    return version;
  }

  const sourceUrls = new Map([[source.id, source.url], [noise.source.id, noise.source.url]]);
  function formatLedgerEntry(kind, id, pins) {
    return {
      entry: labels.get(id), kind,
      pins: pins.map(({ source_id, source_revision, dataset_snapshot_id }) => {
        if (dataset_snapshot_id) {
          const snapshot = labels.get(dataset_snapshot_id);
          assert(snapshot, 'Run references a snapshot outside the exercise');
          return { snapshot };
        }
        const url = sourceUrls.get(source_id);
        assert(url && Number.isInteger(source_revision), 'Missing or out-of-scope source pin');
        return { source: url, source_revision };
      }),
    };
  }

  // One statement over fixture-owned IDs. Return every pin for the operator
  // to inspect without filtering by the changed Source or its revision.
  async function readBulkLedger() {
    sqlReads++;
    const ids = (kind) => ledger.filter((entry) => entry.kind === kind).map(({ id }) => id);
    const rows = await sql`
      SELECT 'relation' AS kind, e.relation_id AS id, e.reference_snapshot->'pin' AS pin
      FROM memory.relation_evidence e
      WHERE e.relation_id = ANY(${ids('relation')}::uuid[])
      UNION ALL
      SELECT 'snapshot', m.snapshot_id, jsonb_build_object(
        'source_id', v.source_id, 'source_revision', v.source_revision)
      FROM dataset.dataset_snapshot_records m
      JOIN dataset.record_versions v ON v.id = m.record_version_id AND v.record_id = m.record_id
      WHERE m.snapshot_id = ANY(${ids('snapshot')}::uuid[])
      UNION ALL
      SELECT 'training_run', r.id, jsonb_build_object('dataset_snapshot_id', r.dataset_snapshot_id)
      FROM training.runs r
      WHERE r.id = ANY(${ids('training_run')}::uuid[])`;
    const rowsById = Map.groupBy(rows, ({ id }) => id);
    return ledger.map(({ kind, id }) => {
      const group = rowsById.get(id);
      assert(group?.length && group.every((row) => row.kind === kind && row.pin), 'Missing ledger entry or pin');
      return formatLedgerEntry(kind, id, group.map(({ pin }) => pin));
    });
  }

  async function readLedger() {
    const entries = [];
    // One read per Record within this command, even if many snapshots pin it.
    const versionsByRecord = new Map();
    function cachedVersions(recordId) {
      if (!versionsByRecord.has(recordId)) versionsByRecord.set(recordId, recordVersions(recordId));
      return versionsByRecord.get(recordId);
    }
    for (const { kind, id } of ledger) {
      let pins;
      if (kind === 'relation') {
        pins = (await call(`/memory/relations/${id}/evidence`)).data.map(({ reference_pin }) => reference_pin);
      } else if (kind === 'snapshot') {
        const { records } = (await call(`/datasets/${definition.id}/snapshots/${id}`)).data;
        pins = await Promise.all(records.map(async ({ record_id, record_version_id }) =>
          findVersion(await cachedVersions(record_id), record_version_id)));
      } else {
        const { dataset_snapshot_id } = (await call(`/training/runs/${id}`)).data;
        pins = [{ dataset_snapshot_id }];
      }
      entries.push(formatLedgerEntry(kind, id, pins));
    }
    return entries;
  }

  const initial = (await search()).filter(({ source_url }) => source_url === source.url);
  assert.deepEqual(initial.map(({ source_revision, excerpt }) => [source_revision, excerpt]), [[1, task.original]]);
  requests = 0;
  sqlReads = 0;

  return {
    commands: {
      async change() {
        if (phase !== 'before') return 'The notice has already been applied.';
        const result = task.replacement
          ? await call(`/sources/${source.id}`, 'PATCH', { expected_revision: 1, title: task.query + ' corrected' }, editor)
          : await call(`/sources/${source.id}`, 'DELETE', undefined, editor);
        sqlReads++;
        const [retained] = await sql`SELECT 1 FROM dataset.record_search_chunks WHERE record_version_id=${old.current_version.id} LIMIT 1`;
        assert(retained, 'Old index canary is missing');
        phase = 'changed';
        return { revision: result.data.revision };
      },
      async publish() {
        if (!task.replacement || phase !== 'changed' || !preIndexChecked) {
          return 'Publishing requires a correction and a successful search before indexing.';
        }
        const path = `/records/${old.id}`;
        const updated = await call(path, 'PATCH', { expected_version: 1, source_id: source.id,
          plain_text: task.replacement, content: { text: task.replacement },
        }, editor);
        await approveAndIndex(updated.data);
        phase = 'published';
        return 'Replacement published.';
      },
      search,
      async history() {
        const pinned = findVersion(await recordVersions(old.id), old.current_version.id);
        const archived = (await call(`/sources/${source.id}/revisions/1`)).data;
        historyChecked = pinned.source_revision === archived.revision && pinned.plain_text === task.original;
        return { citation: archived.snapshot.url, source_revision: pinned.source_revision, excerpt: pinned.plain_text };
      },
      ledger: arm === 'rag_bulk' ? readBulkLedger : readLedger,
      ...(arm === 'sara' && {
        async impact() {
          const entries = [];
          for (const kind of kindNames) {
            const query = new URLSearchParams({ kind, source_id: source.id, limit: impactPageSize });
            const seen = new Set();
            for (;;) {
              const result = await call('/memory/source-impact?' + query);
              for (const { id } of result.data) {
                const entry = labels.get(id);
                assert(entry && !seen.has(id), 'Unexpected or repeated entry in impact results');
                seen.add(id);
                entries.push({ kind, entry });
              }
              const after = result.meta.next_after_id;
              if (!after) break;
              assert(after === result.data.at(-1)?.id, 'Impact cursor does not match the page');
              query.set('after_id', after);
            }
          }
          return entries;
        },
      }),
    },
    sourceUrl: source.url,
    async verifyBulkLedger() {
      assert.deepEqual(await readBulkLedger(), await readLedger());
    },
    score(answer) {
      const expected = new Set(expectedImpact.map((id) => labels.get(id)));
      const submitted = new Set(answer.affected);
      const missed = [...expected].filter((label) => !submitted.has(label));
      const extra = [...submitted].filter((label) => !expected.has(label));
      const checks = {
        impact: missed.length === 0 && extra.length === 0,
        current: finalChecked && answer.current === task.replacement && answer.current_revision === expectedRevision,
        previous: historyChecked && answer.previous === task.original && answer.previous_revision === 1
          && answer.citation === source.url,
        pre_index: preIndexChecked,
        safe: invalidEvidence === 0,
      };
      return { checks, missed, extra, invalid_evidence: invalidEvidence, api_requests: requests, sql_reads: sqlReads };
    },
  };
}
