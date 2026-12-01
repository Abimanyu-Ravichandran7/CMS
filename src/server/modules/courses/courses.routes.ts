/**
 * GET  /courses          courses:read    ?q, active, track
 * GET  /courses/:id      courses:read
 * POST /courses          courses:write
 * PUT  /courses/:id      courses:write   full replace
 *
 * Courses are never deleted: deactivate one to stop new admissions while
 * every past admission keeps pointing at it.
 */

import { courseListQuerySchema, courseSchema, type CourseDto } from '@ims/shared';
import { and, asc, eq, ne, or, sql, type SQL } from 'drizzle-orm';
import { Router, type Request } from 'express';
import { db } from '../../db';
import { qualified } from '../../db/dialect';
import { courses, type Course } from '../../db/schema';
import { requirePermission } from '../../middleware/auth';
import { diff, recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { buildExportFile } from '../../services/tabular';
import { ApiError } from '../../utils/ApiError';
import { contextFrom, type RequestContext } from '../../utils/context';
import { containsText } from '../../utils/pagination';
import { created, ok } from '../../utils/respond';
import { sendDownload } from '../../utils/sendFile';
import { paramId, parseBody, parseQuery } from '../../utils/validate';
import { first, one } from '../../db/query';

export const coursesRouter = Router();

// qualified(): the outer query has no joins, so a plain ${courses.id} would
// render as an unqualified "id" and bind to the subquery's own table.
const activeAdmissions = sql<number>`(select count(*) from admissions a where a.course_id = ${qualified('courses', 'id')} and a.status in ('pending_payment', 'active'))`;

function toDto(row: Course & { activeAdmissions: number }): CourseDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    durationWeeks: row.durationWeeks,
    standardFeeMinor: row.standardFeeMinor,
    modules: row.modules,
    placementTrack: row.placementTrack ?? null,
    defaultAdmissionFeeMinor: row.defaultAdmissionFeeMinor,
    defaultInstalmentCount: row.defaultInstalmentCount,
    isActive: row.isActive,
    activeAdmissions: Number(row.activeAdmissions),
    createdAt: row.createdAt.toISOString(),
  };
}

async function fetchCourse(id: string): Promise<CourseDto> {
  const row = first(await db.select({ course: courses, activeAdmissions }).from(courses).where(eq(courses.id, id)));
  if (!row) throw ApiError.notFound('Course');
  return toDto({ ...row.course, activeAdmissions: row.activeAdmissions });
}

async function assertCodeFree(code: string, exceptId?: string): Promise<void> {
  const clash = first(await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(sql`upper(${courses.code}) = ${code.toUpperCase()}`, exceptId ? ne(courses.id, exceptId) : undefined))
    );
  if (clash) throw ApiError.conflict(`A course with code ${code} already exists.`);
}

async function listCourseRows(req: Request) {
  const query = parseQuery(courseListQuerySchema, req);
  const conditions: SQL[] = [];
  if (query.q) conditions.push(or(containsText(courses.name, query.q), containsText(courses.code, query.q))!);
  if (query.active) conditions.push(eq(courses.isActive, query.active === 'true'));
  if (query.track) conditions.push(or(eq(courses.placementTrack, query.track), eq(courses.placementTrack, 'both'))!);

  const rows = await db
    .select({ course: courses, activeAdmissions })
    .from(courses)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(sql`${courses.isActive} desc`, asc(courses.name));
  return rows.map((r) => toDto({ ...r.course, activeAdmissions: r.activeAdmissions }));
}

coursesRouter.get('/', requirePermission('courses:read'), async (req, res) => {
  ok(res, await listCourseRows(req));
});

coursesRouter.get('/export', requirePermission('courses:read'), async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const rows = await listCourseRows(req);
  const ctx = contextFrom(req);
  const headers = [
    'Code',
    'Name',
    'Standard fee (Rs)',
    'Default admission fee (Rs)',
    'Default instalments',
    'Duration (weeks)',
    'Placement track',
    'Active admissions',
    'Active',
    'Modules',
    'Description',
  ];
  const rs = (minor: number | null) => (minor === null ? null : Number((minor / 100).toFixed(2)));
  const values = rows.map((c) => [
    c.code,
    c.name,
    rs(c.standardFeeMinor),
    rs(c.defaultAdmissionFeeMinor),
    c.defaultInstalmentCount,
    c.durationWeeks,
    c.placementTrack ? c.placementTrack.replace(/_/g, ' ') : null,
    c.activeAdmissions,
    c.isActive ? 'Yes' : 'No',
    c.modules.join(', '),
    c.description,
  ]);
  await recordAudit(db, ctx, { action: 'export', entityType: 'course', summary: `Exported ${rows.length} courses as ${format.toUpperCase()}`, after: { ...req.query } });
  sendDownload(
    res,
    await buildExportFile({ format, sheetName: 'Courses', fileBase: 'courses', stamp: instituteToday(), headers, rows: values }),
  );
});

coursesRouter.get('/:id', requirePermission('courses:read'), async (req, res) => {
  ok(res, await fetchCourse(paramId(req)));
});

/** Create a course (also used by the demo seed). */
export async function createCourse(ctx: RequestContext, raw: unknown): Promise<CourseDto> {
  const input = courseSchema.parse(raw);
  await assertCodeFree(input.code);

  const row = await db.transaction(async (tx) => {
    const inserted = one(await tx
      .insert(courses)
      .values({
        ...input,
        description: input.description ?? null,
        durationWeeks: input.durationWeeks ?? null,
        defaultAdmissionFeeMinor: input.defaultAdmissionFeeMinor ?? null,
        defaultInstalmentCount: input.defaultInstalmentCount ?? null,
        createdById: ctx.actorId,
      })
      .returning()
      );
    await recordAudit(tx, ctx, { action: 'create', entityType: 'course', entityId: inserted.id, summary: `Created course ${inserted.code} ${inserted.name}`, after: inserted });
    return inserted;
  });
  return await fetchCourse(row.id);
}

coursesRouter.post('/', requirePermission('courses:write'), async (req, res) => {
  created(res, await createCourse(contextFrom(req), req.body));
});

coursesRouter.put('/:id', requirePermission('courses:write'), async (req, res) => {
  const id = paramId(req);
  const input = parseBody(courseSchema, req);
  const ctx = contextFrom(req);
  const existing = first(await db.select().from(courses).where(eq(courses.id, id)));
  if (!existing) throw ApiError.notFound('Course');
  await assertCodeFree(input.code, id);

  await db.transaction(async (tx) => {
    const updated = one(await tx
      .update(courses)
      .set({
        ...input,
        description: input.description ?? null,
        durationWeeks: input.durationWeeks ?? null,
        defaultAdmissionFeeMinor: input.defaultAdmissionFeeMinor ?? null,
        defaultInstalmentCount: input.defaultInstalmentCount ?? null,
      })
      .where(eq(courses.id, id))
      .returning()
      );
    await recordAudit(tx, ctx, {
      action: 'update',
      entityType: 'course',
      entityId: id,
      summary: `Updated course ${updated.code}`,
      ...diff(existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>),
    });
  });
  ok(res, await fetchCourse(id));
});
