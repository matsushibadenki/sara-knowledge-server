// /apps/api/tests/health.test.js
import { describe, expect, test } from 'bun:test';
import app from '../src/app.js';

describe('health endpoints', () => {
  test('returns a live response', async () => {
    const response = await app.request('/health/live');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { status: 'alive' } });
  });

  test('returns a consistent JSON error for an unknown endpoint', async () => {
    const response = await app.request('/missing');
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'RESOURCE_NOT_FOUND' } });
  });

  test('allows configured CORS origins', async () => {
    const allowedOrigin = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:3000').split(',')[0];
    const response = await app.request('/health/live', {
      headers: { Origin: allowedOrigin },
    });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(allowedOrigin);
  });
});

test('publishes the retrieval and asynchronous bundle contracts', async () => {
  const response = await app.request('/openapi.json');
  expect(response.status).toBe(200);
  const { paths } = await response.json();
  const exact = paths['/api/v1/search/exact-path'].post;
  expect(exact['x-required-scopes']).toEqual(['records:read', 'sources:read']);
  expect(exact.requestBody.content['application/json'].schema.required).toEqual(['procedure_id', 'as_of', 'path']);
  expect(exact.responses[503]).toBeDefined();
  const duration = paths['/api/v1/search/exact-duration'].post;
  expect(duration['x-required-scopes']).toEqual(exact['x-required-scopes']);
  expect(duration.requestBody.content['application/json'].schema.anyOf.map(({ required }) => required)).toEqual([
    ['procedure_id', 'as_of', 'language'], ['question', 'as_of', 'language'],
  ]);
  const hybrid = paths['/api/v1/search/hybrid'].get;
  expect(hybrid.parameters.find(({ name }) => name === 'as_of')?.schema.format).toBe('date');
  expect(hybrid.responses[403]).toBeDefined();
  const retrieve = paths['/api/v1/memory/retrieve'].post;
  expect(retrieve.requestBody.content['application/json'].schema.required).toEqual(['start_nodes']);
  expect(retrieve.responses[503].content['application/json']).toBeDefined();
  const schema = retrieve.responses[200].content['application/json'].schema;
  expect(schema.properties.data.required).toContain('answer_guard');
  const variants = schema.properties.data.properties.answer_guard.oneOf;
  expect(variants.map(({ properties }) => properties.decision.const)).toEqual(['allow_generation', 'abstain', 'abstain']);
  expect(variants[2].properties.conflicts.items.required).toEqual([
    'relation_id', 'supporting_evidence_ids', 'counterevidence_ids',
  ]);
  const traversal = paths['/api/v1/memory/traverse'].post.responses[200].content['application/json'].schema;
  expect(traversal.properties.data.required).not.toContain('answer_guard');
  const jobs = paths['/api/v1/datasets/{id}/snapshots/{snapshotId}/bundle-job'];
  expect(jobs.post.responses[202]).toBeDefined();
  const download = paths['/api/v1/datasets/{id}/snapshots/{snapshotId}/bundle-job/download'].get;
  expect(download.responses[200].headers['X-Content-SHA256']).toBeDefined();
});
