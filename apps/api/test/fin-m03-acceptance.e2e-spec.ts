import './local-test-database.cjs';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
  UserRole,
  UserStatus,
} from '@campusjob/contracts';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PrismaService } from '../src/shared/database/prisma.service';
import { MAIL_SERVICE_TOKEN, IMailService } from '../src/shared/mail/mail.service.interface';
import { CompanySanctionAdapter } from '../src/modules/companies/infrastructure/adapters/company-sanction.adapter';
import { RecruitmentReportQueryService } from '../src/modules/companies/application/services/recruitment-report-query.service';
import { JobExpirySchedulerService } from '../src/modules/companies/application/services/job-expiry-scheduler.service';

interface MailpitMessageSummary {
  ID: string;
  Subject: string;
  To: Array<{ Address: string; Name: string }>;
  Snippet: string;
}

async function queryMailpitMessages(query: string): Promise<MailpitMessageSummary[]> {
  const port = process.env.MAILPIT_WEB_PORT || '8026';
  const res = await fetch(`http://127.0.0.1:${port}/api/v1/messages?query=${encodeURIComponent(query)}`);
  if (!res.ok) {
    throw new Error(`Mailpit HTTP API failed with status ${res.status}`);
  }
  const data = (await res.json()) as { messages?: MailpitMessageSummary[] };
  return data.messages ?? [];
}

async function getMailpitMessageHtml(id: string): Promise<string> {
  const port = process.env.MAILPIT_WEB_PORT || '8026';
  const res = await fetch(`http://127.0.0.1:${port}/api/v1/message/${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error(`Mailpit message detail failed with status ${res.status}`);
  }
  const data = (await res.json()) as { HTML?: string; Text?: string };
  return data.HTML ?? data.Text ?? '';
}

describe('FIN-M03-01 / FIN-M03-02 / FIN-M03-03 Acceptance (Real PostgreSQL + Mailpit)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let sanctionAdapter: CompanySanctionAdapter;
  let reportQueryService: RecruitmentReportQueryService;
  let expiryScheduler: JobExpirySchedulerService;
  let mailService: IMailService;

  const stamp = Date.now().toString(36);
  const createdUserIds: string[] = [];
  const createdCompanyIds: string[] = [];
  const createdFileAssetIds: string[] = [];
  const createdModerationJobIds: string[] = [];
  const createdJobIds: string[] = [];

  let employerAId: string;
  let employerAEmail: string;
  let employerBId: string;
  let studentId: string;
  let adminId: string;
  let moderatorId: string;

  let employerAToken: string;
  let employerBToken: string;
  let studentToken: string;
  let adminToken: string;
  let moderatorToken: string;

  let companyAId: string;
  let companyBId: string;
  let branchAId: string;
  let job1Id: string;
  let job2Id: string;
  let verificationDocId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useLogger(false);
    configureApplication(app);
    await app.init();

    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);
    sanctionAdapter = app.get(CompanySanctionAdapter);
    reportQueryService = app.get(RecruitmentReportQueryService);
    expiryScheduler = app.get(JobExpirySchedulerService);
    mailService = app.get(MAIL_SERVICE_TOKEN);

    employerAEmail = `fin.m03.emp.a.${stamp}@campusjob.local`;

    const [empA, empB, stu, adm, mod] = await Promise.all([
      prisma.user.create({
        data: {
          email: employerAEmail,
          passwordHash: 'hash',
          fullName: 'FIN M03 Employer A',
          role: UserRole.EMPLOYER,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `fin.m03.emp.b.${stamp}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'FIN M03 Employer B',
          role: UserRole.EMPLOYER,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `fin.m03.stu.${stamp}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'FIN M03 Student',
          role: UserRole.STUDENT,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `fin.m03.adm.${stamp}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'FIN M03 Admin',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `fin.m03.mod.${stamp}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'FIN M03 Moderator',
          role: UserRole.MODERATOR,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    employerAId = empA.id;
    employerBId = empB.id;
    studentId = stu.id;
    adminId = adm.id;
    moderatorId = mod.id;
    createdUserIds.push(employerAId, employerBId, studentId, adminId, moderatorId);

    const sign = (user: { id: string; email: string; role: UserRole }) =>
      jwtService.sign({
        sub: user.id,
        email: user.email,
        role: user.role,
        accessTokenVersion: 0,
      });

    employerAToken = sign({ id: empA.id, email: empA.email, role: UserRole.EMPLOYER });
    employerBToken = sign({ id: empB.id, email: empB.email, role: UserRole.EMPLOYER });
    studentToken = sign({ id: stu.id, email: stu.email, role: UserRole.STUDENT });
    adminToken = sign({ id: adm.id, email: adm.email, role: UserRole.ADMIN });
    moderatorToken = sign({ id: mod.id, email: mod.email, role: UserRole.MODERATOR });
  });

  afterAll(async () => {
    if (prisma) {
      if (createdModerationJobIds.length > 0) {
        const items = await prisma.moderationItem.findMany({
          where: { targetType: 'JOB', targetId: { in: createdModerationJobIds } },
          select: { id: true },
        });
        const itemIds = items.map((i) => i.id);
        if (itemIds.length > 0) {
          await prisma.moderationDecision.deleteMany({ where: { itemId: { in: itemIds } } });
          await prisma.moderationItem.deleteMany({ where: { id: { in: itemIds } } });
        }
      }
      if (createdJobIds.length > 0) {
        await prisma.jobViewLog.deleteMany({ where: { jobId: { in: createdJobIds } } });
        await prisma.jobExpiryReminderLog.deleteMany({ where: { jobId: { in: createdJobIds } } });
        await prisma.savedJob.deleteMany({ where: { jobId: { in: createdJobIds } } });
        await prisma.jobPosting.deleteMany({ where: { id: { in: createdJobIds } } });
      }
      if (createdCompanyIds.length > 0) {
        await prisma.companySuspension.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.companyVerification.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.companyBranch.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.companyMember.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
      }
      if (createdFileAssetIds.length > 0) {
        await prisma.fileAsset.deleteMany({ where: { id: { in: createdFileAssetIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    }
    await app?.close();
  });

  it('FIN-M03-01: company verification -> PDF -> Admin reject/verify -> job publish, cross-company, lost membership, suspend/unsuspend & hidden job isolation', async () => {
    const http = request(app.getHttpServer());

    // 1. Upload synthetic PDF & create Company A
    const uploadRes = await http
      .post('/api/v1/companies/upload-document')
      .set('Authorization', `Bearer ${employerAToken}`)
      .attach('file', Buffer.from('%PDF-1.7\nFIN-M03 License'), {
        filename: 'license.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const assetId = uploadRes.body.id as string;
    createdFileAssetIds.push(assetId);

    const createCoARes = await http
      .post('/api/v1/companies')
      .set('Authorization', `Bearer ${employerAToken}`)
      .send({
        name: `FIN M03 TechNova ${stamp}`,
        taxId: `FINA-${stamp}`,
        documents: [{ fileAssetId: assetId, documentType: 'BUSINESS_LICENSE' }],
      })
      .expect(201);

    companyAId = createCoARes.body.company.id;
    createdCompanyIds.push(companyAId);
    expect(createCoARes.body.company.verificationStatus).toBe(CompanyVerificationStatus.PENDING_REVIEW);

    // Also create Company B for cross-company tenant checks
    const createCoBRes = await http
      .post('/api/v1/companies')
      .set('Authorization', `Bearer ${employerBToken}`)
      .send({
        name: `FIN M03 Rival ${stamp}`,
        taxId: `FINB-${stamp}`,
      })
      .expect(201);
    companyBId = createCoBRes.body.company.id;
    createdCompanyIds.push(companyBId);

    // 2. Admin RBAC: Moderator cannot verify company or access /admin/companies
    await http
      .get('/api/v1/admin/companies')
      .set('Authorization', `Bearer ${moderatorToken}`)
      .expect(403);
    await http
      .patch(`/api/v1/companies/${companyAId}/verification-status`)
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ status: CompanyVerificationStatus.VERIFIED })
      .expect(403);

    // Admin detail & PDF download
    const detailRes = await http
      .get(`/api/v1/admin/companies/${companyAId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    verificationDocId = detailRes.body.company.verifications[0].documents[0].id;

    await http
      .get(`/api/v1/verification/documents/${verificationDocId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Admin rejects without reason -> 400; rejects with reason -> 200; Employer resubmits -> Admin verifies
    await http
      .patch(`/api/v1/companies/${companyAId}/verification-status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: CompanyVerificationStatus.REJECTED })
      .expect(400);

    const rejectRes = await http
      .patch(`/api/v1/companies/${companyAId}/verification-status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: CompanyVerificationStatus.REJECTED, rejectionReason: 'Bản scan mờ' })
      .expect(200);
    expect(rejectRes.body.company.verificationStatus).toBe(CompanyVerificationStatus.REJECTED);

    await http
      .post('/api/v1/companies/resubmit-verification')
      .set('Authorization', `Bearer ${employerAToken}`)
      .send({})
      .expect(200);

    const verifyRes = await http
      .patch(`/api/v1/companies/${companyAId}/verification-status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: CompanyVerificationStatus.VERIFIED })
      .expect(200);
    expect(verifyRes.body.company.verificationStatus).toBe(CompanyVerificationStatus.VERIFIED);

    // 3. Employer A creates branch with coordinates & 2 jobs, submits & Admin approves both
    const branchRes = await http
      .post('/api/v1/companies/branches')
      .set('Authorization', `Bearer ${employerAToken}`)
      .send({
        branchName: 'Trụ sở Quận 1',
        addressLine: '123 Nguyễn Huệ',
        city: 'TP. Hồ Chí Minh',
        latitude: 10.7769,
        longitude: 106.7009,
        isHeadquarter: true,
      })
      .expect(201);
    branchAId = branchRes.body.branch.id;

    const futureDeadline = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();
    const createJob = async (title: string) => {
      const res = await http
        .post('/api/v1/employer/jobs')
        .set('Authorization', `Bearer ${employerAToken}`)
        .send({
          branchId: branchAId,
          title,
          description: 'Mô tả công việc đầy đủ hợp lệ cho kiểm thử FIN-M03.',
          industry: 'CNTT',
          type: JobType.INTERNSHIP,
          skills: ['TypeScript', 'NestJS'],
          quantity: 2,
          salaryMin: 5000000,
          salaryMax: 8000000,
          deadline: futureDeadline,
        })
        .expect(201);
      createdJobIds.push(res.body.job.id);
      createdModerationJobIds.push(res.body.job.id);
      return res.body.job.id as string;
    };

    job1Id = await createJob(`FIN M03 Public Job 1 ${stamp}`);
    job2Id = await createJob(`FIN M03 Hidden Job 2 ${stamp}`);

    const sub1 = await http
      .post(`/api/v1/employer/jobs/${job1Id}/submit`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(200);
    const sub2 = await http
      .post(`/api/v1/employer/jobs/${job2Id}/submit`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(200);

    await http
      .post(`/api/v1/moderation/items/${sub1.body.moderation.itemId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' })
      .expect(200);
    await http
      .post(`/api/v1/moderation/items/${sub2.body.moderation.itemId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' })
      .expect(200);

    // 4. Cross-company isolation (Employer B cannot mutate A's company, branch, jobs, or download A's PDF)
    await http
      .patch(`/api/v1/companies/${companyAId}`)
      .set('Authorization', `Bearer ${employerBToken}`)
      .send({ description: 'Cross tenant hijack' })
      .expect(403);
    await http
      .patch(`/api/v1/companies/branches/${branchAId}`)
      .set('Authorization', `Bearer ${employerBToken}`)
      .send({ branchName: 'Hijacked' })
      .expect(403);
    await http
      .get(`/api/v1/employer/jobs/${job1Id}`)
      .set('Authorization', `Bearer ${employerBToken}`)
      .expect(403);
    await http
      .get(`/api/v1/verification/documents/${verificationDocId}`)
      .set('Authorization', `Bearer ${employerBToken}`)
      .expect(403);

    // 5. Lost company membership (INACTIVE) immediately blocks employer access, then restore
    await prisma.companyMember.updateMany({
      where: { companyId: companyAId, userId: employerAId },
      data: { status: CompanyMemberStatus.SUSPENDED },
    });
    await http
      .get('/api/v1/companies/profile')
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(404);
    await http
      .get('/api/v1/employer/jobs')
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(404);
    await http
      .get(`/api/v1/verification/documents/${verificationDocId}`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(403);

    await prisma.companyMember.updateMany({
      where: { companyId: companyAId, userId: employerAId },
      data: { status: CompanyMemberStatus.ACTIVE, role: CompanyMemberRole.OWNER },
    });

    // 6. Independent HIDE on Job 2, then Company Suspension & Unsuspension reconciliation
    const sub2Hide = await http
      .post(`/api/v1/employer/jobs/${job2Id}/submit`)
      .set('Authorization', `Bearer ${employerAToken}`);
    // Job 2 is currently OPEN, so pause then submit for HIDE moderation
    expect(sub2Hide.status).toBe(400);
    await http
      .patch(`/api/v1/employer/jobs/${job2Id}/pause`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(200);
    const sub2Round2 = await http
      .post(`/api/v1/employer/jobs/${job2Id}/submit`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(200);
    await http
      .post(`/api/v1/moderation/items/${sub2Round2.body.moderation.itemId}/decision`)
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ decision: 'HIDE', reason: 'Ẩn tin vi phạm độc lập' })
      .expect(200);

    // Employer cannot self-resume independently hidden Job 2
    await http
      .patch(`/api/v1/employer/jobs/${job2Id}/resume`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(403);

    // Admin suspends Company A -> Company REJECTED, Job 1 hidden, public list/detail 404
    const sanctionId = randomUUID();
    await sanctionAdapter.suspend(companyAId, sanctionId, 'Đình chỉ kiểm thử FIN-M03-01', adminId);

    await http.get(`/api/v1/companies/${companyAId}`).expect(404);
    await http.get(`/api/v1/jobs/${job1Id}`).expect(404);
    await http.get(`/api/v1/jobs/${job2Id}`).expect(404);

    // Admin unsuspends Company A -> Company VERIFIED, Job 1 restored OPEN, Job 2 stays hidden PAUSED!
    await sanctionAdapter.unsuspend(companyAId, sanctionId, adminId);

    await http.get(`/api/v1/companies/${companyAId}`).expect(200);
    await http.get(`/api/v1/jobs/${job1Id}`).expect(200);
    await http.get(`/api/v1/jobs/${job2Id}`).expect(404);

    const job2Row = await prisma.jobPosting.findUnique({ where: { id: job2Id } });
    expect(job2Row?.status).toBe(JobStatus.PAUSED);
    expect(job2Row?.hiddenByModeration).toBe(true);
  });

  it('FIN-M03-02: view deduplication, owner exclusion, saved jobs, Admin metrics & M03 report reconciliation', async () => {
    const http = request(app.getHttpServer());

    // Owner views Job 1 -> viewCount unchanged
    await http
      .get(`/api/v1/jobs/${job1Id}`)
      .set('Authorization', `Bearer ${employerAToken}`)
      .expect(200);

    let metricsRes = await http
      .get(`/api/v1/admin/jobs/${job1Id}/metrics`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const viewsBefore = metricsRes.body.viewCount as number;

    // Student views Job 1 twice on same day -> +1 total, public DTO hides counters
    const stuView1 = await http
      .get(`/api/v1/jobs/${job1Id}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(stuView1.body.job.viewCount).toBeUndefined();
    expect(stuView1.body.job.saveCount).toBeUndefined();

    await http
      .get(`/api/v1/jobs/${job1Id}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);

    // Student saves Job 1
    await http
      .post(`/api/v1/student/saved-jobs/${job1Id}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);

    metricsRes = await http
      .get(`/api/v1/admin/jobs/${job1Id}/metrics`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(metricsRes.body.viewCount).toBe(viewsBefore + 1);
    expect(metricsRes.body.saveCount).toBe(1);

    // Reconcile against RecruitmentReportQueryService (W-M03-04)
    const now = new Date();
    const startInclusive = new Date(now.getTime() - 24 * 3600 * 1000);
    const endExclusive = new Date(now.getTime() + 24 * 3600 * 1000);
    const jobViewsReport = await reportQueryService.getJobViewCounts(
      { startInclusive, endExclusive, timeZone: 'Asia/Ho_Chi_Minh' },
      [job1Id],
    );
    expect(jobViewsReport.status).toBe('AVAILABLE');
    expect(jobViewsReport.data?.total).toBe(metricsRes.body.viewCount);

    const coViewsReport = await reportQueryService.getCompanyViewCounts({
      startInclusive,
      endExclusive,
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    expect(coViewsReport.status).toBe('AVAILABLE');
    const coEntry = coViewsReport.data?.items.find((item) => item.companyId === companyAId);
    expect(coEntry?.viewCount).toBe(metricsRes.body.viewCount);
  });

  it('FIN-M03-03: Vietnam timezone auto-close, 3-day reminder delivered to Mailpit without duplicates, and SMTP retry recovery', async () => {
    // 1. Seed expired (23:59:59+07:00 on 2026-12-20) and expiring-soon (00:00:00+07:00 on 2026-12-23)
    const expiredTitle = `FIN M03 VN Expired ${stamp}`;
    const soonTitle = `FIN M03 VN Reminder ${stamp}`;
    const retryTitle = `FIN M03 VN Retry ${stamp}`;

    const [expiredJob, soonJob] = await Promise.all([
      prisma.jobPosting.create({
        data: {
          companyId: companyAId,
          branchId: branchAId,
          title: expiredTitle,
          description: 'Expired at VN midnight',
          industry: 'CNTT',
          type: JobType.PART_TIME,
          skills: ['JS'],
          quantity: 1,
          deadline: new Date('2026-12-20T16:59:59.000Z'), // 2026-12-20 23:59:59+07:00
          status: JobStatus.OPEN,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: companyAId,
          branchId: branchAId,
          title: soonTitle,
          description: 'Expiring within 3 days VN',
          industry: 'CNTT',
          type: JobType.FULL_TIME,
          skills: ['TS'],
          quantity: 1,
          deadline: new Date('2026-12-22T17:00:00.000Z'), // 2026-12-23 00:00:00+07:00
          status: JobStatus.OPEN,
        },
      }),
    ]);
    createdJobIds.push(expiredJob.id, soonJob.id);

    const vnCheckNow = new Date('2026-12-20T17:00:00.000Z'); // 2026-12-21 00:00:00+07:00

    // Run 1: closes expiredJob & sends 1 real email via SMTP -> Mailpit
    const run1 = await expiryScheduler.runJobExpiryCheck(`fin-run1-${stamp}`, vnCheckNow);
    expect(run1.closedCount).toBeGreaterThanOrEqual(1);
    expect(run1.remindersSent).toBeGreaterThanOrEqual(1);
    expect(run1.errors).toEqual([]);

    const closedRow = await prisma.jobPosting.findUnique({ where: { id: expiredJob.id } });
    expect(closedRow?.status).toBe(JobStatus.CLOSED);
    await request(app.getHttpServer()).get(`/api/v1/jobs/${expiredJob.id}`).expect(404);

    // Verify JobExpiryReminderLog recorded Vietnam date '2026-12-23'
    const reminderLog = await prisma.jobExpiryReminderLog.findFirst({
      where: { jobId: soonJob.id, recipientId: employerAId },
    });
    expect(reminderLog?.deadlineDate).toBe('2026-12-23');

    // Verify Mailpit received exactly 1 email for soonTitle with 23/12/2026
    const mailpitMessages1 = await queryMailpitMessages(employerAEmail);
    const soonEmails1 = mailpitMessages1.filter((m) => m.Subject.includes(soonTitle));
    expect(soonEmails1).toHaveLength(1);
    const soonHtml = await getMailpitMessageHtml(soonEmails1[0].ID);
    expect(soonHtml).toContain('23/12/2026');

    // Run 2 at same instant -> deduplicated (0 duplicates in Mailpit)
    const run2 = await expiryScheduler.runJobExpiryCheck(`fin-run2-${stamp}`, vnCheckNow);
    expect(run2.remindersSent).toBe(0);
    const mailpitMessages2 = await queryMailpitMessages(employerAEmail);
    expect(mailpitMessages2.filter((m) => m.Subject.includes(soonTitle))).toHaveLength(1);

    // 2. Retry recovery test: transient SMTP failure does not write dedupe log; next run sends exactly 1 email
    const retryJob = await prisma.jobPosting.create({
      data: {
        companyId: companyAId,
        branchId: branchAId,
        title: retryTitle,
        description: 'Retry recovery test',
        industry: 'CNTT',
        type: JobType.INTERNSHIP,
        skills: ['React'],
        quantity: 1,
        deadline: new Date('2026-12-22T18:00:00.000Z'), // 2026-12-23 01:00:00+07:00
        status: JobStatus.OPEN,
      },
    });
    createdJobIds.push(retryJob.id);

    const spy = jest.spyOn(mailService, 'sendMail').mockRejectedValueOnce(new Error('Simulated SMTP outage'));
    const failRun = await expiryScheduler.runJobExpiryCheck(`fin-retry-fail-${stamp}`, vnCheckNow);
    expect(failRun.remindersSent).toBe(0);
    expect(failRun.errors.length).toBe(1);
    spy.mockRestore();

    const logAfterFail = await prisma.jobExpiryReminderLog.findFirst({
      where: { jobId: retryJob.id, recipientId: employerAId },
    });
    expect(logAfterFail).toBeNull();

    const recoverRun = await expiryScheduler.runJobExpiryCheck(`fin-retry-ok-${stamp}`, vnCheckNow);
    expect(recoverRun.remindersSent).toBe(1);
    expect(recoverRun.errors).toEqual([]);

    const retryRunAgain = await expiryScheduler.runJobExpiryCheck(`fin-retry-dedupe-${stamp}`, vnCheckNow);
    expect(retryRunAgain.remindersSent).toBe(0);

    const mailpitMessages3 = await queryMailpitMessages(employerAEmail);
    expect(mailpitMessages3.filter((m) => m.Subject.includes(retryTitle))).toHaveLength(1);
  }, 30000);
});
