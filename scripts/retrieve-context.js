import { createApiClient } from './lib/api-client.js';

try {
  const [type, id] = process.argv.slice(2);
  if (!type || !id) throw new Error('Usage: bun scripts/retrieve-context.js NODE_TYPE NODE_ID');
  const request = createApiClient({ signal: AbortSignal.timeout(10_000) });
  const reply = await request('/api/v1/memory/retrieve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ start_nodes: [{ type, id }] }),
  });
  console.log(JSON.stringify(await reply.json(), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
