import { Hono } from 'hono';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { dateTimeSchema } from '../validation.js';
import { requireAuth, requireRoles, requireScopes } from '../auth/middleware.js';
import { db } from '../db/client.js';
import { records, sources, sourceRevisions } from '../db/schema/index.js';
import {
  appendAuditLog,
  changedFields,
  sourceAuditSnapshot,
} from '../services/audit.js';

const sourceTypes = [
  'manual', 'website', 'document', 'book', 'dataset', 'conversation',
  'sensor', 'generated', 'imported', 'wordpress',
];

const nullableDateTimeSchema = dateTimeSchema({ offset: true }).nullable();

const sourceInputSchema = z.object({
  source_type: z.enum(sourceTypes),
  title: z.string().max(1000).nullable().optional(),
  url: z.string().url().max(4000).nullable().optional(),
  author: z.string().max(500).nullable().optional(),
  publisher: z.string().max(500).nullable().optional(),
  published_at: nullableDateTimeSchema.optional(),
  retrieved_at: nullableDateTimeSchema.optional(),
  license_type: z.string().max(200).nullable().optional(),
  license_text: z.string().max(20000).nullable().optional(),
  copyright_status: z.string().max(100).nullable().optional(),
  content_hash: z.string().max(256).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const sourcePatchSchema = sourceInputSchema.partial().extend({ expected_revision: z.number().int().positive().optional() }).refine(
  (value) => Object.keys(value).some((key) => key !== 'expected_revision'),
  { message: 'At least one source field must be provided.' },
);

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  source_type: z.enum(sourceTypes).optional(),
  q: z.string().trim().min(1).max(200).optional(),
});

const uuidSchema = z.guid();

function errorResponse(c, status, code, message, details = []) {
  return c.json({ data: null, meta: {}, error: { code, message, details } }, status);
}

export function serializeSource(source) {
  if (!source) return null;
  return {
    id: source.id,
    revision: source.revision,
    source_type: source.sourceType,
    title: source.title,
    url: source.url,
    author: source.author,
    publisher: source.publisher,
    published_at: source.publishedAt,
    retrieved_at: source.retrievedAt,
    license_type: source.licenseType,
    license_text: source.licenseText,
    copyright_status: source.copyrightStatus,
    content_hash: source.contentHash,
    metadata: source.metadata,
    created_by: source.createdBy,
    created_at: source.createdAt,
    updated_at: source.updatedAt,
    deleted_at: source.deletedAt,
  };
}

function sourceValues(input) {
  return {
    ...(input.source_type === undefined ? {} : { sourceType: input.source_type }),
    ...(input.title === undefined ? {} : { title: input.title }),
    ...(input.url === undefined ? {} : { url: input.url }),
    ...(input.author === undefined ? {} : { author: input.author }),
    ...(input.publisher === undefined ? {} : { publisher: input.publisher }),
    ...(input.published_at === undefined ? {} : {
      publishedAt: input.published_at === null ? null : new Date(input.published_at),
    }),
    ...(input.retrieved_at === undefined ? {} : {
      retrievedAt: input.retrieved_at === null ? null : new Date(input.retrieved_at),
    }),
    ...(input.license_type === undefined ? {} : { licenseType: input.license_type }),
    ...(input.license_text === undefined ? {} : { licenseText: input.license_text }),
    ...(input.copyright_status === undefined ? {} : { copyrightStatus: input.copyright_status }),
    ...(input.content_hash === undefined ? {} : { contentHash: input.content_hash }),
    ...(input.metadata === undefined ? {} : { metadata: input.metadata }),
  };
}

async function findSource(id, includeDeleted = false) {
  const conditions = [eq(sources.id, id)];
  if (!includeDeleted) conditions.push(isNull(sources.deletedAt));
  const [source] = await db.select().from(sources).where(and(...conditions)).limit(1);
  return source;
}

const sourcesRoutes = new Hono();
sourcesRoutes.use('*', requireAuth);

sourcesRoutes.get('/', requireScopes('sources:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'), async (c) => {
  const queryResult = listQuerySchema.safeParse({
    page: c.req.query('page'),
    limit: c.req.query('limit'),
    source_type: c.req.query('source_type'),
    q: c.req.query('q'),
  });
  if (!queryResult.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source query is invalid.', queryResult.error.issues);
  }

  const { page, limit, source_type: sourceType, q } = queryResult.data;
  const conditions = [isNull(sources.deletedAt)];
  if (sourceType) conditions.push(eq(sources.sourceType, sourceType));
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(or(
      ilike(sources.title, pattern),
      ilike(sources.url, pattern),
      ilike(sources.author, pattern),
      ilike(sources.publisher, pattern),
    ));
  }

  const where = and(...conditions);
  const [items, countResult] = await Promise.all([
    db.select().from(sources)
      .where(where)
      .orderBy(desc(sources.updatedAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ count: sql`count(*)::int` }).from(sources).where(where),
  ]);

  return c.json({
    data: items.map(serializeSource),
    meta: { page, limit, total: Number(countResult[0]?.count || 0) },
    error: null,
  });
});

sourcesRoutes.post('/', requireScopes('sources:write'), requireRoles('admin', 'editor'), async (c) => {
  const body = await c.req.json().catch(() => null);
  const result = sourceInputSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source input is invalid.', result.error.issues);
  }

  const now = new Date();
  const source = await db.transaction(async (tx) => {
    const [created] = await tx.insert(sources).values({
      ...sourceValues(result.data),
      createdBy: c.get('auth').sub,
      createdAt: now,
      updatedAt: now,
    }).returning();
    const afterData = sourceAuditSnapshot(created);
    await appendAuditLog(tx, c, {
      action: 'create',
      resourceType: 'source',
      resourceId: created.id,
      afterData,
      metadata: { changed_fields: changedFields(null, afterData) },
      createdAt: now,
    });
    return created;
  });

  return c.json({ data: serializeSource(source), meta: {}, error: null }, 201);
});

sourcesRoutes.get('/:id', requireScopes('sources:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'), async (c) => {
  const idResult = uuidSchema.safeParse(c.req.param('id'));
  if (!idResult.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source ID must be a UUID.');
  const source = await findSource(idResult.data);
  if (!source) return errorResponse(c, 404, 'RESOURCE_NOT_FOUND', 'Source was not found.');

  const [usage] = await db.select({ count: sql`count(*)::int` })
    .from(records)
    .where(and(eq(records.sourceId, source.id), isNull(records.deletedAt)));

  return c.json({
    data: serializeSource(source),
    meta: { active_record_count: Number(usage?.count || 0) },
    error: null,
  });
});

sourcesRoutes.get('/:id/revisions', requireScopes('sources:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'), async (c) => {
  const id = uuidSchema.safeParse(c.req.param('id'));
  const query = listQuerySchema.safeParse({ page: c.req.query('page'), limit: c.req.query('limit') });
  if (!id.success || !query.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid Source revision query.');
  if (!await findSource(id.data, true)) return errorResponse(c, 404, 'RESOURCE_NOT_FOUND', 'Source was not found.');
  const { page, limit } = query.data;
  const items = await db.select().from(sourceRevisions).where(eq(sourceRevisions.sourceId, id.data))
    .orderBy(desc(sourceRevisions.revision)).limit(limit).offset((page-1)*limit);
  return c.json({ data: items.map((r) => ({ source_id: r.sourceId, revision: r.revision, snapshot: r.snapshot, origin: r.origin, recorded_at: r.recordedAt })), meta: { page, limit }, error: null });
});

sourcesRoutes.get('/:id/revisions/:revision', requireScopes('sources:read'), requireRoles('admin', 'editor', 'reviewer', 'viewer'), async (c) => {
  const id = uuidSchema.safeParse(c.req.param('id'));
  const revision = z.coerce.number().int().positive().safeParse(c.req.param('revision'));
  if (!id.success || !revision.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid Source revision.');
  const [item] = await db.select().from(sourceRevisions).where(and(eq(sourceRevisions.sourceId,id.data),eq(sourceRevisions.revision,revision.data))).limit(1);
  if (!item) return errorResponse(c, 404, 'RESOURCE_NOT_FOUND', 'Source revision was not found.');
  return c.json({ data: { source_id: item.sourceId, revision: item.revision, snapshot: item.snapshot, origin: item.origin, recorded_at: item.recordedAt }, meta: {}, error: null });
});

sourcesRoutes.patch('/:id', requireScopes('sources:write'), requireRoles('admin', 'editor'), async (c) => {
  const idResult = uuidSchema.safeParse(c.req.param('id'));
  if (!idResult.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source ID must be a UUID.');
  const body = await c.req.json().catch(() => null);
  const result = sourcePatchSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source update is invalid.', result.error.issues);
  }

  const now = new Date();
  const outcome = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(sources)
      .where(and(eq(sources.id, idResult.data), isNull(sources.deletedAt)))
      .limit(1)
      .for('update');
    if (!current) return null;
    if (result.data.expected_revision !== undefined && result.data.expected_revision !== current.revision) return { conflict: true, revision: current.revision };
    const [source] = await tx.update(sources)
      .set({ ...sourceValues(result.data), updatedAt: now })
      .where(eq(sources.id, current.id))
      .returning();
    const beforeData = sourceAuditSnapshot(current);
    const afterData = sourceAuditSnapshot(source);
    await appendAuditLog(tx, c, {
      action: 'update',
      resourceType: 'source',
      resourceId: source.id,
      beforeData,
      afterData,
      metadata: { changed_fields: changedFields(beforeData, afterData) },
      createdAt: now,
    });
    return source;
  });
  if (!outcome) return errorResponse(c, 404, 'RESOURCE_NOT_FOUND', 'Source was not found.');

  if (outcome.conflict) return errorResponse(c, 409, 'REVISION_CONFLICT', 'Source revision has changed.', [{ current_revision: outcome.revision }]);
  return c.json({ data: serializeSource(outcome), meta: {}, error: null });
});

sourcesRoutes.delete('/:id', requireScopes('sources:write'), requireRoles('admin', 'editor'), async (c) => {
  const idResult = uuidSchema.safeParse(c.req.param('id'));
  if (!idResult.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source ID must be a UUID.');
  const now = new Date();
  const outcome = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(sources)
      .where(and(eq(sources.id, idResult.data), isNull(sources.deletedAt)))
      .limit(1)
      .for('update');
    if (!current) return null;
    const [source] = await tx.update(sources)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(sources.id, current.id))
      .returning();
    const beforeData = sourceAuditSnapshot(current);
    const afterData = sourceAuditSnapshot(source);
    await appendAuditLog(tx, c, {
      action: 'delete',
      resourceType: 'source',
      resourceId: source.id,
      beforeData,
      afterData,
      metadata: { changed_fields: changedFields(beforeData, afterData) },
      createdAt: now,
    });
    return source;
  });
  if (!outcome) return errorResponse(c, 404, 'RESOURCE_NOT_FOUND', 'Source was not found.');

  return c.json({ data: serializeSource(outcome), meta: {}, error: null });
});

sourcesRoutes.post('/:id/restore', requireScopes('sources:write'), requireRoles('admin', 'editor'), async (c) => {
  const idResult = uuidSchema.safeParse(c.req.param('id'));
  if (!idResult.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Source ID must be a UUID.');
  const now = new Date();
  const outcome = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(sources)
      .where(eq(sources.id, idResult.data))
      .limit(1)
      .for('update');
    if (!current) return { error: 'not_found' };
    if (!current.deletedAt) return { source: current };
    const [source] = await tx.update(sources)
      .set({ deletedAt: null, updatedAt: now })
      .where(eq(sources.id, current.id))
      .returning();
    const beforeData = sourceAuditSnapshot(current);
    const afterData = sourceAuditSnapshot(source);
    await appendAuditLog(tx, c, {
      action: 'restore',
      resourceType: 'source',
      resourceId: source.id,
      beforeData,
      afterData,
      metadata: { changed_fields: changedFields(beforeData, afterData) },
      createdAt: now,
    });
    return { source };
  });
  if (outcome.error === 'not_found') {
    return errorResponse(c, 404, 'RESOURCE_NOT_FOUND', 'Source was not found.');
  }

  return c.json({ data: serializeSource(outcome.source), meta: {}, error: null });
});

export default sourcesRoutes;
