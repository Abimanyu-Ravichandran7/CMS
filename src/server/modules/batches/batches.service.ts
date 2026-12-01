/**
 * Trainers, batches, the assignment queue and transfers.
 *
 * Rules:
 *   - A student joins only a batch of their own course.
 *   - A full batch refuses assignment. Only the owner may override, and the
 *     override is recorded in the audit trail ("do not assign students
 *     automatically to a full batch").
 *   - An admission sits in at most one batch at a time (unique index); a
 *     transfer closes the old assignment and opens a new one, so the full
 *     path a student took is kept.
 */

import {
  BATCH_ASSIGNABLE_STATUSES,
  assignSchema,
  batchListQuerySchema,
  batchSchema,
  diffDays,
  queueQuerySchema,
  queueStatusSchema,
  trainerSchema,
  transferSchema,
  type AssignmentDto,
  type BatchDetail,
  type BatchDto,
  type QueueItem,
  type TrainerDto,
} from '@ims/shared';
import { and, asc, count, desc, eq, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from '../../db/dialect';
import type { z } from 'zod';
import { db } from '../../db';
import { qualified } from '../../db/dialect';
import { admissions, batchAssignments, batches, courses, students, trainers, users, type Batch } from '../../db/schema';
import type { DbLike } from '../../db/types';
import { diff, recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText, pageWindow, paginated } from '../../utils/pagination';
import { setRecordLoginPassword } from '../accounts/accounts.service';
import { admissionHooks } from '../admissions/hooks';
import { first, one } from '../../db/query';

const B_ID = qualified('batches', 'id');
const enrolledExpr = sql<number>`(select count(*) from batch_assignments ba where ba.batch_id = ${B_ID} and ba.status = 'active')`;
const assigner = alias(users, 'assigner');

/* ------------------------------------------------------------------ *
 * Trainers
 * ------------------------------------------------------------------ */

export async function listTrainers(): Promise<TrainerDto[]> {
  const T_ID = qualified('trainers', 'id');
  return (await db
    .select({
      trainer: trainers,
      activeBatches: sql<number>`(select count(*) from batches b where b.trainer_id = ${T_ID} and b.status in ('planned', 'enrolling', 'running'))`.mapWith(Number),
      // Decoded as the users columns are: PostgreSQL returns a raw timestamp as text.
      portalActive: sql<boolean | null>`(select u.is_active from users u where u.id = ${qualified('trainers', 'user_id')})`.mapWith(users.isActive),
      portalLastLogin: sql<Date | null>`(select u.last_login_at from users u where u.id = ${qualified('trainers', 'user_id')})`.mapWith(users.lastLoginAt),
    })
    .from(trainers)
    .orderBy(desc(trainers.isActive), asc(trainers.name))
    )
    .map(({ trainer: t, activeBatches, portalActive, portalLastLogin }) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      phone: t.phone,
      expertise: t.expertise,
      isActive: t.isActive,
      activeBatches,
      portal: t.userId ? { userId: t.userId, isActive: Boolean(portalActive), lastLoginAt: portalLastLogin?.toISOString() ?? null } : null,
    }));
}

export async function saveTrainer(ctx: RequestContext, raw: unknown, id?: string): Promise<TrainerDto[]> {
  const body = (raw ?? {}) as { portalPassword?: string; temporaryPassword?: string; createPortalLogin?: boolean };
  const input = trainerSchema.parse(raw);
  const portalPassword = body.portalPassword || body.temporaryPassword;
  const values = { name: input.name, email: input.email ?? null, phone: input.phone ?? null, expertise: input.expertise ?? null, isActive: input.isActive };
  await db.transaction(async (tx) => {
    let trainerRow: typeof trainers.$inferSelect;
    if (id) {
      const existing = first(await tx.select().from(trainers).where(eq(trainers.id, id)));
      if (!existing) throw ApiError.notFound('Trainer');
      trainerRow = one(await tx.update(trainers).set(values).where(eq(trainers.id, id)).returning());
      await recordAudit(tx, ctx, { action: 'update', entityType: 'trainer', entityId: id, summary: `Updated trainer ${trainerRow.name}`, ...diff(existing as unknown as Record<string, unknown>, trainerRow as unknown as Record<string, unknown>) });
    } else {
      trainerRow = one(await tx.insert(trainers).values(values).returning());
      await recordAudit(tx, ctx, { action: 'create', entityType: 'trainer', entityId: trainerRow.id, summary: `Added trainer ${trainerRow.name}`, after: trainerRow });
    }

    // A portal password from the form gives this trainer their OWN faculty
    // login, never another account's (see setRecordLoginPassword).
    if (portalPassword && trainerRow.email) {
      await setRecordLoginPassword(tx, ctx, 'faculty', { id: trainerRow.id, name: trainerRow.name, email: trainerRow.email, phone: trainerRow.phone, userId: trainerRow.userId }, portalPassword);
    }
  });
  return await listTrainers();
}

/* ------------------------------------------------------------------ *
 * Batches
 * ------------------------------------------------------------------ */

function batchQuery(database: DbLike = db) {
  return database
    .select({ batch: batches, courseName: courses.name, trainerName: trainers.name, enrolled: enrolledExpr.mapWith(Number) })
    .from(batches)
    .innerJoin(courses, eq(courses.id, batches.courseId))
    .leftJoin(trainers, eq(trainers.id, batches.trainerId));
}

type BatchRow = Awaited<ReturnType<typeof batchQuery>>[number];

function toBatchDto({ batch: b, courseName, trainerName, enrolled }: BatchRow): BatchDto {
  return {
    id: b.id,
    batchCode: b.batchCode,
    name: b.name,
    courseId: b.courseId,
    courseName,
    trainerId: b.trainerId,
    trainerName,
    startDate: b.startDate,
    endDate: b.endDate,
    capacity: b.capacity,
    enrolled,
    seatsLeft: Math.max(0, b.capacity - enrolled),
    batchTiming: b.batchTiming,
    schedule: b.schedule,
    status: b.status,
    notes: b.notes,
  };
}

export async function listBatches(q: z.output<typeof batchListQuerySchema>, scope?: SQL) {
  const conditions: SQL[] = scope ? [scope] : [];
  if (q.q) conditions.push(or(containsText(batches.name, q.q), containsText(batches.batchCode, q.q), containsText(batches.batchTiming, q.q))!);
  if (q.courseId) conditions.push(eq(batches.courseId, q.courseId));
  if (q.trainerId) conditions.push(eq(batches.trainerId, q.trainerId));
  if (q.batchTiming) conditions.push(eq(batches.batchTiming, q.batchTiming));
  if (q.status?.length) conditions.push(inArray(batches.status, q.status));
  const where = and(...conditions);
  const total = (first(await db.select({ n: count() }).from(batches).where(where)))?.n ?? 0;
  const { limit, offset } = pageWindow(q.page, q.limit);
  const rows = await batchQuery().where(where).orderBy(q.order === 'asc' ? asc(batches.startDate) : desc(batches.startDate)).limit(limit).offset(offset);
  return paginated(rows.map(toBatchDto), total, q.page, q.limit);
}

export async function batchesForExport(q: z.output<typeof batchListQuerySchema>, scope?: SQL, cap = 10_000): Promise<{ rows: BatchDto[]; total: number }> {
  const conditions: SQL[] = scope ? [scope] : [];
  if (q.q) conditions.push(or(containsText(batches.name, q.q), containsText(batches.batchCode, q.q), containsText(batches.batchTiming, q.q))!);
  if (q.courseId) conditions.push(eq(batches.courseId, q.courseId));
  if (q.trainerId) conditions.push(eq(batches.trainerId, q.trainerId));
  if (q.batchTiming) conditions.push(eq(batches.batchTiming, q.batchTiming));
  if (q.status?.length) conditions.push(inArray(batches.status, q.status));
  const where = and(...conditions);
  const total = (first(await db.select({ n: count() }).from(batches).where(where)))?.n ?? 0;
  const rows = await batchQuery().where(where).orderBy(q.order === 'asc' ? asc(batches.startDate) : desc(batches.startDate)).limit(cap);
  return { rows: rows.map(toBatchDto), total };
}

function assignmentQuery(database: DbLike = db) {
  return database
    .select({
      a: batchAssignments,
      admissionNumber: admissions.admissionNumber,
      studentName: students.fullName,
      studentCode: students.studentCode,
      studentPhone: students.phone,
      batchCode: batches.batchCode,
      batchName: batches.name,
      assignedByName: assigner.name,
    })
    .from(batchAssignments)
    .innerJoin(admissions, eq(admissions.id, batchAssignments.admissionId))
    .innerJoin(students, eq(students.id, batchAssignments.studentId))
    .innerJoin(batches, eq(batches.id, batchAssignments.batchId))
    .leftJoin(assigner, eq(assigner.id, batchAssignments.assignedById));
}

type AssignmentRow = Awaited<ReturnType<typeof assignmentQuery>>[number];

function toAssignmentDto(r: AssignmentRow): AssignmentDto {
  return {
    id: r.a.id,
    admissionId: r.a.admissionId,
    admissionNumber: r.admissionNumber,
    studentId: r.a.studentId,
    studentName: r.studentName,
    studentCode: r.studentCode,
    studentPhone: r.studentPhone,
    batchId: r.a.batchId,
    batchCode: r.batchCode,
    batchName: r.batchName,
    status: r.a.status,
    assignedOn: r.a.assignedOn,
    endedOn: r.a.endedOn,
    reason: r.a.reason,
    transferredToId: r.a.transferredToId,
    assignedByName: r.assignedByName,
  };
}

export async function getBatch(id: string): Promise<BatchDetail> {
  const row = first(await batchQuery().where(eq(batches.id, id)));
  if (!row) throw ApiError.notFound('Batch');
  const all = (await assignmentQuery().where(eq(batchAssignments.batchId, id)).orderBy(asc(students.fullName))).map(toAssignmentDto);
  return { ...toBatchDto(row), roster: all.filter((a) => a.status === 'active'), history: all.filter((a) => a.status !== 'active') };
}

export async function assignmentsForAdmissions(admissionIds: string[]): Promise<AssignmentDto[]> {
  if (admissionIds.length === 0) return [];
  return (await assignmentQuery().where(inArray(batchAssignments.admissionId, admissionIds)).orderBy(desc(batchAssignments.assignedOn), desc(batchAssignments.createdAt))).map(toAssignmentDto);
}

async function assertBatchCodeFree(code: string, exceptId?: string): Promise<void> {
  const clash = first(await db.select({ id: batches.id }).from(batches).where(and(sql`upper(${batches.batchCode}) = ${code.toUpperCase()}`, exceptId ? ne(batches.id, exceptId) : undefined)));
  if (clash) throw ApiError.conflict(`A batch with code ${code} already exists.`);
}

export async function saveBatch(ctx: RequestContext, raw: unknown, id?: string): Promise<BatchDetail> {
  const input = batchSchema.parse(raw);
  await assertBatchCodeFree(input.batchCode, id);
  if (!first(await db.select({ id: courses.id }).from(courses).where(eq(courses.id, input.courseId)))) throw ApiError.validation([{ path: 'courseId', message: 'Choose a valid course' }]);
  if (input.trainerId && !first(await db.select({ id: trainers.id }).from(trainers).where(eq(trainers.id, input.trainerId)))) {
    throw ApiError.validation([{ path: 'trainerId', message: 'Choose a valid trainer' }]);
  }
  const values = { ...input, batchTiming: input.batchTiming ?? null, schedule: input.schedule ?? null, notes: input.notes ?? null };

  const batchId = await db.transaction(async (tx) => {
    if (id) {
      const existing = first(await tx.select().from(batches).where(eq(batches.id, id)));
      if (!existing) throw ApiError.notFound('Batch');
      if (existing.courseId !== input.courseId) {
        const enrolled = (first(await tx.select({ n: count() }).from(batchAssignments).where(eq(batchAssignments.batchId, id))))?.n ?? 0;
        if (enrolled > 0) throw ApiError.conflict('The course of a batch with students cannot change.');
      }
      const active = (first(await tx.select({ n: count() }).from(batchAssignments).where(and(eq(batchAssignments.batchId, id), eq(batchAssignments.status, 'active')))))?.n ?? 0;
      if (input.capacity < active) throw ApiError.validation([{ path: 'capacity', message: `${active} students are already assigned` }]);
      const updated = one(await tx.update(batches).set(values).where(eq(batches.id, id)).returning());
      await recordAudit(tx, ctx, { action: 'update', entityType: 'batch', entityId: id, summary: `Updated batch ${updated.batchCode}`, ...diff(existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>) });
      return id;
    }
    const row = one(await tx.insert(batches).values({ ...values, createdById: ctx.actorId || null }).returning());
    await recordAudit(tx, ctx, { action: 'create', entityType: 'batch', entityId: row.id, summary: `Created batch ${row.batchCode} ${row.name}`, after: row });
    return row.id;
  });
  return await getBatch(batchId);
}

/* ------------------------------------------------------------------ *
 * Assignment and transfer
 * ------------------------------------------------------------------ */

async function capacityCheck(tx: DbLike, batch: Batch, adding: number, ctx: RequestContext, override: boolean): Promise<void> {
  const active = (first(await tx.select({ n: count() }).from(batchAssignments).where(and(eq(batchAssignments.batchId, batch.id), eq(batchAssignments.status, 'active')))))?.n ?? 0;
  if (active + adding <= batch.capacity) return;
  if (override && ctx.isOwner) return;
  throw ApiError.conflict(
    `${batch.batchCode} has ${Math.max(0, batch.capacity - active)} seat(s) left; ${adding} requested.${ctx.isOwner ? ' Confirm the override to exceed capacity.' : ''}`,
    'BATCH_FULL',
  );
}

export async function assignToBatch(ctx: RequestContext, raw: unknown): Promise<BatchDetail> {
  const input = assignSchema.parse(raw);
  await db.transaction(async (tx) => {
    const batch = first(await tx.select().from(batches).where(eq(batches.id, input.batchId)));
    if (!batch) throw ApiError.notFound('Batch');
    if (!(BATCH_ASSIGNABLE_STATUSES as readonly string[]).includes(batch.status)) {
      throw ApiError.unprocessable(`${batch.batchCode} is ${batch.status}; it is not taking students.`, 'BATCH_CLOSED');
    }
    const targets = await tx.select().from(admissions).where(inArray(admissions.id, input.admissionIds));
    if (targets.length !== input.admissionIds.length) throw ApiError.notFound('One or more admissions');
    for (const a of targets) {
      if (a.courseId !== batch.courseId) throw ApiError.unprocessable(`${a.admissionNumber} is for a different course than ${batch.batchCode}.`, 'COURSE_MISMATCH');
      if (!['pending_payment', 'active'].includes(a.status)) throw ApiError.unprocessable(`${a.admissionNumber} is ${a.status.replace(/_/g, ' ')}.`, 'ADMISSION_NOT_LIVE');
      const current = first(await tx.select({ id: batchAssignments.id }).from(batchAssignments).where(and(eq(batchAssignments.admissionId, a.id), eq(batchAssignments.status, 'active'))));
      if (current) throw ApiError.conflict(`${a.admissionNumber} is already in a batch; transfer it instead.`, 'ALREADY_ASSIGNED');
    }
    await capacityCheck(tx, batch, targets.length, ctx, input.allowOverCapacity);

    for (const a of targets) {
      await tx.insert(batchAssignments).values({ admissionId: a.id, studentId: a.studentId, batchId: batch.id, assignedOn: input.assignedOn, assignedById: ctx.actorId || null });
      await tx.update(admissions).set({ batchStatus: 'assigned' }).where(eq(admissions.id, a.id));
    }
    await recordAudit(tx, ctx, {
      action: 'create',
      entityType: 'batch_assignment',
      entityId: batch.id,
      summary: `Assigned ${targets.length} student(s) to ${batch.batchCode}${input.allowOverCapacity && ctx.isOwner ? ' (capacity override)' : ''}`,
      after: { admissionIds: input.admissionIds, overCapacity: input.allowOverCapacity },
    });
  });
  return await getBatch(input.batchId);
}

export async function transferAssignment(ctx: RequestContext, assignmentId: string, raw: unknown, allowOverCapacity = false): Promise<BatchDetail> {
  const input = transferSchema.parse(raw);
  await db.transaction(async (tx) => {
    const current = first(await tx.select().from(batchAssignments).where(eq(batchAssignments.id, assignmentId)));
    if (!current) throw ApiError.notFound('Assignment');
    if (current.status !== 'active') throw ApiError.conflict('Only an active assignment can be transferred.');
    if (current.batchId === input.toBatchId) throw ApiError.unprocessable('The student is already in that batch.');
    const from = (first(await tx.select().from(batches).where(eq(batches.id, current.batchId))))!;
    const to = first(await tx.select().from(batches).where(eq(batches.id, input.toBatchId)));
    if (!to) throw ApiError.notFound('Batch');
    if (to.courseId !== from.courseId) throw ApiError.unprocessable('Transfers must stay within the same course.', 'COURSE_MISMATCH');
    if (!(BATCH_ASSIGNABLE_STATUSES as readonly string[]).includes(to.status)) throw ApiError.unprocessable(`${to.batchCode} is not taking students.`, 'BATCH_CLOSED');
    if (input.date < current.assignedOn) throw ApiError.validation([{ path: 'date', message: 'Cannot be before the current assignment started' }]);
    await capacityCheck(tx, to, 1, ctx, allowOverCapacity);

    // Close first: the unique "one active assignment" index forbids two at once.
    await tx.update(batchAssignments).set({ status: 'transferred_out', endedOn: input.date, reason: input.reason }).where(eq(batchAssignments.id, current.id));
    const next = one(await tx
      .insert(batchAssignments)
      .values({ admissionId: current.admissionId, studentId: current.studentId, batchId: to.id, assignedOn: input.date, reason: `Transferred from ${from.batchCode}: ${input.reason}`, assignedById: ctx.actorId || null })
      .returning()
      );
    await tx.update(batchAssignments).set({ transferredToId: next.id }).where(eq(batchAssignments.id, current.id));
    await recordAudit(tx, ctx, { action: 'update', entityType: 'batch_assignment', entityId: next.id, summary: `Transferred a student from ${from.batchCode} to ${to.batchCode}: ${input.reason}` });
  });
  // The destination batch, where the student now sits.
  return await getBatch(input.toBatchId);
}

/* ------------------------------------------------------------------ *
 * Queue
 * ------------------------------------------------------------------ */

export async function batchQueue(q: z.output<typeof queueQuerySchema>) {
  const conditions: SQL[] = [
    inArray(admissions.status, ['pending_payment', 'active']),
    sql`not exists (select 1 from batch_assignments ba where ba.admission_id = ${qualified('admissions', 'id')} and ba.status = 'active')`,
  ];
  if (q.courseId) conditions.push(eq(admissions.courseId, q.courseId));
  if (q.batchStatus) conditions.push(eq(admissions.batchStatus, q.batchStatus));
  if (q.q) conditions.push(or(containsText(students.fullName, q.q), containsText(admissions.admissionNumber, q.q), containsText(students.phone, q.q))!);
  const where = and(...conditions);

  const total = (first(await db.select({ n: count() }).from(admissions).innerJoin(students, eq(students.id, admissions.studentId)).where(where)))?.n ?? 0;
  const { limit, offset } = pageWindow(q.page, q.limit);
  const rows = await db
    .select({ a: admissions, studentName: students.fullName, studentPhone: students.phone, courseName: courses.name })
    .from(admissions)
    .innerJoin(students, eq(students.id, admissions.studentId))
    .innerJoin(courses, eq(courses.id, admissions.courseId))
    .where(where)
    .orderBy(asc(admissions.admissionDate))
    .limit(limit)
    .offset(offset)
    ;

  const today = instituteToday();
  const courseIds = [...new Set(rows.map((r) => r.a.courseId))];
  const open = courseIds.length
    ? (await batchQuery()
        .where(and(inArray(batches.courseId, courseIds), inArray(batches.status, [...BATCH_ASSIGNABLE_STATUSES])))
        .orderBy(asc(batches.startDate))
        )
        .map(toBatchDto)
    : [];

  const items: QueueItem[] = rows.map((r) => ({
    admissionId: r.a.id,
    admissionNumber: r.a.admissionNumber,
    studentId: r.a.studentId,
    studentName: r.studentName,
    studentPhone: r.studentPhone,
    courseId: r.a.courseId,
    courseName: r.courseName,
    admissionDate: r.a.admissionDate,
    admissionStatus: r.a.status,
    batchStatus: r.a.batchStatus,
    daysWaiting: Math.max(0, diffDays(r.a.admissionDate, today)),
    openBatches: open.filter((b) => b.courseId === r.a.courseId && b.seatsLeft > 0).map((b) => ({ id: b.id, batchCode: b.batchCode, name: b.name, startDate: b.startDate, seatsLeft: b.seatsLeft })),
  }));
  return paginated(items, total, q.page, q.limit);
}

export async function setQueueStatus(ctx: RequestContext, admissionId: string, raw: unknown): Promise<void> {
  const { batchStatus } = queueStatusSchema.parse(raw);
  await db.transaction(async (tx) => {
    const a = first(await tx.select().from(admissions).where(eq(admissions.id, admissionId)));
    if (!a) throw ApiError.notFound('Admission');
    const active = first(await tx.select({ id: batchAssignments.id }).from(batchAssignments).where(and(eq(batchAssignments.admissionId, admissionId), eq(batchAssignments.status, 'active'))));
    if (active) throw ApiError.conflict('This student is already in a batch.');
    await tx.update(admissions).set({ batchStatus }).where(eq(admissions.id, admissionId));
    await recordAudit(tx, ctx, { action: 'status_change', entityType: 'admission', entityId: admissionId, summary: `Batch queue status for ${a.admissionNumber}: ${batchStatus.replace(/_/g, ' ')}` });
  });
}

/* ------------------------------------------------------------------ *
 * Admission lifecycle
 * ------------------------------------------------------------------ */

admissionHooks.registerOnStatusChanged(async (tx, _ctx, _before, after, date) => {
  if (after.status === 'completed') {
    await tx.update(batchAssignments).set({ status: 'completed', endedOn: date }).where(and(eq(batchAssignments.admissionId, after.id), eq(batchAssignments.status, 'active')));
  }
  if (after.status === 'withdrawn' || after.status === 'cancelled') {
    await tx.update(batchAssignments).set({ status: 'dropped', endedOn: date, reason: `Admission ${after.status}` }).where(and(eq(batchAssignments.admissionId, after.id), eq(batchAssignments.status, 'active')));
  }
});
