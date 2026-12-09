import { isDeepStrictEqual, parseArgs } from 'node:util';
import { answerGuard, editionAnswerGuard, runAnswerFlow } from '../apps/api/src/services/answer-flow.js';
import { proseAssertionKeys } from '../apps/api/src/services/edition-prose.js';
import { createApiClient } from './lib/api-client.js';

const usage = [
  'Usage: bun scripts/retrieve-context.js NODE_TYPE NODE_ID [--prepare-answer]',
  '       bun scripts/retrieve-context.js (--procedure ID | --edition-series ID) --as-of YYYY-MM-DD',
  '           [--assertion-key KEY] [--limit COUNT] [--prepare-answer]',
].join('\n');

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const day = new Date(value + 'T00:00:00Z');
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

function parseLookup(args) {
  const { values, positionals, tokens } = parseArgs({
    args, allowPositionals: true, tokens: true,
    options: {
      'prepare-answer': { type: 'boolean' },
      procedure: { type: 'string' },
      'edition-series': { type: 'string' },
      'as-of': { type: 'string' },
      'assertion-key': { type: 'string' },
      limit: { type: 'string' },
    },
  });
  const prepare = Boolean(values['prepare-answer']);
  const optionNames = tokens.filter((token) => token.kind === 'option').map((token) => token.name);
  if (new Set(optionNames).size !== optionNames.length) throw new Error(usage);
  const editionOptions = optionNames.some((name) => name !== 'prepare-answer');
  if (!editionOptions && positionals.length === 2 && positionals.every(Boolean)) {
    const [type, id] = positionals;
    return { prepare, startNodes: [{ type, id }] };
  }
  const { procedure, 'edition-series': series, 'as-of': day, 'assertion-key': key, limit = '20' } = values;
  if (positionals.length || (procedure === undefined) === (series === undefined) || !isDate(day)
      || (procedure !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,199}$/u.test(procedure))
      || (series !== undefined && (!series.trim() || series.length > 200))
      || (key !== undefined && !proseAssertionKeys.includes(key))
      || !/^\d{1,3}$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) throw new Error(usage);
  return { prepare, edition: {
    field: procedure === undefined ? 'edition_series' : 'procedure_id',
    id: procedure ?? series, day, key, limit: Number(limit),
  } };
}

function prepareEdition({ data, meta, error }, { field, id, day, key, limit }) {
  const validRow = (row) => {
    if (!row || row[field] !== id
        || ![row.id, row.version_id, row.source_id].every((value) => typeof value === 'string' && value.trim())
        || ![row.revision, row.source_revision].every((value) => Number.isSafeInteger(value) && value > 0)
        || !(row.source_url === null || typeof row.source_url === 'string')
        || !(row.excerpt === null || typeof row.excerpt === 'string')
        || !isDate(row.effective_from) || row.effective_from > day
        || !(row.effective_until === null || (isDate(row.effective_until) && day < row.effective_until))) return false;
    const { edition_assertion: assertion, edition_assertion_origin: origin } = row;
    if (assertion === null) return key === undefined || origin === null;
    return typeof assertion?.key === 'string' && Boolean(assertion.key.trim())
      && typeof assertion.value === 'string' && Boolean(assertion.value.trim())
      && (key === undefined || (assertion.key === key && ['reviewed', 'prose'].includes(origin)));
  };
  const otherField = field === 'procedure_id' ? 'edition_series' : 'procedure_id';
  const guard = meta?.answer_guard;
  if (error !== null || meta?.[field] !== id || meta[otherField] !== undefined || meta.as_of !== day
      || meta.limit !== limit || meta.assertion_key !== key || typeof meta.truncated !== 'boolean'
      || !Array.isArray(data) || data.length > limit || (meta.truncated && data.length !== limit)
      || !data.every(validRow) || new Set(data.map((row) => row.id)).size !== data.length
      || !isDeepStrictEqual(guard, editionAnswerGuard(data.map((row) => ({ ...row, supports: true })),
        meta.truncated, { requireAssertion: key !== undefined }))) {
    throw new Error('Edition response is missing matching evidence or a consistent answer guard.');
  }
  return { evidence: data, guard };
}

function prepareGraph(payload) {
  const { evidence, answer_guard: guard } = payload.data ?? {};
  if (!Array.isArray(evidence) || evidence.some((item) => !item || typeof item.id !== 'string'
        || typeof item.relation_id !== 'string' || typeof item.supports !== 'boolean')
      || typeof payload.meta?.truncated !== 'boolean'
      || !isDeepStrictEqual(guard, answerGuard(evidence, payload.meta.truncated))) {
    throw new Error('Retrieval response is missing a consistent answer guard.');
  }
  return { evidence, guard };
}

try {
  const { prepare, edition, startNodes } = parseLookup(process.argv.slice(2));
  const request = createApiClient({ signal: AbortSignal.timeout(10_000) });
  let reply;
  if (edition) {
    const query = new URLSearchParams({
      [edition.field]: edition.id, as_of: edition.day, limit: String(edition.limit),
    });
    if (edition.key) query.set('assertion_key', edition.key);
    reply = await request('/api/v1/search/editions?' + query);
  } else {
    reply = await request('/api/v1/memory/retrieve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_nodes: startNodes }),
    });
  }
  const payload = await reply.json();
  if (prepare) {
    const { evidence, guard } = edition ? prepareEdition(payload, edition) : prepareGraph(payload);
    const flow = await runAnswerFlow({ guard, evidence, generate: (eligible) => ({ evidence: eligible }) });
    console.log(JSON.stringify({ decision: guard.decision, ...flow.result }, null, 2));
  } else {
    console.log(JSON.stringify(payload, null, 2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
