import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { NotificationEventType, UserRole } from '@campusjob/contracts';
import {
  CvSnapshotSource, JobAccessSource, M04EventDispatcher, M04EventDraft, M04Repository,
  M04WorkflowError, ApplicationRecord, InterviewRecord,
} from './m04-ports';
import { ApplicationStatus, nextApplicationStatus } from '../domain/application-state';
import { ApplicationSubmissionPolicyError, assertCanSubmitApplication } from '../domain/application-submission-policy';
import { InterviewMode, assertCanDecideReschedule, assertCanRecordInterviewResult, assertCanRequestReschedule, assertValidInterviewSchedule } from '../../interviews/domain/interview-rules';
import { calculateMatching, captureMatchingInput, unavailableMatching } from '../domain/cv-jd-matching';
import { ISanctionQuery } from '../../sanctions/application/ports/sanction-query.port';

/** M04 workflow. CV and Job decisions stay with the owning modules via ports. */
export class M04Workflow {
  private readonly logger = new Logger(M04Workflow.name);

  constructor(
    private readonly repository: M04Repository,
    private readonly cvs: CvSnapshotSource,
    private readonly jobs: JobAccessSource,
    private readonly now: () => Date = () => new Date(),
    private readonly events: M04EventDispatcher = { dispatchPending: async () => undefined },
    private readonly sanctions?: ISanctionQuery,
  ) {}

  async submit(studentId: string, jobId: string, cvId: string, coverLetter?: string): Promise<ApplicationRecord> {
    await this.assertApplicationUnlocked(studentId);
    await this.jobs.assertAcceptingApplications(jobId);
    const job = await this.jobs.getApplicationContext(jobId);
    const cvSnapshot = await this.cvs.getOwnedSnapshot(studentId, cvId);
    if (cvSnapshot.studentId !== studentId || cvSnapshot.originalCvId !== cvId) {
      throw new M04WorkflowError('FORBIDDEN');
    }
    const priorApplications = await this.repository.listStudentApplications(studentId);
    try {
      assertCanSubmitApplication(
        jobId,
        priorApplications.map((app) => ({ jobId: app.jobId, status: app.status })),
      );
    } catch (error) {
      if (error instanceof ApplicationSubmissionPolicyError) {
        if (error.code === 'APPLICATION_QUOTA_EXCEEDED') {
          throw new M04WorkflowError('QUOTA_EXCEEDED');
        }
        if (error.code === 'APPLICATION_ALREADY_EXISTS_FOR_JOB') {
          throw new M04WorkflowError('DUPLICATE_APPLICATION');
        }
      }
      throw error;
    }
    const application = await this.repository.createApplication({
      studentId, jobId, cvId, cvSnapshot, coverLetter: coverLetter?.trim() || null,
      matchingInput: captureMatchingInput(cvSnapshot, job),
    }, job.managerUserIds.map((recipientId) => this.event(
      NotificationEventType.APPLICATION_SUBMITTED, 'APPLICATION', studentId, recipientId,
      { jobId, jobTitle: job.title, companyId: job.companyId, companyName: job.companyName, studentName: cvSnapshot.fullName },
    )), (transaction) => this.assertApplicationUnlocked(studentId, transaction));
    await this.dispatchEvents();
    return application;
  }

  private async assertApplicationUnlocked(studentId: string, transaction?: Prisma.TransactionClient): Promise<void> {
    if (!this.sanctions) throw new ServiceUnavailableException('Application lock service is unavailable.');
    const lock = await this.sanctions.getApplicationLock(studentId, this.now(), transaction);
    if (lock.locked) throw new M04WorkflowError('APPLICATION_LOCKED', lock.until ?? undefined);
  }

  listMine(studentId: string): Promise<ApplicationRecord[]> {
    return this.repository.listStudentApplications(studentId);
  }

  async getMine(studentId: string, id: string): Promise<ApplicationRecord> {
    const application = await this.requireApplication(id);
    if (application.studentId !== studentId) throw new M04WorkflowError('NOT_FOUND');
    return application;
  }

  async getMineDetail(studentId: string, id: string) {
    const application = await this.getMine(studentId, id);
    return { ...application, history: await this.repository.getApplicationHistory(id) };
  }

  async declineInvitation(studentId: string, id: string) {
    const { application } = await this.getMyInterview(studentId, id);
    const job = await this.jobs.getApplicationContext(application.jobId);
    await this.repository.declineInvitation(id, studentId, job.managerUserIds.map(recipient =>
      this.statusEvent(application, job.title, studentId, recipient, ApplicationStatus.WITHDRAWN, 'Ứng viên từ chối lời mời phỏng vấn')));
    await this.dispatchEvents();
    return { status: ApplicationStatus.WITHDRAWN };
  }

  async replaceCv(studentId: string, id: string, cvId: string) {
    const app = await this.getMine(studentId, id);
    if (app.status !== ApplicationStatus.SUBMITTED) throw new M04WorkflowError('INVALID_STATE');
    const snapshot = await this.cvs.getOwnedSnapshot(studentId, cvId);
    if (snapshot.studentId !== studentId || snapshot.originalCvId !== cvId) throw new M04WorkflowError('FORBIDDEN');
    const input = captureMatchingInput(snapshot, await this.jobs.getApplicationContext(app.jobId));
    if (!input) throw new M04WorkflowError('INVALID_STATE');
    await this.repository.replaceCv(id, studentId, snapshot, input, tx => this.assertApplicationUnlocked(studentId, tx));
    return this.getMine(studentId, id);
  }

  async withdraw(studentId: string, id: string): Promise<ApplicationRecord> {
    const application = await this.getMine(studentId, id);
    const job = await this.jobs.getApplicationContext(application.jobId);
    const next = nextApplicationStatus(application.status, 'WITHDRAW', UserRole.STUDENT);
    const changed = await this.repository.changeApplicationStatus(
      { id, expected: application.status, next, actorId: studentId },
      job.managerUserIds.map((recipientId) => this.statusEvent(application, job.title, studentId, recipientId, next)),
    );
    await this.dispatchEvents();
    return changed;
  }

  async listCandidates(
    employerId: string,
    jobId: string,
    query: { sort?: 'asc' | 'desc'; sortBy?: 'submittedAt' | 'matchingScore'; page?: number; pageSize?: number } = {},
  ) {
    await this.jobs.assertManagedBy(jobId, employerId);
    const applications = await this.repository.listJobApplications(jobId);
    const sort = query.sort ?? 'asc';
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const ordered = applications.sort((a, b) => {
      if (query.sortBy === 'matchingScore') return compareMatchingApplications(a, b);
      const time = a.createdAt.getTime() - b.createdAt.getTime();
      const stable = time === 0 ? a.id.localeCompare(b.id) : time;
      return sort === 'asc' ? stable : -stable;
    });
    const data = ordered.slice((page - 1) * pageSize, page * pageSize).map(application => ({
      ...application, matchingScore: application.matchingScore ?? unavailableMatching('INPUT_NOT_CAPTURED'),
    }));
    return { data, meta: { page, pageSize, total: ordered.length, totalPages: Math.ceil(ordered.length / pageSize) } };
  }

  async getCandidate(employerId: string, id: string): Promise<ApplicationRecord> {
    const application = await this.requireApplication(id);
    await this.jobs.assertManagedBy(application.jobId, employerId);
    return application;
  }

  async getCandidateDetail(employerId: string, id: string) {
    const application = await this.getCandidate(employerId, id);
    return { ...application, history: await this.repository.getApplicationHistory(id),
      matchingScore: application.matchingScore ?? unavailableMatching('INPUT_NOT_CAPTURED') };
  }

  async previewMatching(studentId: string, jobId: string, cvId: string) {
    await this.jobs.assertAcceptingApplications(jobId);
    const job = await this.jobs.getApplicationContext(jobId);
    const cv = await this.cvs.getOwnedSnapshot(studentId, cvId);
    if (cv.studentId !== studentId || cv.originalCvId !== cvId) throw new M04WorkflowError('FORBIDDEN');
    const input = captureMatchingInput(cv, job);
    return input ? calculateMatching(input) : unavailableMatching('INPUT_NOT_CAPTURED');
  }

  async markViewed(employerId: string, id: string): Promise<ApplicationRecord> {
    const application = await this.getCandidate(employerId, id);
    const job = await this.jobs.getApplicationContext(application.jobId);
    const next = nextApplicationStatus(application.status, 'MARK_VIEWED', UserRole.EMPLOYER);
    const changed = await this.repository.changeApplicationStatus(
      { id, expected: application.status, next, actorId: employerId },
      [this.statusEvent(application, job.title, employerId, application.studentId, next)],
    );
    await this.dispatchEvents();
    return changed;
  }

  async reject(employerId: string, id: string, reason: string): Promise<ApplicationRecord> {
    if (!reason?.trim()) throw new M04WorkflowError('INVALID_INPUT');
    const application = await this.getCandidate(employerId, id);
    const job = await this.jobs.getApplicationContext(application.jobId);
    const next = nextApplicationStatus(application.status, 'REJECT', UserRole.EMPLOYER, reason.trim());
    const changed = await this.repository.changeApplicationStatus(
      { id, expected: application.status, next, actorId: employerId, reason: reason.trim() },
      [this.statusEvent(application, job.title, employerId, application.studentId, next, reason.trim())],
    );
    await this.dispatchEvents();
    return changed;
  }

  async invite(employerId: string, id: string, input: {
    scheduledAt: Date; mode: InterviewMode; locationOrLink: string; message?: string;
  }): Promise<InterviewRecord> {
    const application = await this.getCandidate(employerId, id);
    const job = await this.jobs.getApplicationContext(application.jobId);
    nextApplicationStatus(application.status, 'SCHEDULE_INTERVIEW', UserRole.EMPLOYER);
    assertValidInterviewSchedule(input.scheduledAt, input.mode, input.locationOrLink, this.now());
    const interview = await this.repository.createInterview({
      applicationId: id, actorId: employerId, scheduledAt: input.scheduledAt,
      mode: input.mode, locationOrLink: input.locationOrLink.trim(), message: input.message?.trim() || null,
    }, [this.event(
      NotificationEventType.INTERVIEW_INVITED, 'INTERVIEW', employerId, application.studentId,
      { jobId: application.jobId, jobTitle: job.title, companyId: job.companyId, companyName: job.companyName,
        scheduledAt: input.scheduledAt.toISOString(), mode: input.mode, locationOrLink: input.locationOrLink.trim() },
    )]);
    await this.dispatchEvents();
    return interview;
  }

  listMyInterviews(studentId: string) {
    return this.repository.listStudentInterviewViews(studentId);
  }

  async listEmployerInterviews(employerId: string, jobId: string) {
    await this.jobs.assertManagedBy(jobId, employerId);
    return this.repository.listJobInterviewViews(jobId);
  }

  async confirmInterview(studentId: string, interviewId: string): Promise<InterviewRecord> {
    const { interview, application } = await this.getMyInterview(studentId, interviewId);
    if (application.status !== ApplicationStatus.INTERVIEW_SCHEDULED || interview.confirmedAt || interview.result || interview.scheduledAt.getTime() <= this.now().getTime()) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const job = await this.jobs.getApplicationContext(application.jobId);
    const confirmed = await this.repository.confirmInterview(
      interviewId,
      this.now(),
      job.managerUserIds.map((recipientId) => this.event(
        NotificationEventType.INTERVIEW_CONFIRMED, 'INTERVIEW', studentId, recipientId,
        { jobId: application.jobId, jobTitle: job.title, scheduledAt: interview.scheduledAt.toISOString() },
      )),
    );
    await this.dispatchEvents();
    return confirmed;
  }

  async requestReschedule(studentId: string, interviewId: string, proposedAt: Date, message?: string) {
    const { interview, application } = await this.getMyInterview(studentId, interviewId);
    if (application.status !== ApplicationStatus.INTERVIEW_SCHEDULED || interview.result) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const existing = await this.repository.getChangeRequest(interviewId);
    assertCanRequestReschedule(existing ? 1 : 0, interview.scheduledAt, proposedAt, this.now());
    const job = await this.jobs.getApplicationContext(application.jobId);
    const request = await this.repository.createChangeRequest(
      { interviewId, proposedAt, message: message?.trim() || null },
      job.managerUserIds.map((recipientId) => this.event(
        NotificationEventType.INTERVIEW_RESCHEDULE_REQUESTED, 'INTERVIEW_CHANGE_REQUEST', studentId, recipientId,
        { jobId: application.jobId, jobTitle: job.title, proposedAt: proposedAt.toISOString(), reason: message?.trim() },
      )),
    );
    await this.dispatchEvents();
    return request;
  }

  async decideReschedule(employerId: string, interviewId: string, decision: 'APPROVED' | 'REJECTED') {
    const { application, interview } = await this.requireInterviewAndApplication(interviewId);
    await this.jobs.assertManagedBy(application.jobId, employerId);
    if (application.status !== ApplicationStatus.INTERVIEW_SCHEDULED || interview.result || interview.scheduledAt <= this.now()) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const request = await this.repository.getChangeRequest(interviewId);
    if (!request) throw new M04WorkflowError('NOT_FOUND');
    assertCanDecideReschedule(request.decision);
    if (decision === 'APPROVED' && request.proposedAt.getTime() <= this.now().getTime()) {
      throw new M04WorkflowError('INVALID_STATE');
    }
    const job = await this.jobs.getApplicationContext(application.jobId);
    const changed = await this.repository.decideChangeRequest(
      { interviewId, decision, decidedBy: employerId, at: this.now() },
      [this.event(
        NotificationEventType.INTERVIEW_RESCHEDULE_RESOLVED, 'INTERVIEW_CHANGE_REQUEST', employerId,
        application.studentId, { jobId: application.jobId, jobTitle: job.title, result: decision,
          proposedAt: request.proposedAt.toISOString() },
      )],
    );
    await this.dispatchEvents();
    return changed;
  }

  async recordResult(employerId: string, interviewId: string, result: 'ACCEPTED' | 'REJECTED', reason?: string): Promise<InterviewRecord> {
    const { interview, application } = await this.requireInterviewAndApplication(interviewId);
    await this.jobs.assertManagedBy(application.jobId, employerId);
    assertCanRecordInterviewResult(application.status, interview.scheduledAt, this.now());
    if (interview.result) throw new M04WorkflowError('INVALID_STATE');
    if (result === 'REJECTED' && !reason?.trim()) throw new M04WorkflowError('INVALID_INPUT');
    nextApplicationStatus(application.status, result === 'ACCEPTED' ? 'ACCEPT_AFTER_INTERVIEW' : 'REJECT_AFTER_INTERVIEW', UserRole.EMPLOYER, reason?.trim());
    const job = await this.jobs.getApplicationContext(application.jobId);
    const recorded = await this.repository.recordInterviewResult(
      { interviewId, result, actorId: employerId, at: this.now(), reason: reason?.trim() },
      [
        this.event(NotificationEventType.INTERVIEW_RESULT_RECORDED, 'INTERVIEW', employerId, application.studentId,
          { jobId: application.jobId, jobTitle: job.title, result, reason: reason?.trim() }),
        this.statusEvent(application, job.title, employerId, application.studentId,
          result === 'ACCEPTED' ? ApplicationStatus.ACCEPTED : ApplicationStatus.REJECTED, reason?.trim()),
        ...(result === 'ACCEPTED' ? [{
          eventType: 'JOB_CLOSE_SUGGESTED' as const,
          entityType: 'APPLICATION' as const,
          actorId: employerId,
          recipientId: job.companyId,
          payload: { jobId: application.jobId, targetCount: job.targetCount },
        }] : []),
      ],
    );
    await this.dispatchEvents();
    return recorded;
  }

  private event(
    eventType: NotificationEventType,
    entityType: M04EventDraft['entityType'],
    actorId: string,
    recipientId: string,
    payload: Readonly<Record<string, unknown>>,
  ): M04EventDraft {
    return { eventType, entityType, actorId, recipientId, payload };
  }

  private statusEvent(
    application: ApplicationRecord,
    jobTitle: string,
    actorId: string,
    recipientId: string,
    status: ApplicationStatus,
    reason?: string,
  ): M04EventDraft {
    return this.event(NotificationEventType.APPLICATION_STATUS_CHANGED, 'APPLICATION', actorId, recipientId, {
      jobId: application.jobId, jobTitle, fromStatus: application.status, status, reason,
    });
  }

  private async dispatchEvents(): Promise<void> {
    try {
      await this.events.dispatchPending();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`M04 outbox delivery deferred: ${message}`);
    }
  }

  private async getMyInterview(studentId: string, interviewId: string) {
    const records = await this.requireInterviewAndApplication(interviewId);
    if (records.application.studentId !== studentId) throw new M04WorkflowError('NOT_FOUND');
    return records;
  }

  private async requireInterviewAndApplication(interviewId: string) {
    const interview = await this.repository.getInterview(interviewId);
    if (!interview) throw new M04WorkflowError('NOT_FOUND');
    const application = await this.requireApplication(interview.applicationId);
    return { interview, application };
  }

  private async requireApplication(id: string): Promise<ApplicationRecord> {
    const application = await this.repository.getApplication(id);
    if (!application) throw new M04WorkflowError('NOT_FOUND');
    return application;
  }
}

/** Only final, active results rank as candidates; never hide pending/legacy applications. */
export function compareMatchingApplications(a: ApplicationRecord, b: ApplicationRecord): number {
  const rank = (x: ApplicationRecord) => x.status === 'WITHDRAWN' ? 3 :
    x.matchingScore?.state === 'AVAILABLE' ? 0 : x.matchingScore?.state === 'PROVISIONAL' ? 1 : 2;
  const state = rank(a) - rank(b);
  if (state) return state;
  if (rank(a) === 0) {
    const x = a.matchingScore!, y = b.matchingScore!;
    const score = x.required.missing.length - y.required.missing.length ||
      (y.overallScore ?? 0) - (x.overallScore ?? 0) || (y.coreScore ?? 0) - (x.coreScore ?? 0);
    if (score) return score;
  }
  return a.studentId.localeCompare(b.studentId) || a.id.localeCompare(b.id);
}
