import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  CompanyMemberRole, CompanyMemberStatus, CompanyVerificationStatus,
  JobStatus, JobType, UserRole, UserStatus,
} from '@prisma/client';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { ApplicationMatchingProcessor } from '../src/modules/applications/infrastructure/application-matching.processor';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { PrismaService } from '../src/shared/database/prisma.service';

describe('S6-M04-01 production AppModule E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `m04-e2e-${randomUUID()}`;
  const password = 'CampusJob1!';
  const ids = { student: randomUUID(), otherStudent: randomUUID(), hr: randomUUID(), otherHr: randomUUID() };
  const jobIds: string[] = [];
  let cvId: string;
  let otherCvId: string;
  let primaryJobId: string;
  const ineligibleJobIds: string[] = [];

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const waitFor = async (condition: () => Promise<boolean>, timeoutMs = 5000) => {
    const deadline = Date.now() + timeoutMs;
    while (!(await condition())) {
      if (Date.now() >= deadline) throw new Error('Timed out waiting for persisted side effect.');
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
  const login = async (email: string) => {
    const response = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ email, password }).expect(200);
    return response.body.accessToken as string;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApplication(app);
    await app.init();
    prisma = app.get(PrismaService);

    const passwordHash = await PasswordHasher.hash(password);
    await prisma.user.createMany({ data: [
      { id: ids.student, email: `${tag}-student@example.test`, fullName: 'M04 Student', passwordHash, role: UserRole.STUDENT, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
      { id: ids.otherStudent, email: `${tag}-student-2@example.test`, fullName: 'Other Student', passwordHash, role: UserRole.STUDENT, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
      { id: ids.hr, email: `${tag}-hr@example.test`, fullName: 'M04 HR', passwordHash, role: UserRole.EMPLOYER, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
      { id: ids.otherHr, email: `${tag}-hr-2@example.test`, fullName: 'Other HR', passwordHash, role: UserRole.EMPLOYER, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
    ] });
    const studentProfile = await prisma.studentProfile.create({ data: { userId: ids.student, university: 'UIT' } });
    const otherProfile = await prisma.studentProfile.create({ data: { userId: ids.otherStudent, university: 'UIT' } });
    cvId = randomUUID(); otherCvId = randomUUID();
    await prisma.cv.createMany({ data: [
      { id: cvId, studentProfileId: studentProfile.id, title: 'Original CV', summary: 'Snapshot source', skills: ['TypeScript', 'NestJS'] },
      { id: otherCvId, studentProfileId: otherProfile.id, title: 'Other CV', skills: ['Java'] },
    ] });

    const company = await prisma.company.create({ data: { name: `${tag} Company`, taxId: `${tag}-tax`, verificationStatus: CompanyVerificationStatus.VERIFIED } });
    const otherCompany = await prisma.company.create({ data: { name: `${tag} Other Company`, taxId: `${tag}-tax-2`, verificationStatus: CompanyVerificationStatus.VERIFIED } });
    const unverifiedCompany = await prisma.company.create({ data: { name: `${tag} Unverified Company`, taxId: `${tag}-tax-3`, verificationStatus: CompanyVerificationStatus.PENDING_REVIEW } });
    await prisma.companyMember.createMany({ data: [
      { companyId: company.id, userId: ids.hr, role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE },
      { companyId: otherCompany.id, userId: ids.otherHr, role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE },
    ] });
    const branch = await prisma.companyBranch.create({ data: { companyId: company.id, branchName: 'HQ', addressLine: '1 Test Road', city: 'Ho Chi Minh City' } });
    const otherBranch = await prisma.companyBranch.create({ data: { companyId: otherCompany.id, branchName: 'HQ', addressLine: '2 Test Road', city: 'Ho Chi Minh City' } });
    const unverifiedBranch = await prisma.companyBranch.create({ data: { companyId: unverifiedCompany.id, branchName: 'HQ', addressLine: '3 Test Road', city: 'Ho Chi Minh City' } });
    primaryJobId = randomUUID();
    const baseJob = { description: 'Production M04 E2E fixture', industry: 'Software', type: JobType.INTERNSHIP,
      skills: ['TypeScript'], quantity: 1, deadline: new Date('2035-12-31T00:00:00.000Z'), status: JobStatus.OPEN };
    const jobs = [
      { id: primaryJobId, companyId: company.id, branchId: branch.id, title: 'Primary E2E Job', ...baseJob },
      ...Array.from({ length: 6 }, (_, index) => ({ id: randomUUID(), companyId: company.id, branchId: branch.id, title: `Quota Job ${index + 1}`, ...baseJob })),
      { id: randomUUID(), companyId: otherCompany.id, branchId: otherBranch.id, title: 'Other Company Job', ...baseJob },
      { id: randomUUID(), companyId: company.id, branchId: branch.id, title: 'Pending Job', ...baseJob, status: JobStatus.PENDING_APPROVAL },
      { id: randomUUID(), companyId: company.id, branchId: branch.id, title: 'Paused Job', ...baseJob, status: JobStatus.PAUSED },
      { id: randomUUID(), companyId: company.id, branchId: branch.id, title: 'Closed Job', ...baseJob, status: JobStatus.CLOSED },
      { id: randomUUID(), companyId: company.id, branchId: branch.id, title: 'Expired Job', ...baseJob, deadline: new Date('2020-01-01T00:00:00.000Z') },
      { id: randomUUID(), companyId: unverifiedCompany.id, branchId: unverifiedBranch.id, title: 'Unverified Company Job', ...baseJob },
    ];
    ineligibleJobIds.push(...jobs.slice(-5).map((job) => job.id));
    jobIds.push(...jobs.map((job) => job.id));
    await prisma.jobPosting.createMany({ data: jobs });
  });

  afterAll(async () => {
    await prisma.review.deleteMany({ where: { studentId: { in: [ids.student, ids.otherStudent] } } });
    await prisma.m04EventOutbox.deleteMany({ where: { OR: [
      { actorId: { in: Object.values(ids) } }, { recipientId: { in: Object.values(ids) } },
    ] } });
    await prisma.notification.deleteMany({ where: { recipientId: { in: Object.values(ids) } } });
    await prisma.application.deleteMany({ where: { OR: [{ studentId: { in: [ids.student, ids.otherStudent] } }, { jobId: { in: jobIds } }] } });
    await prisma.jobPosting.deleteMany({ where: { id: { in: jobIds } } });
    await prisma.company.deleteMany({ where: { taxId: { startsWith: tag } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await app.close();
  });

  it.each(['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'WITHDRAWN', 'ACCEPTED', 'REJECTED'] as const)(
    'enforces review ownership, eligibility and uniqueness for %s through production AppModule', async status => {
      const [token, stranger] = await Promise.all([
        login(`${tag}-student-2@example.test`), login(`${tag}-student@example.test`),
      ]);
      const application = await prisma.application.create({ data: {
        studentId: ids.otherStudent, jobId: primaryJobId, cvId: otherCvId, cvSnapshot: {}, status,
      } });
      const review = (actor: string, applicationId = application.id) => request(app.getHttpServer())
        .post('/api/v1/reviews').set(auth(actor)).send({ applicationId, rating: 4, jobClarityRating: 4,
          communicationRating: 4, termsTransparencyRating: 4 });
      try {
        await review(stranger).expect(404);
        await review(token, randomUUID()).expect(404);
        await request(app.getHttpServer()).post('/api/v1/reviews').set(auth(token)).send({ rating: 4 }).expect(400);
        if (status === 'ACCEPTED' || status === 'REJECTED') {
          const responses = await Promise.all([review(token), review(token)]);
          expect(responses.map(r => r.status).sort()).toEqual([201, 409]);
          expect(responses.find(r => r.status === 409)?.body.code).toBe('REVIEW_ALREADY_EXISTS');
          expect(await prisma.review.count({ where: { applicationId: application.id } })).toBe(1);
        } else {
          const rejected = await review(token).expect(409);
          expect(rejected.body.code).toBe('REVIEW_NOT_ELIGIBLE');
          expect(await prisma.review.count({ where: { applicationId: application.id } })).toBe(0);
        }
      } finally {
        await prisma.review.deleteMany({ where: { applicationId: application.id } });
        await prisma.application.delete({ where: { id: application.id } });
      }
    },
  );

  it.each(['success', 'failure'])('discards stale worker %s after an HTTP CV replacement', async outcome => {
    const token = await login(`${tag}-student-2@example.test`);
    const submitted = await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(token)).send({ cvId: otherCvId }).expect(201);
    const where = { applicationId: submitted.body.id as string };
    const readMatch = () => prisma.applicationMatch.findUniqueOrThrow({ where });
    const previousUrl = process.env.MATCHING_EMBEDDING_URL;
    const model = process.env.MATCHING_EMBEDDING_MODEL || 'bge-m3:latest';
    // Pause the provider, not the transaction. The real worker holds a DB lease for CV A.
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    let embedding = false;
    const provider = jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      if (String(url).endsWith('/api/tags')) return Response.json({ models: [{ name: model, digest: 'v1' }] });
      embedding = true;
      await blocked;
      if (outcome === 'failure') throw new Error('provider unavailable');
      return Response.json({ embeddings: [Array(1024).fill(1), Array(1024).fill(2)] });
    });
    let task: Promise<void> | undefined;
    try {
      const old = await prisma.applicationMatch.update({ where, data: { nextAttemptAt: new Date(0) } });
      process.env.MATCHING_EMBEDDING_URL = 'http://localhost:11434';
      task = new ApplicationMatchingProcessor(prisma).tick();
      await waitFor(async () => embedding);
      expect((await readMatch()).leaseOwner).toBeTruthy();
      const replacement = await prisma.cv.create({ data: {
        studentProfileId: (await prisma.cv.findUniqueOrThrow({ where: { id: otherCvId } })).studentProfileId,
        title: 'New matching CV', skills: ['TypeScript'],
      } });
      await request(app.getHttpServer()).patch(`/api/v1/applications/me/${where.applicationId}/cv`)
        .set(auth(token)).send({ cvId: replacement.id }).expect(200);
      const fresh = await readMatch();
      expect(fresh.input).not.toEqual(old.input);
      expect(fresh).toMatchObject({ leaseOwner: null, attempts: 0, cvEmbedding: [], lastErrorCode: null });
      release();
      await task;
      expect(await readMatch()).toEqual(fresh);
    } finally {
      release();
      if (previousUrl === undefined) delete process.env.MATCHING_EMBEDDING_URL;
      else process.env.MATCHING_EMBEDDING_URL = previousUrl;
      provider.mockRestore();
      await task;
      await prisma.application.delete({ where: { id: where.applicationId } });
    }
  });

  it('integrates company-wide lists, calendar scopes and declined invitations without cross-company leaks', async () => {
    const [hr, student, outsider] = await Promise.all([
      login(`${tag}-hr@example.test`), login(`${tag}-student@example.test`), login(`${tag}-hr-2@example.test`),
    ]);
    const selected = [jobIds[0], jobIds[1], jobIds[9], jobIds[7]];
    const applications = [];
    for (const [index, jobId] of selected.entries()) {
      applications.push(await prisma.application.create({ data: {
        studentId: ids.student, jobId, cvId, status: 'INTERVIEW_SCHEDULED',
        cvSnapshot: { fullName: `Integration ${index}`, originalCvId: cvId, skills: [] },
        interviews: { create: { scheduledAt: new Date('2035-06-10T02:30:00Z'), mode: 'ONLINE', locationOrLink: 'https://example.test/integration' } },
      }, include: { interviews: true } }));
    }
    try {
      const list = await request(app.getHttpServer()).get('/api/v1/employer/applications')
        .query({ pageSize: 2, order: 'nameAsc' }).set(auth(hr)).expect(200);
      expect(list.body.meta).toMatchObject({ total: 3, totalPages: 2 });
      expect(list.body.data.map((x: { id: string }) => x.id)).toEqual(applications.slice(0, 2).map(x => x.id));
      const page2 = await request(app.getHttpServer()).get('/api/v1/employer/applications')
        .query({ page: 2, pageSize: 2, order: 'nameAsc' }).set(auth(hr)).expect(200);
      expect(page2.body.data.map((x: { id: string }) => x.id)).toEqual([applications[2].id]);
      await request(app.getHttpServer()).get('/api/v1/employer/applications').query({ jobId: selected[3] }).set(auth(hr)).expect(403);
      const range = { start: '2035-06-09T17:00:00Z', end: '2035-06-16T17:00:00Z' };
      const calendar = (extra = {}) => request(app.getHttpServer()).get('/api/v1/employer/interviews').query({ ...range, ...extra }).set(auth(hr));
      expect((await calendar().expect(200)).body).toHaveLength(2);
      expect((await calendar({ scope: 'all' }).expect(200)).body).toHaveLength(3);
      expect((await calendar({ jobId: selected[1] }).expect(200)).body[0].application.id).toBe(applications[1].id);
      await calendar({ jobId: selected[3] }).expect(403);
      const interviewId = applications[1].interviews[0].id;
      await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/decline`).set(auth(outsider)).expect(403);
      await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/decline`).set(auth(student)).expect(201);
      await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/decline`).set(auth(student)).expect(409);
      expect((await calendar({ status: 'pending' }).expect(200)).body).toHaveLength(1);
      expect((await calendar({ status: 'withdrawn' }).expect(200)).body[0].application.id).toBe(applications[1].id);
      expect(await prisma.applicationStatusHistory.count({ where: { applicationId: applications[1].id, actorId: ids.student, toStatus: 'WITHDRAWN' } })).toBe(1);
    } finally {
      await prisma.application.deleteMany({ where: { id: { in: applications.map(x => x.id) } } });
    }
  });

  it('runs submit → review → interview → reschedule → result through real adapters and M05', async () => {
    const [studentToken, otherStudentToken, hrToken, otherHrToken] = await Promise.all([
      login(`${tag}-student@example.test`), login(`${tag}-student-2@example.test`),
      login(`${tag}-hr@example.test`), login(`${tag}-hr-2@example.test`),
    ]);

    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`).send({ cvId }).expect(401);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(hrToken)).send({ cvId }).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ cvId, studentId: ids.otherStudent }).expect(400);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ cvId: otherCvId }).expect(404);

    const submitted = await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ cvId, coverLetter: 'Production E2E' }).expect(201);
    const applicationId = submitted.body.id as string;
    await prisma.cv.update({ where: { id: cvId }, data: { title: 'Changed source CV' } });

    const detail = await request(app.getHttpServer()).get(`/api/v1/applications/me/${applicationId}`)
      .set(auth(studentToken)).expect(200);
    expect(detail.body.cvSnapshot.title).toBe('Original CV');
    expect(detail.body).toMatchObject({ jobTitle: 'Primary E2E Job', companyName: `${tag} Company` });
    const mine = await request(app.getHttpServer()).get('/api/v1/applications/me').set(auth(studentToken)).expect(200);
    expect(mine.body.find((item: { id: string }) => item.id === applicationId)).toMatchObject({
      jobTitle: 'Primary E2E Job', companyName: `${tag} Company`,
    });
    await request(app.getHttpServer()).get(`/api/v1/applications/me/${applicationId}`)
      .set(auth(otherStudentToken)).expect(404);
    await request(app.getHttpServer()).get(`/api/v1/employer/applications/${applicationId}`)
      .set(auth(otherHrToken)).expect(403);

    const revise = (token: string) => request(app.getHttpServer())
      .patch(`/api/v1/applications/me/${applicationId}/cv`).set(auth(token)).send({ cvId });
    await revise(otherStudentToken).expect(404);
    await revise(hrToken).expect(403);
    const age = (seconds: number) => prisma.application.update({ where: { id: applicationId },
      data: { createdAt: new Date(Date.now() - seconds * 1000) } });
    for (const seconds of [900, 901]) {
      await age(seconds);
      await revise(studentToken).expect(409);
    }
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now());
    const responses = await (async () => {
      try {
        await age(899);
        return await Promise.all([revise(studentToken), revise(studentToken)]);
      } finally {
        clock.mockRestore();
      }
    })();
    expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
    const revision = await prisma.applicationCvRevision.findUniqueOrThrow({ where: { applicationId } });
    expect(revision.previousSnapshot).toMatchObject({ title: 'Original CV' });
    expect(responses.find(r => r.status === 200)?.body.cvSnapshot.title).toBe('Changed source CV');
    await request(app.getHttpServer()).patch(`/api/v1/employer/applications/${applicationId}/viewed`)
      .set(auth(hrToken)).expect(200);
    await request(app.getHttpServer()).post(`/api/v1/employer/applications/${applicationId}/interviews`)
      .set(auth(hrToken)).send({ scheduledAt: '2020-01-01T10:00:00+07:00', mode: 'ONLINE', locationOrLink: 'https://example.test/room' }).expect(409);
    expect(await prisma.interview.count({ where: { applicationId } })).toBe(0);

    const invited = await request(app.getHttpServer()).post(`/api/v1/employer/applications/${applicationId}/interviews`)
      .set(auth(hrToken)).send({ scheduledAt: '2035-06-10T10:00:00+07:00', mode: 'ONLINE', locationOrLink: 'https://example.test/room' }).expect(201);
    const interviewId = invited.body.id as string;
    for (const [path, token] of [
      ['/api/v1/interviews/me', studentToken],
      [`/api/v1/employer/jobs/${primaryJobId}/interviews`, hrToken],
    ]) {
      const interviews = await request(app.getHttpServer()).get(path).set(auth(token)).expect(200);
      expect(interviews.body[0].application).toMatchObject({ jobTitle: 'Primary E2E Job', companyName: `${tag} Company` });
    }
    await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/confirm`).set(auth(otherStudentToken)).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/confirm`).set(auth(studentToken)).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/decline`).set(auth(studentToken)).expect(409);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/change-request`)
      .set(auth(studentToken)).send({ proposedAt: '2035-06-11T10:00:00+07:00', message: 'Need another day' }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${interviewId}/change-request`)
      .set(auth(studentToken)).send({ proposedAt: '2035-06-12T10:00:00+07:00' }).expect(409);
    await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${interviewId}/change-request`)
      .set(auth(hrToken)).send({ decision: 'APPROVED' }).expect(200);

    await prisma.interview.update({ where: { id: interviewId }, data: { scheduledAt: new Date('2026-01-01T00:00:00.000Z') } });
    await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${interviewId}/result`)
      .set(auth(hrToken)).send({ result: 'ACCEPTED' }).expect(200);
    await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${interviewId}/result`)
      .set(auth(hrToken)).send({ result: 'REJECTED', reason: 'duplicate' }).expect(409);

    const stored = await prisma.application.findUniqueOrThrow({ where: { id: applicationId }, include: { statusHistory: true } });
    expect(stored.status).toBe('ACCEPTED');
    expect(stored.statusHistory.map((item) => item.toStatus)).toEqual(['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'ACCEPTED']);
    await waitFor(async () => await prisma.jobCloseSuggestion.count({ where: { jobId: primaryJobId } }) === 1);
    await waitFor(async () => await prisma.notification.count({
      where: { recipientId: { in: [ids.student, ids.hr] } },
    }) >= 5);
    expect(await prisma.jobCloseSuggestion.count({ where: { jobId: primaryJobId } })).toBe(1);
    expect((await prisma.jobPosting.findUniqueOrThrow({ where: { id: primaryJobId } })).status).toBe(JobStatus.OPEN);
    expect(await prisma.notification.count({ where: { recipientId: ids.otherHr } })).toBe(0);
    expect(await prisma.notification.count({ where: { recipientId: { in: [ids.student, ids.hr] } } })).toBeGreaterThanOrEqual(5);
    expect(await prisma.m04EventOutbox.count({ where: { actorId: { in: [ids.student, ids.hr] }, publishedAt: null } })).toBe(0);

    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ cvId }).expect(409);
  });

  it('rejects every ineligible production job/company without persistence side effects', async () => {
    const studentToken = await login(`${tag}-student-2@example.test`);
    for (const jobId of ineligibleJobIds) {
      await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/apply`)
        .set(auth(studentToken)).send({ cvId: otherCvId }).expect(409);
    }
    expect(await prisma.application.count({ where: {
      studentId: ids.otherStudent, jobId: { in: ineligibleJobIds },
    } })).toBe(0);
    expect(await prisma.applicationStatusHistory.count({ where: {
      application: { studentId: ids.otherStudent, jobId: { in: ineligibleJobIds } },
    } })).toBe(0);
  });

  it('holds the five-active-application quota under concurrent HTTP requests', async () => {
    const studentToken = await login(`${tag}-student@example.test`);
    const quotaJobs = jobIds.slice(1, 7);
    for (const jobId of quotaJobs.slice(0, 4)) {
      await request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/apply`).set(auth(studentToken)).send({ cvId }).expect(201);
    }
    const responses = await Promise.all(quotaJobs.slice(4).map((jobId) =>
      request(app.getHttpServer()).post(`/api/v1/jobs/${jobId}/apply`).set(auth(studentToken)).send({ cvId }),
    ));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find(response => response.status === 409)?.body.code).toBe('QUOTA_EXCEEDED');
    expect(await prisma.application.count({ where: {
      studentId: ids.student, status: { in: ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'] },
    } })).toBe(5);
  });

  it('frees one quota slot after withdrawal without allowing a second application to the same job', async () => {
    const studentToken = await login(`${tag}-student-2@example.test`);
    const quotaJobs = jobIds.slice(1, 7);
    const apply = (jobId: string) => request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/apply`).set(auth(studentToken)).send({ cvId: otherCvId });

    const submitted = [];
    for (const jobId of quotaJobs.slice(0, 5)) submitted.push(await apply(jobId).expect(201));
    expect((await apply(quotaJobs[5])).body.code).toBe('QUOTA_EXCEEDED');

    await request(app.getHttpServer()).patch(`/api/v1/applications/me/${submitted[0].body.id}/withdraw`)
      .set(auth(studentToken)).expect(200);
    expect((await apply(quotaJobs[0]).expect(409)).body.code).toBe('DUPLICATE_APPLICATION');
    await apply(quotaJobs[5]).expect(201);

    const rows = await prisma.application.findMany({ where: {
      studentId: ids.otherStudent, jobId: { in: quotaJobs },
    }, select: { status: true } });
    expect(rows.filter(row => row.status === 'WITHDRAWN')).toHaveLength(1);
    expect(rows.filter(row => row.status === 'SUBMITTED')).toHaveLength(5);
  });

  it.each([
    [UserStatus.SUSPENDED, 'ACCOUNT_SUSPENDED'],
    [UserStatus.LOCKED, 'ACCOUNT_LOCKED'],
  ])('blocks %s accounts on the production M03, M04 and M05 routes', async (status, code) => {
    const studentToken = await login(`${tag}-student-2@example.test`);
    await prisma.user.update({ where: { id: ids.otherStudent }, data: { status } });
    try {
      const http = request(app.getHttpServer());
      const results = await Promise.all([
        http.get('/api/v1/student/saved-jobs').set(auth(studentToken)).expect(403),
        http.post(`/api/v1/jobs/${primaryJobId}/apply`)
          .set(auth(studentToken)).send({ cvId: otherCvId }).expect(403),
        http.get('/api/v1/notifications').set(auth(studentToken)).expect(403),
      ]);
      expect(results.map((result) => result.body.code)).toEqual([code, code, code]);
    } finally {
      await prisma.user.update({
        where: { id: ids.otherStudent }, data: { status: UserStatus.ACTIVE },
      });
    }
  });
});
