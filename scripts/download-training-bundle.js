import { createReadStream, createWriteStream } from 'node:fs';
import { link, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createApiClient } from './lib/api-client.js';
import { verifySnapshotStream } from './verify-snapshot-stream.js';

let temp;
try {
  const [dataset, snapshot, output] = process.argv.slice(2);
  const isId = (value) => /^[a-f0-9-]{36}$/i.test(value ?? '');
  if (!isId(dataset) || !isId(snapshot) || !output) throw new Error('Usage: bun scripts/download-training-bundle.js DATASET_ID SNAPSHOT_ID OUTPUT');
  const request = createApiClient({ signal: AbortSignal.timeout(30 * 60_000) });
  const path = `/api/v1/datasets/${dataset}/snapshots/${snapshot}/bundle-job`;
  let { data: job } = await (await request(path, { method: 'POST' })).json();
  while (job.status === 'queued' || job.status === 'processing') {
    await Bun.sleep(1000);
    ({ data: job } = await (await request(path)).json());
  }
  if (job.status !== 'completed') throw new Error(job.error_message || 'Bundle job failed.');
  const response = await request(path + '/download');
  const expected = response.headers.get('X-Content-SHA256');
  if (!/^sha256:[a-f0-9]{64}$/.test(expected ?? '') || expected !== job.sha256) throw new Error('Missing or inconsistent bundle digest.');
  temp = `${output}.${crypto.randomUUID()}.partial`;
  await pipeline(response.body, createWriteStream(temp, { flags: 'wx', mode: 0o600 }));
  const verification = await verifySnapshotStream(createReadStream(temp), expected);
  if (verification.snapshot_id !== snapshot.toLowerCase()) throw new Error('Bundle belongs to another Snapshot.');
  await link(temp, output);
  console.log(JSON.stringify(verification));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (temp) await rm(temp, { force: true });
}
