import { Injectable } from '@nestjs/common';
import { Application, ApplicationStatusHistory, Interview, InterviewChangeRequest, Prisma } from '@prisma/client';
import { calculateMatching, CapturedMatchingInput, unavailableMatching } from '../domain/cv-jd-matching';
import { MatchingResultDto, CvSnapshotDto } from '@campusjob/contracts';
import { PrismaService } from '../../../shared/database/prisma.service';
import { ApplicationStatus } from '../domain/application-state';
import {
  ApplicationHistoryRecord, ApplicationRecord, ChangeRequestRecord, InterviewRecord, InterviewViewRecord,
  M04EventDraft, M04Repository, M04WorkflowError,
} from '../application/m04-ports';

function deadline(created: Date) {
  const seconds = Number(process.env.M04_CV_WINDOW_SECONDS ?? 900);
  return new Date(created.getTime() + (Number.isInteger(seconds) && seconds >= 0 && seconds <= 900 ? seconds : 900) * 1000);
}

@Injectable()
export class PrismaM04Repository implements M04Repository {
  constructor(private readonly prisma: PrismaService) {}

  async createApplication(input: {
    studentId: string; jobId: string; cvId: string; cvSnapshot: CvSnapshotDto; coverLetter: string | null; matchingInput?: CapturedMatchingInput;
  }, events: readonly M04EventDraft[] = [], assertAllowed?: (transaction: Prisma.TransactionClient) => Promise<void>): Promise<ApplicationRecord> {
    const matchingResult = input.matchingInput ? calculateMatching(input.matchingInput) : undefined;
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        // M05 activation uses the same User.id key; recheck on this connection before writing.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.studentId}))`;
        await assertAllowed?.(tx);

        const activeCount = await tx.application.count({
          where: {
            studentId: input.studentId,
            status: { in: ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'] },
          },
        });
        if (activeCount >= 5) {
          throw new M04WorkflowError('QUOTA_EXCEEDED');
        }

        const application = await tx.application.create({ data: {
          studentId: input.studentId, jobId: input.jobId, cvId: input.cvId,
          cvSnapshot: input.cvSnapshot as unknown as Prisma.InputJsonValue,
          coverLetter: input.coverLetter,
          ...(input.matchingInput ? { matching: { create: {
            input: input.matchingInput as unknown as Prisma.InputJsonValue,
            result: matchingResult as unknown as Prisma.InputJsonValue,
            state: matchingResult!.calculationStatus,
          } } } : {}),
        }, include: { matching: { select: { result: true } } } });
        await tx.applicationStatusHistory.create({ data: {
          applicationId: application.id, actorId: input.studentId, toStatus: 'SUBMITTED',
        } });
        await this.enqueueEvents(tx, events, application.id, { applicationId: application.id });
        return application;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      return this.application(row);
    } catch (error) {
      if (this.isUnique(error)) throw new M04WorkflowError('DUPLICATE_APPLICATION');
      throw error;
    }
  }

  async getApplication(id: string): Promise<ApplicationRecord | null> {
    const row = await this.prisma.application.findUnique({ where: { id }, include: { matching: { select: { result: true } } } });
    return row ? (await this.withJobContext([this.application(row)]))[0] : null;
  }

  async getApplicationHistory(id: string): Promise<ApplicationHistoryRecord[]> {
    const rows = await this.prisma.applicationStatusHistory.findMany({
      where: { applicationId: id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => this.history(row));
  }

  async listStudentApplications(studentId: string): Promise<ApplicationRecord[]> {
    const rows = await this.prisma.application.findMany({ where: { studentId }, orderBy: { createdAt: 'desc' }, include: { cvRevision: { select: { replacedAt: true } }, matching: { select: { result: true } } } });
    return this.withJobContext(rows.map((row) => this.application(row)));
  }

  async listJobApplications(jobId: string): Promise<ApplicationRecord[]> {
    const rows = await this.prisma.application.findMany({ where: { jobId }, orderBy: { createdAt: 'asc' }, include: { matching: { select: { result: true } } } });
    return this.withJobContext(rows.map((row) => this.application(row)));
  }

  async changeApplicationStatus(input: {
    id: string; expected: ApplicationStatus; next: ApplicationStatus; actorId: string; reason?: string;
  }, events: readonly M04EventDraft[] = []): Promise<ApplicationRecord> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.application.updateMany({
        where: { id: input.id, status: input.expected },
        data: { status: input.next, ...(input.reason ? { rejectionReason: input.reason } : {}) },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      await tx.applicationStatusHistory.create({ data: {
        applicationId: input.id, actorId: input.actorId, fromStatus: input.expected,
        toStatus: input.next, reason: input.reason,
      } });
      await this.enqueueEvents(tx, events, input.id, { applicationId: input.id });
      const row = await tx.application.findUniqueOrThrow({ where: { id: input.id }, include: { matching: { select: { result: true } } } });
      return this.application(row);
    });
  }

  async createInterview(input: {
    applicationId: string; actorId: string; scheduledAt: Date; mode: 'ONSITE' | 'ONLINE';
    locationOrLink: string; message: string | null;
  }, events: readonly M04EventDraft[] = []): Promise<InterviewRecord> {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.application.updateMany({
        where: { id: input.applicationId, status: 'REVIEWING' },
        data: { status: 'INTERVIEW_SCHEDULED' },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const interview = await tx.interview.create({ data: {
        applicationId: input.applicationId, scheduledAt: input.scheduledAt,
        mode: input.mode, locationOrLink: input.locationOrLink, message: input.message,
      } });
      await tx.applicationStatusHistory.create({ data: {
        applicationId: input.applicationId, actorId: input.actorId,
        fromStatus: 'REVIEWING', toStatus: 'INTERVIEW_SCHEDULED',
      } });
      await this.enqueueEvents(tx, events, interview.id, {
        applicationId: input.applicationId, interviewId: interview.id,
      });
      return this.interview(interview);
    });
  }

  async getInterview(id: string): Promise<InterviewRecord | null> {
    const row = await this.prisma.interview.findUnique({ where: { id } });
    return row ? this.interview(row) : null;
  }

  async listStudentInterviews(studentId: string): Promise<InterviewRecord[]> {
    const rows = await this.prisma.interview.findMany({
      where: { application: { studentId } }, orderBy: { scheduledAt: 'asc' },
    });
    return rows.map((row) => this.interview(row));
  }

  async listStudentInterviewViews(studentId: string): Promise<InterviewViewRecord[]> {
    const rows = await this.prisma.interview.findMany({
      where: { application: { studentId } },
      include: { application: true, changeRequest: true },
      orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    });
    const applications = await this.withJobContext(rows.map((row) => this.interviewView(row).application));
    return rows.map((row, index) => ({ ...this.interviewView(row), application: applications[index] }));
  }

  async listJobInterviewViews(jobId: string): Promise<InterviewViewRecord[]> {
    const rows = await this.prisma.interview.findMany({
      where: { application: { jobId } },
      include: { application: true, changeRequest: true },
      orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    });
    const applications = await this.withJobContext(rows.map((row) => this.interviewView(row).application));
    return rows.map((row, index) => ({ ...this.interviewView(row), application: applications[index] }));
  }

  async declineInvitation(id: string, actorId: string, events: readonly M04EventDraft[]) {
    await this.prisma.$transaction(async tx => {
      const invitation = await this.lockActiveInterview(tx, id);
      const applicationId = invitation.applicationId;
      if (invitation.confirmedAt || invitation.scheduledAt.getTime() <= Date.now() ||
          await tx.interviewChangeRequest.count({ where: { interviewId: id, decision: 'PENDING' } })) {
        throw new M04WorkflowError('INVALID_STATE');
      }
      const changed = await tx.application.updateMany({
        where: { id: applicationId, studentId: actorId, status: 'INTERVIEW_SCHEDULED' },
        data: { status: 'WITHDRAWN' },
      });
      if (!changed.count) throw new M04WorkflowError('CONCURRENT_CHANGE');
      await tx.applicationStatusHistory.create({ data: { applicationId, actorId,
        fromStatus: 'INTERVIEW_SCHEDULED', toStatus: 'WITHDRAWN', reason: 'Ứng viên từ chối lời mời phỏng vấn' } });
      await this.enqueueEvents(tx, events, applicationId, { applicationId, interviewId: id });
    });
  }

  async replaceCv(id: string, actorId: string, snapshot: CvSnapshotDto, input: CapturedMatchingInput,
    check: (tx: Prisma.TransactionClient) => Promise<void>) {
    await this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actorId}))`;
      await check(tx);
      await tx.$queryRaw`SELECT id FROM "Application" WHERE id = ${id} FOR UPDATE`;
      const app = await tx.application.findUnique({ where: { id }, include: { matching: true, cvRevision: true } });
      if (!app || app.studentId !== actorId || app.status !== 'SUBMITTED' || app.cvRevision ||
          !app.matching || Date.now() >= deadline(app.createdAt).getTime()) throw new M04WorkflowError('INVALID_STATE');
      const original = app.matching.input as unknown as CapturedMatchingInput;
      const updated = { ...original, snapshotId: input.snapshotId, cvText: input.cvText, cvVersion: input.cvVersion };
      const result = calculateMatching(updated);
      await tx.applicationCvRevision.create({ data: { applicationId: id, previousCvId: app.cvId,
        previousSnapshot: app.cvSnapshot as Prisma.InputJsonValue } });
      await tx.application.update({ where: { id }, data: { cvId: snapshot.originalCvId,
        cvSnapshot: snapshot as unknown as Prisma.InputJsonValue } });
      await tx.applicationMatch.delete({ where: { applicationId: id } });
      await tx.applicationMatch.create({ data: { applicationId: id, input: updated as unknown as Prisma.InputJsonValue,
        result: result as unknown as Prisma.InputJsonValue, state: result.calculationStatus } });
    });
  }

  async confirmInterview(id: string, at: Date, events: readonly M04EventDraft[] = []): Promise<InterviewRecord> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveInterview(tx, id);
      const checkedAt = new Date(Math.max(at.getTime(), Date.now()));
      const changed = await tx.interview.updateMany({
        where: { id, confirmedAt: null, result: null, scheduledAt: { gt: checkedAt }, application: { status: 'INTERVIEW_SCHEDULED' } },
        data: { confirmedAt: at },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const row = await tx.interview.findUniqueOrThrow({ where: { id } });
      await this.enqueueEvents(tx, events, id, { applicationId: row.applicationId, interviewId: id });
      return this.interview(row);
    });
  }

  async getChangeRequest(interviewId: string): Promise<ChangeRequestRecord | null> {
    const row = await this.prisma.interviewChangeRequest.findUnique({ where: { interviewId } });
    return row ? this.changeRequest(row) : null;
  }

  async createChangeRequest(input: {
    interviewId: string; proposedAt: Date; message: string | null;
  }, events: readonly M04EventDraft[] = []): Promise<ChangeRequestRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const interview = await this.lockActiveInterview(tx, input.interviewId);
        const now = Date.now();
        if (interview.scheduledAt.getTime() <= now || input.proposedAt.getTime() <= now) {
          throw new M04WorkflowError('CONCURRENT_CHANGE');
        }
        const row = await tx.interviewChangeRequest.create({ data: input });
        await this.enqueueEvents(tx, events, row.id, {
          applicationId: interview.applicationId, interviewId: input.interviewId,
          changeRequestId: row.id,
        });
        return this.changeRequest(row);
      });
    } catch (error) {
      if (this.isUnique(error)) throw new M04WorkflowError('CONCURRENT_CHANGE');
      throw error;
    }
  }

  async decideChangeRequest(input: {
    interviewId: string; decision: 'APPROVED' | 'REJECTED'; decidedBy: string; at: Date;
  }, events: readonly M04EventDraft[] = []): Promise<ChangeRequestRecord> {
    return this.prisma.$transaction(async (tx) => {
      const interview = await this.lockActiveInterview(tx, input.interviewId);
      const checkedAt = Math.max(input.at.getTime(), Date.now());
      if (interview.scheduledAt.getTime() <= checkedAt) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const current = await tx.interviewChangeRequest.findUnique({ where: { interviewId: input.interviewId } });
      if (!current || current.decision !== 'PENDING') throw new M04WorkflowError('CONCURRENT_CHANGE');
      if (input.decision === 'APPROVED' && current.proposedAt.getTime() <= checkedAt) {
        throw new M04WorkflowError('INVALID_STATE');
      }
      const changed = await tx.interviewChangeRequest.updateMany({
        where: { id: current.id, decision: 'PENDING' },
        data: { decision: input.decision, decidedBy: input.decidedBy, decidedAt: input.at },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      if (input.decision === 'APPROVED') {
        await tx.interview.update({ where: { id: input.interviewId }, data: { scheduledAt: current.proposedAt } });
      }
      await this.enqueueEvents(tx, events, current.id, {
        applicationId: interview.applicationId, interviewId: input.interviewId,
        changeRequestId: current.id,
      });
      return this.changeRequest(await tx.interviewChangeRequest.findUniqueOrThrow({ where: { id: current.id } }));
    });
  }

  async recordInterviewResult(input: {
    interviewId: string; result: 'ACCEPTED' | 'REJECTED'; actorId: string; at: Date; reason?: string;
  }, events: readonly M04EventDraft[] = []): Promise<InterviewRecord> {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.lockActiveInterview(tx, input.interviewId);
      if (current.scheduledAt.getTime() > input.at.getTime()) {
        throw new M04WorkflowError('CONCURRENT_CHANGE');
      }
      const changed = await tx.application.updateMany({
        where: { id: current.applicationId, status: 'INTERVIEW_SCHEDULED' },
        data: { status: input.result, ...(input.reason ? { rejectionReason: input.reason } : {}) },
      });
      if (changed.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      const result = await tx.interview.updateMany({
        where: { id: input.interviewId, result: null }, data: { result: input.result, resultAt: input.at },
      });
      if (result.count !== 1) throw new M04WorkflowError('CONCURRENT_CHANGE');
      await tx.applicationStatusHistory.create({ data: {
        applicationId: current.applicationId, actorId: input.actorId,
        fromStatus: 'INTERVIEW_SCHEDULED', toStatus: input.result, reason: input.reason,
      } });
      await this.enqueueEvents(tx, events, input.interviewId, {
        applicationId: current.applicationId, interviewId: input.interviewId,
      });
      return this.interview(await tx.interview.findUniqueOrThrow({ where: { id: input.interviewId } }));
    });
  }

  private async lockActiveInterview(tx: Prisma.TransactionClient, id: string): Promise<Interview> {
    // All interview writes lock the parent first; reread after waiting to reject stale service checks.
    await tx.$queryRaw`SELECT id FROM "Application"
      WHERE id = (SELECT "applicationId" FROM "Interview" WHERE id = ${id}) FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Interview" WHERE id = ${id} FOR UPDATE`;
    const row = await tx.interview.findUnique({ where: { id }, include: { application: true } });
    if (!row || row.result || row.application.status !== 'INTERVIEW_SCHEDULED') {
      throw new M04WorkflowError('CONCURRENT_CHANGE');
    }
    return row;
  }

  private isUnique(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private async enqueueEvents(
    tx: Prisma.TransactionClient,
    events: readonly M04EventDraft[],
    entityId: string,
    entityIds: Readonly<Record<string, string>>,
  ): Promise<void> {
    for (const event of events) {
      const eventEntityId = event.entityType === 'APPLICATION'
        ? entityIds['applicationId'] ?? entityId
        : event.entityType === 'INTERVIEW'
          ? entityIds['interviewId'] ?? entityId
          : entityIds['changeRequestId'] ?? entityId;
      const payload: Record<string, unknown> = { ...event.payload, ...entityIds,
        actorId: event.actorId, recipientId: event.recipientId };
      if (event.eventType === 'JOB_CLOSE_SUGGESTED') {
        const jobId = payload['jobId'];
        if (typeof jobId !== 'string') throw new TypeError('JOB_CLOSE_SUGGESTED requires jobId.');
        payload['acceptedCount'] = await tx.application.count({
          where: { jobId, status: ApplicationStatus.ACCEPTED },
        });
      }
      const occurrence = event.payload['status'] ?? event.payload['result'] ??
        event.payload['proposedAt'] ?? event.payload['scheduledAt'] ?? 'once';
      const dedupeKey = `${event.eventType}:${eventEntityId}:${event.recipientId}:${String(occurrence)}`;
      await tx.m04EventOutbox.create({ data: {
        eventType: event.eventType,
        entityType: event.entityType,
        entityId: eventEntityId,
        actorId: event.actorId,
        recipientId: event.recipientId,
        payload: payload as Prisma.InputJsonValue,
        dedupeKey,
      } });
    }
  }

  private async withJobContext<T extends { jobId: string }>(items: T[]) {
    if (!items.length) return [];
    // Historical applications must remain readable when a job is no longer public.
    const jobs = await this.prisma.jobPosting.findMany({
      where: { id: { in: [...new Set(items.map((item) => item.jobId))] } },
      select: { id: true, title: true, company: { select: { name: true } } },
    });
    const byId = new Map(jobs.map((job) => [job.id, job]));
    return items.map((item) => ({ ...item,
      jobTitle: byId.get(item.jobId)?.title ?? null,
      companyName: byId.get(item.jobId)?.company.name ?? null,
    }));
  }

  private application(row: Application & { cvRevision?: { replacedAt: Date } | null; matching?: { result: Prisma.JsonValue } | null }): ApplicationRecord {
    return {
      id: row.id, studentId: row.studentId, jobId: row.jobId, cvId: row.cvId,
      replaceUntil: row.status === 'SUBMITTED' && row.cvRevision === null ? deadline(row.createdAt) : null,
      cvSnapshot: row.cvSnapshot as unknown as CvSnapshotDto,
      matchingScore: row.matching?.result as unknown as MatchingResultDto ?? unavailableMatching('INPUT_NOT_CAPTURED'),
      coverLetter: row.coverLetter, status: row.status as ApplicationStatus,
      rejectionReason: row.rejectionReason, createdAt: row.createdAt,
    };
  }

  private history(row: ApplicationStatusHistory): ApplicationHistoryRecord {
    return {
      id: row.id, actorId: row.actorId,
      fromStatus: row.fromStatus as ApplicationStatus | null,
      toStatus: row.toStatus as ApplicationStatus,
      reason: row.reason, createdAt: row.createdAt,
    };
  }

  private interview(row: Interview): InterviewRecord {
    return {
      id: row.id, applicationId: row.applicationId, scheduledAt: row.scheduledAt,
      mode: row.mode, locationOrLink: row.locationOrLink, message: row.message,
      confirmedAt: row.confirmedAt, result: row.result,
    };
  }

  private changeRequest(row: InterviewChangeRequest): ChangeRequestRecord {
    return {
      id: row.id, interviewId: row.interviewId, proposedAt: row.proposedAt,
      message: row.message, decision: row.decision,
    };
  }

  private interviewView(row: Interview & {
    application: Application;
    changeRequest: InterviewChangeRequest | null;
  }): InterviewViewRecord {
    const application = this.application(row.application);
    return {
      interview: this.interview(row),
      application: {
        id: application.id,
        studentId: application.studentId,
        jobId: application.jobId,
        status: application.status,
        cvSnapshot: application.cvSnapshot,
      },
      changeRequest: row.changeRequest ? this.changeRequest(row.changeRequest) : null,
    };
  }
}
