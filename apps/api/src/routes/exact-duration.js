import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { requireAuth, requireRoles, requireScopes } from '../auth/middleware.js';
import { unwrapDatabaseError } from '../db/client.js';
import { exactDurationRequest, finishExactDuration, prepareExactDuration } from '../services/exact-duration-answer.js';
import { pathRoles, pathScopes } from '../services/exact-path-answer.js';

const route = new Hono();
const retryable = new Set(['40001', '40P01', '55P03', '57014']);
export const exactDurationBenchmark = Symbol('exactDurationBenchmark');

function failed(c, status, code, message) {
  return c.json({ data: null, meta: {}, error: { code, message, details: [] } }, status);
}

route.post('/exact-duration',
  async (c, next) => { c.header('Cache-Control', 'no-store'); await next(); },
  requireAuth, requireScopes(...pathScopes), requireRoles(...pathRoles),
  bodyLimit({ maxSize: 4096, onError: (c) => failed(c, 413, 'BODY_TOO_LARGE', 'Exact duration input exceeds 4096 bytes.') }),
  async (c) => {
    const parsed = exactDurationRequest.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return failed(c, 400, 'VALIDATION_ERROR', 'Provide one procedure ID or question, a date and a supported language.');
    const request = parsed.data;
    try {
      const initial = await prepareExactDuration(request);
      await c.env?.[exactDurationBenchmark]?.(initial);
      return await finishExactDuration({ request, initial, auth: c.get('auth'), workspaceId: c.get('workspace').workspaceId,
        serialize: (status, result) => {
          if (status === 401) return failed(c, 401, 'INVALID_TOKEN', 'The credential is no longer valid.');
          if (status === 403) return failed(c, 403, 'ACCESS_CHANGED', 'The credential no longer grants access.');
          const procedureId = request.procedure_id ?? (result.decision === 'answer' ? initial.procedureId : null);
          return c.json({ data: result, meta: { as_of: request.as_of, procedure_id: procedureId }, error: null });
        },
      });
    } catch (error) {
      if (retryable.has(unwrapDatabaseError(error)?.code)) {
        return failed(c, 503, 'EXACT_DURATION_RETRY', 'Exact duration verification could not finish safely. Retry the request.');
      }
      throw error;
    }
  });

export default route;
