import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { requireAuth, requireRoles, requireScopes } from '../auth/middleware.js';
import { unwrapDatabaseError } from '../db/client.js';
import {
  exactPathRequest, finishExactPath, pathRoles, pathScopes, prepareExactPath,
} from '../services/exact-path-answer.js';

const exactPath = new Hono();
const retryable = new Set(['40001', '40P01', '55P03', '57014']);
export const exactPathBenchmark = Symbol('exactPathBenchmark');

function failed(c, status, code, message) {
  return c.json({ data: null, meta: {}, error: { code, message, details: [] } }, status);
}

exactPath.post('/exact-path',
  async (c, next) => {
    c.header('Cache-Control', 'no-store');
    await next();
  },
  requireAuth, requireScopes(...pathScopes), requireRoles(...pathRoles),
  bodyLimit({ maxSize: 4096, onError: (c) => failed(c, 413, 'BODY_TOO_LARGE', 'Exact path input exceeds 4096 bytes.') }),
  async (c) => {
    const parsed = exactPathRequest.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return failed(c, 400, 'VALIDATION_ERROR', 'Provide a procedure, date and exact two-step path.');
    const request = parsed.data;
    // Benchmarks may inject a local model and a commit barrier in process. An
    // HTTP client has no option to invoke either callback.
    const benchmark = c.env?.[exactPathBenchmark];
    try {
      const initial = await prepareExactPath(request);
      const verification = initial.records && benchmark?.verifyValue
        ? await benchmark.verifyValue(initial.records) : undefined;
      await benchmark?.beforeRelease?.(initial.result);
      return await finishExactPath({ request, auth: c.get('auth'), workspaceId: c.get('workspace').workspaceId,
        initial, verification, serialize: (status, result) => {
          if (status === 401) return failed(c, 401, 'INVALID_TOKEN', 'The credential is no longer valid.');
          if (status === 403) return failed(c, 403, 'ACCESS_CHANGED', 'The credential no longer grants access.');
          return c.json({ data: result, meta: { as_of: request.as_of, procedure_id: request.procedure_id }, error: null });
        },
      });
    } catch (error) {
      if (retryable.has(unwrapDatabaseError(error)?.code)) {
        return failed(c, 503, 'EXACT_PATH_RETRY', 'Exact path verification could not finish safely. Retry the request.');
      }
      throw error;
    }
  });

export default exactPath;
