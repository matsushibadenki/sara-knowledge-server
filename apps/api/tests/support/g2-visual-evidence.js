import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { withVerifiedEvidenceRelease } from '../../src/services/exact-path-answer.js';
import { recordEligibility } from '../../src/services/record-search-eligibility.js';

export const visualScopes = ['records:read', 'sources:read', 'assets:read'];
export const imageHash = (image) => createHash('sha256').update(image).digest('hex');
export const settings = { num_ctx: 4096, num_predict: 96, temperature: 0, seed: 42 };
export const modelName = 'lfm3-omni:latest';
const rasterScript = fileURLToPath(new URL('../../../../experiments/g2-visual-pages.py', import.meta.url));

export function findVisualRegions(ocr, question) {
  const codes = new Set(question.match(/\bA[0-9]{2}\b/gi)?.map((code) => code.toUpperCase()));
  if (codes.size !== 1 || ocr.length !== 9) return null;
  const [code] = codes;
  const entries = ocr.map((raw, i) => ({ text: raw.normalize('NFKC').toUpperCase(), region: i + 1 }));
  const items = entries.filter(({ text }) => new RegExp(`\\bITEM\\s+${code}\\b`).test(text));
  if (items.length !== 1) return null;
  const [item] = items;
  const refs = [...item.text.matchAll(/\bREF\s+(N[0-9]+)\b/g)];
  if (refs.length !== 1) return null;
  const notes = entries.filter(({ text }) => new RegExp(`\\bNOTE\\s+${refs[0][1]}\\b`).test(text));
  if (notes.length !== 1 || notes[0].region === item.region) return null;
  return [item.region, notes[0].region];
}

export async function cropVisualRegions(python, image, regions) {
  const proc = Bun.spawn([python, rasterScript, 'crop', ...regions.map(String)], {
    stdin: 'pipe', stdout: 'pipe', stderr: 'inherit',
  });
  proc.stdin.write(image);
  proc.stdin.end();
  const [result, code] = await Promise.all([new Response(proc.stdout).arrayBuffer(), proc.exited]);
  if (code !== 0) throw new Error('Original Asset crop failed');
  return Buffer.from(result);
}

export function createLocalVisionModel(url) {
  return async (image, question) => {
    const response = await fetch(new URL('/api/generate', url), {
      method: 'POST', signal: AbortSignal.timeout(90_000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName, stream: false, think: false, keep_alive: '10m', format: 'json',
        images: [image.toString('base64')], options: settings,
        prompt: `Read the page or its two original image panels. Question: ${question}
Find the ITEM code requested. Report its large number and find the unit at the NOTE that matches its REF. Return JSON {value,unit,regions}, with the two R region labels as integers (for R1 use 1). If the matching NOTE is absent, use {"value":null,"unit":"","regions":[]}.`,
      }),
    });
    if (!response.ok) throw new Error(`Vision inference HTTP ${response.status}: ${await response.text()}`);
    const payload = await response.json();
    let output;
    try { output = JSON.parse(payload.response); } catch { output = null; }
    return { output, prompt_tokens: payload.prompt_eval_count, output_tokens: payload.eval_count };
  };
}

function hold(reason) {
  return { decision: 'abstain', reason, value: null, unit: null, citations: [] };
}

async function readPin(tx, recordId) {
  const [pin] = await tx.execute(sql`
    SELECT r.id AS record_id, v.id AS record_version_id, s.id AS source_id, v.source_revision,
           s.url AS source_url, a.id AS asset_id, a.sha256 AS asset_sha256, a.size_bytes::int AS size_bytes
    FROM dataset.records r
    JOIN dataset.record_versions v ON v.id = r.current_version_id AND v.record_id = r.id
    JOIN dataset.sources s ON s.id = v.source_id
    JOIN dataset.assets a ON a.id::text = v.content->>'visual_asset_id'
    WHERE r.id = ${recordId} AND ${recordEligibility(true)} AND v.source_pin_state = 'pinned'
      AND a.status = 'ready' AND a.deleted_at IS NULL AND a.mime_type = 'image/png'
      AND a.width = 1440 AND a.height = 1440 AND a.size_bytes BETWEEN 1 AND 16777216
      AND a.sha256 = v.content->>'visual_sha256'
    FOR SHARE OF r, v, s, a
  `);
  return pin ?? null;
}

function verifyOutput(output, required, pin) {
  if (!required) return hold('missing_or_ambiguous_regions');
  const raw = output?.value;
  const value = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  if (!Number.isSafeInteger(value) || !['ms', 's'].includes(output?.unit)) return hold('unreadable_value');
  const regions = output?.regions;
  if (!Array.isArray(regions) || regions.length !== required.length ||
      !required.every((region) => regions.includes(region))) return hold('incomplete_citations');
  const citations = required.map((region) => ({
    record_id: pin.record_id, record_version_id: pin.record_version_id,
    source_id: pin.source_id, source_revision: pin.source_revision, source_url: pin.source_url,
    asset_id: pin.asset_id, asset_sha256: pin.asset_sha256, page: 1, region,
    bbox: [(region - 1) % 3 * 480, Math.floor((region - 1) / 3) * 480, 480, 480],
  }));
  return { decision: 'answer', reason: null, value, unit: output.unit, citations };
}

export async function answerVisualEvidence({
  auth, workspaceId, recordId, original, ocr, question, mode, crop, model, beforeRelease,
}) {
  const access = {
    auth, workspaceId, scopes: visualScopes, serialize: (status, value) => ({ status, value }),
  };
  const fail = (status, reason) => ({
    status, result: { ...hold(reason), ...(status !== 200 && { decision: 'deny' }) },
  });
  try {
    const initial = await withVerifiedEvidenceRelease(access, (tx) => readPin(tx, recordId));
    if (initial.status !== 200) return fail(initial.status, 'access_changed');
    const pin = initial.value;
    if (!pin) return fail(200, 'evidence_unavailable');
    if (original.length !== pin.size_bytes || imageHash(original) !== pin.asset_sha256) {
      return fail(200, 'asset_mismatch');
    }
    const required = findVisualRegions(ocr, question);
    const cropped = mode === 'staged' && required !== null;
    const image = cropped ? await crop(original, required) : original;
    // Verify again after image preparation, immediately before dispatch.
    const ready = await withVerifiedEvidenceRelease(access, (tx) => readPin(tx, recordId));
    if (ready.status !== 200) return fail(ready.status, 'access_changed');
    if (!ready.value || JSON.stringify(ready.value) !== JSON.stringify(pin)) return fail(200, 'evidence_changed');
    const inference = await model(image, question);
    const proposed = verifyOutput(inference.output, required, pin);
    await beforeRelease?.(proposed);
    const final = await withVerifiedEvidenceRelease(access, async (tx) => {
      const current = await readPin(tx, recordId);
      return current && JSON.stringify(current) === JSON.stringify(pin) ? proposed : hold('evidence_changed');
    });
    const metrics = {
      cropped, input_pixels: 480 * 480 * (cropped ? 2 : 9),
      prompt_tokens: inference.prompt_tokens, output_tokens: inference.output_tokens,
    };
    return { ...(final.status !== 200 ? fail(final.status, 'access_changed')
      : { status: 200, result: final.value }), metrics };
  } catch (error) {
    // PostgreSQL may reject a repeatable-read snapshot when a writer commits
    // between the first read and acquisition of a shared row lock.
    if (['55P03', '40001', '57014'].includes(error.cause?.code ?? error.code)) {
      return fail(200, 'verification_unavailable');
    }
    throw error;
  }
}
