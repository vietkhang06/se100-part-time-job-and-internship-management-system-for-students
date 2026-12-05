/**
 * S3-M04-01 supporting regression: real Prisma repository + PostgreSQL.
 * This is NOT HTTP or M02/M03/M05 E2E. No business adapters are substituted.
 * Inputs below exercise the persistence boundary, not CV/job eligibility.
 */
import { randomUUID } from 'crypto';
import { CvSnapshotDto, NotificationEventType, SanctionTargetType, SanctionType } from '@campusjob/contracts';
import type { Prisma } from '@prisma/client';
import { SanctionQueryService } from '../src/modules/sanctions/application/use-cases/sanction-query.service';
import { PrismaSanctionRepository } from '../src/modules/sanctions/infrastructure/persistence/prisma-sanction.repository';
import { M04WorkflowError } from '../src/modules/applications/application/m04-ports';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PrismaM04Repository } from '../src/modules/applications/infrastructure/prisma-m04.repository';
import { ApplicationStatus as S } from '../src/modules/applications/domain/application-state';

describe('S3-M04-01 PostgreSQL persistence regression (not full integration)', () => {
  let prisma: PrismaService;
  let repository: PrismaM04Repository;
  let studentId: string;
  let jobId: string;
  const actorId = randomUUID();
  const now = new Date('2035-01-01T00:00:00.000Z');
  const scheduledAt = new Date('2035-01-02T00:00:00.000Z');
  const later = new Date('2035-01-03T00:00:00.000Z');
  const afterInterview = new Date('2035-01-04T00:00:00.000Z');

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const [target] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    const expectedDatabase = new URL(process.env.M04_TEST_DATABASE_URL!).pathname.slice(1);
    if (target.name !== expectedDatabase) throw new Error('Unexpected M04 test database');
    await prisma.user.create({ data: { id: actorId, email: `${actorId}@example.test`, fullName: 'M04 regression admin',
      passwordHash: 'unused-test-fixture', role: 'ADMIN' } });
    repository = new PrismaM04Repository(prisma);
  });
  beforeEach(() => {
    studentId = `m04-regression-${randomUUID()}`;
    jobId = randomUUID();
  });
  afterEach(async () => {
    // Delete only records owned by this case; child rows cascade.
    if (prisma && studentId) {
      await prisma.m04EventOutbox.deleteMany({
        where: { OR: [{ actorId: studentId }, { recipientId: studentId }] },
      });
    }
    if (prisma && studentId) await prisma.application.deleteMany({ where: { studentId } });
    if (prisma && studentId) {
      const sanctions = await prisma.sanction.findMany({ where: { targetId: studentId }, select: { id: true } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: sanctions.map(s => s.id) } } });
      await prisma.sanction.deleteMany({ where: { targetId: studentId } });
    }
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({ where: { id: actorId } });
      await prisma.$disconnect();
    }
  });

  function create() {
    const cvId = randomUUID();
    const cvSnapshot: CvSnapshotDto = {
      snapshotId: randomUUID(), originalCvId: cvId, studentId,
      fullName: 'M04 repository regression', email: 'm04@example.test',
      title: 'Submitted content', educations: [], experiences: [],
      skills: ['TypeScript'], projects: [], certifications: [],
      capturedAt: now.toISOString(),
    };
    return { input: { studentId, jobId, cvId, cvSnapshot, coverLetter: null } };
  }
  async function reviewing() {
    const application = await repository.createApplication(create().input);
    return repository.changeApplicationStatus({
      id: application.id, expected: S.SUBMITTED, next: S.REVIEWING, actorId,
    });
  }
  async function invited() {
    const application = await reviewing();
    const interview = await repository.createInterview({
      applicationId: application.id, actorId, scheduledAt,
      mode: 'ONLINE', locationOrLink: 'https://example.test/interview', message: null,
    });
    return { application, interview };
  }
  function expectSingleWinner(results: PromiseSettledResult<unknown>[]) {
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
  }

  function sanctionData() {
    return { id: randomUUID(), reportId: randomUUID(), targetId: studentId,
      targetType: SanctionTargetType.STUDENT, type: SanctionType.APPLICATION_LOCK,
      reason: 'Concurrency regression', startsAt: new Date(), endsAt: later, imposedBy: actorId };
  }

  async function assertUnlocked(transaction: Prisma.TransactionClient) {
    const state = await new SanctionQueryService(new PrismaSanctionRepository(prisma))
      .getApplicationLock(studentId, new Date(), transaction);
    if (state.locked) throw new M04WorkflowError('APPLICATION_LOCKED', state.until ?? undefined);
  }

  async function waitForAdvisoryWaiter() {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const rows = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
          AND objid = (hashtext(${studentId})::bigint & 4294967295)::oid`;
      if (Number(rows[0].count) > 0) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error('Expected a database advisory lock waiter');
  }

  it('blocks an application waiting behind an uncommitted sanction, without history or outbox', async () => {
    let release!: () => void;
    let acquired!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { acquired = resolve; });
    const activation = prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${studentId}))`;
      await tx.sanction.create({ data: sanctionData() });
      acquired();
      await gate;
    });
    await ready;
    const submission = repository.createApplication(create().input, [], assertUnlocked);
    const rejected = expect(submission).rejects.toMatchObject({ code: 'APPLICATION_LOCKED' });
    try { await waitForAdvisoryWaiter(); } finally { release(); }
    await activation;
    await rejected;
    expect(await prisma.application.count({ where: { studentId } })).toBe(0);
    expect(await prisma.applicationStatusHistory.count({ where: { actorId: studentId } })).toBe(0);
    expect(await prisma.m04EventOutbox.count({ where: { actorId: studentId } })).toBe(0);
  });

  it('serializes the real sanction writer behind an application that already owns the lock', async () => {
    let release!: () => void;
    let acquired!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { acquired = resolve; });
    const submission = repository.createApplication(create().input, [], async tx => {
      await assertUnlocked(tx);
      acquired();
      await gate;
    });
    await ready;
    const activation = new PrismaSanctionRepository(prisma).create(sanctionData());
    try { await waitForAdvisoryWaiter(); } finally { release(); }
    await submission;
    await activation;
    jobId = randomUUID();
    await expect(repository.createApplication(create().input, [], assertUnlocked))
      .rejects.toMatchObject({ code: 'APPLICATION_LOCKED' });
    expect(await prisma.application.count({ where: { studentId } })).toBe(1);
  });

  it('rechecks sanctions using a one-connection pool without nested connection acquisition', async () => {
    const url = new URL(process.env['DATABASE_URL']!);
    url.searchParams.set('connection_limit', '1');
    url.searchParams.set('pool_timeout', '5');
    const single = new PrismaService({ datasources: { db: { url: url.toString() } } });
    try {
      await single.$connect();
      const query = new SanctionQueryService(new PrismaSanctionRepository(single));
      await new PrismaM04Repository(single).createApplication(create().input, [], async tx => {
        expect(await query.getApplicationLock(studentId, new Date(), tx)).toEqual({ locked: false, until: null });
      });
    } finally { await single.$disconnect(); }
  });

  it('DB01 stores the submitted snapshot and initial history atomically', async () => {
    const { input } = create();
    const application = await repository.createApplication(input);
    input.cvSnapshot.title = 'Changed caller object';
    expect((await repository.getApplication(application.id))?.cvSnapshot.title).toBe('Submitted content');
    expect(await prisma.applicationStatusHistory.findMany({ where: { applicationId: application.id } }))
      .toEqual([expect.objectContaining({ actorId: studentId, fromStatus: null, toStatus: S.SUBMITTED })]);
  });

  it('DB02 concurrent duplicate submissions create one application and one initial history', async () => {
    const { input } = create();
    const results = await Promise.allSettled([
      repository.createApplication(input), repository.createApplication(input),
    ]);
    expectSingleWinner(results);
    const rejected = results.find(r => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: 'DUPLICATE_APPLICATION' });
    expect(await prisma.application.count({ where: { studentId, jobId } })).toBe(1);
    expect(await prisma.applicationStatusHistory.count({ where: { application: { studentId } } })).toBe(1);
  });

  it('DB02b concurrent submissions at the quota boundary persist exactly five active applications', async () => {
    for (let index = 0; index < 4; index += 1) {
      jobId = randomUUID();
      await repository.createApplication(create().input);
    }
    jobId = randomUUID();
    const first = create().input;
    jobId = randomUUID();
    const second = create().input;

    expectSingleWinner(await Promise.allSettled([
      repository.createApplication(first), repository.createApplication(second),
    ]));
    expect(await prisma.application.count({
      where: { studentId, status: { in: [S.SUBMITTED, S.REVIEWING, S.INTERVIEW_SCHEDULED] } },
    })).toBe(5);
    expect(await prisma.applicationStatusHistory.count({ where: { application: { studentId } } })).toBe(5);
  });

  it('DB03 stale status writes roll back without adding history', async () => {
    const application = await reviewing();
    await expect(repository.changeApplicationStatus({
      id: application.id, expected: S.SUBMITTED, next: S.WITHDRAWN, actorId: studentId,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getApplication(application.id))?.status).toBe(S.REVIEWING);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(2);
  });

  it('DB04 concurrent invitations create one interview and one transition', async () => {
    const application = await reviewing();
    const input = { applicationId: application.id, actorId, scheduledAt,
      mode: 'ONLINE' as const, locationOrLink: 'https://example.test/interview', message: null };
    expectSingleWinner(await Promise.allSettled([
      repository.createInterview(input), repository.createInterview(input),
    ]));
    expect((await repository.getApplication(application.id))?.status).toBe(S.INTERVIEW_SCHEDULED);
    expect(await prisma.interview.count({ where: { applicationId: application.id } })).toBe(1);
    expect(await prisma.applicationStatusHistory.count({
      where: { applicationId: application.id, toStatus: S.INTERVIEW_SCHEDULED },
    })).toBe(1);
  });

  it('DB05 concurrent confirmations persist one response', async () => {
    const { interview } = await invited();
    expectSingleWinner(await Promise.allSettled([
      repository.confirmInterview(interview.id, now), repository.confirmInterview(interview.id, now),
    ]));
    expect((await repository.getInterview(interview.id))?.confirmedAt).toEqual(now);
  });

  it('DB06 concurrent change requests persist only one request', async () => {
    const { interview } = await invited();
    const input = { interviewId: interview.id, proposedAt: later, message: 'Please reschedule' };
    expectSingleWinner(await Promise.allSettled([
      repository.createChangeRequest(input), repository.createChangeRequest(input),
    ]));
    expect(await prisma.interviewChangeRequest.count({ where: { interviewId: interview.id } })).toBe(1);
  });

  it('DB07 approval updates the schedule once; a repeated decision cannot overwrite it', async () => {
    const { interview } = await invited();
    await repository.createChangeRequest({ interviewId: interview.id, proposedAt: later, message: null });
    await repository.decideChangeRequest({ interviewId: interview.id, decision: 'APPROVED', decidedBy: actorId, at: now });
    await expect(repository.decideChangeRequest({
      interviewId: interview.id, decision: 'REJECTED', decidedBy: actorId, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getInterview(interview.id))?.scheduledAt).toEqual(later);
    expect((await repository.getChangeRequest(interview.id))?.decision).toBe('APPROVED');
  });

  it('DB08 rejection keeps the original schedule and prevents a later approval', async () => {
    const { interview } = await invited();
    await repository.createChangeRequest({ interviewId: interview.id, proposedAt: later, message: null });
    await repository.decideChangeRequest({ interviewId: interview.id, decision: 'REJECTED', decidedBy: actorId, at: now });
    await expect(repository.decideChangeRequest({
      interviewId: interview.id, decision: 'APPROVED', decidedBy: actorId, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getInterview(interview.id))?.scheduledAt).toEqual(scheduledAt);
  });

  it('DB09 rejects premature results without changing application or history', async () => {
    const { application, interview } = await invited();
    await expect(repository.recordInterviewResult({
      interviewId: interview.id, result: 'ACCEPTED', actorId, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getApplication(application.id))?.status).toBe(S.INTERVIEW_SCHEDULED);
    expect((await repository.getInterview(interview.id))?.result).toBeNull();
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(3);
  });

  it('DB10 competing final results persist one consistent result and history', async () => {
    const { application, interview } = await invited();
    expectSingleWinner(await Promise.allSettled([
      repository.recordInterviewResult({ interviewId: interview.id, result: 'ACCEPTED', actorId, at: afterInterview }),
      repository.recordInterviewResult({ interviewId: interview.id, result: 'REJECTED', actorId, at: afterInterview, reason: 'Not selected' }),
    ]));
    const stored = await repository.getApplication(application.id);
    expect((await repository.getInterview(interview.id))?.result).toBe(stored?.status);
    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: application.id, fromStatus: S.INTERVIEW_SCHEDULED },
    });
    expect(history).toHaveLength(1);
    expect(history[0].toStatus).toBe(stored?.status);
    if (stored?.status === S.REJECTED) {
      expect(stored.rejectionReason).toBe('Not selected');
      expect(history[0].reason).toBe('Not selected');
    }
  });

  it('DB12 rejects a stale change request after a final result without persisting a request or event', async () => {
    const { interview } = await invited();
    await repository.recordInterviewResult({ interviewId: interview.id, result: 'ACCEPTED', actorId, at: afterInterview });
    await expect(repository.createChangeRequest({ interviewId: interview.id, proposedAt: later, message: null }, [{
      eventType: NotificationEventType.INTERVIEW_RESCHEDULE_REQUESTED, entityType: 'INTERVIEW_CHANGE_REQUEST',
      actorId: studentId, recipientId: studentId, payload: { proposedAt: later.toISOString() },
    }])).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect(await repository.getChangeRequest(interview.id)).toBeNull();
    expect(await prisma.m04EventOutbox.count({ where: { actorId: studentId } })).toBe(0);
  });

  it('DB13 rejects a stale reschedule decision after a final result and preserves PENDING', async () => {
    const { interview } = await invited();
    await repository.createChangeRequest({ interviewId: interview.id, proposedAt: later, message: null });
    await repository.recordInterviewResult({ interviewId: interview.id, result: 'ACCEPTED', actorId, at: afterInterview });
    await expect(repository.decideChangeRequest({
      interviewId: interview.id, decision: 'APPROVED', decidedBy: actorId, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getChangeRequest(interview.id))?.decision).toBe('PENDING');
    expect((await repository.getInterview(interview.id))?.scheduledAt).toEqual(scheduledAt);
  });

  it.each(['APPROVED', 'REJECTED'] as const)('DB14 rejects %s when the original schedule expired before persistence', async decision => {
    const { interview } = await invited();
    await repository.createChangeRequest({ interviewId: interview.id, proposedAt: later, message: null });
    await expect(repository.decideChangeRequest({
      interviewId: interview.id, decision, decidedBy: actorId, at: scheduledAt,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getChangeRequest(interview.id))?.decision).toBe('PENDING');
  });

  it('DB15 rechecks the original schedule when persisting a change request', async () => {
    const { interview } = await invited();
    await prisma.interview.update({ where: { id: interview.id }, data: { scheduledAt: new Date(Date.now() - 60_000) } });
    await expect(repository.createChangeRequest({ interviewId: interview.id, proposedAt: later, message: null }))
      .rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect(await repository.getChangeRequest(interview.id)).toBeNull();
  });

  it('DB16 rechecks a rescheduled interview after waiting for a concurrent transaction', async () => {
    const { application, interview } = await invited();
    const future = new Date('2035-01-05T00:00:00Z');
    let release!: () => void;
    let acquired!: (pid: number) => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<number>(resolve => { acquired = resolve; });
    const reschedule = prisma.$transaction(async tx => {
      await tx.application.update({ where: { id: application.id }, data: { status: 'INTERVIEW_SCHEDULED' } });
      await tx.interview.update({ where: { id: interview.id }, data: { scheduledAt: future } });
      const [connection] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
      acquired(connection.pid);
      await gate;
    }, { timeout: 10000 });
    const blockerPid = await ready;
    const result = repository.recordInterviewResult({ interviewId: interview.id, result: 'ACCEPTED', actorId, at: afterInterview });
    const assertion = expect(result).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    try {
      const deadline = Date.now() + 3000;
      let blocked = false;
      while (Date.now() < deadline) {
        const [row] = await prisma.$queryRaw<Array<{ blocked: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE ${blockerPid} = ANY(pg_blocking_pids(pid))) AS blocked`;
        if (row.blocked) { blocked = true; break; }
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      expect(blocked).toBe(true);
    } finally { release(); }
    await reschedule;
    await assertion;
    expect((await repository.getApplication(application.id))?.status).toBe(S.INTERVIEW_SCHEDULED);
    expect((await repository.getInterview(interview.id))?.result).toBeNull();
    expect((await repository.getInterview(interview.id))?.scheduledAt).toEqual(future);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(3);
  });

  it('DB11 stores mixed result-event entity IDs with the same business transaction', async () => {
    const { application, interview } = await invited();
    await repository.recordInterviewResult(
      { interviewId: interview.id, result: 'ACCEPTED', actorId: studentId, at: afterInterview },
      [
        {
          eventType: NotificationEventType.INTERVIEW_RESULT_RECORDED,
          entityType: 'INTERVIEW', actorId: studentId, recipientId: studentId, payload: { result: 'ACCEPTED' },
        },
        {
          eventType: NotificationEventType.APPLICATION_STATUS_CHANGED,
          entityType: 'APPLICATION', actorId: studentId, recipientId: studentId, payload: { status: 'ACCEPTED' },
        },
        {
          eventType: 'JOB_CLOSE_SUGGESTED', entityType: 'APPLICATION',
          actorId: studentId, recipientId: studentId, payload: { jobId, targetCount: 1 },
        },
      ],
    );

    const events = await prisma.m04EventOutbox.findMany({ where: { actorId: studentId } });
    expect(events).toHaveLength(3);
    expect(events.find((event) => event.entityType === 'INTERVIEW')?.entityId).toBe(interview.id);
    expect(events.filter((event) => event.entityType === 'APPLICATION'))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ entityId: application.id }),
        expect.objectContaining({ entityId: application.id }),
      ]));
  });
});
