/**
 * Loads the demo pack from docs/testing/DEMO_SEED_ACCOUNTS.md into a migrated, dedicated PostgreSQL
 * database, reconciles what was stored, then drives application -> interview through real HTTP.
 * Requires an otherwise empty database so the documented totals can be checked exactly.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Application, ApplicationStatus, ApplicationStatusHistory, Interview } from '@prisma/client';
import { readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AppModule } from '../src/app.module';
import { seedDemoPack } from '../src/cli/seed-mock-test-pack';
import { configureApplication } from '../src/configure-app';
import { CreateCvDto } from '../src/modules/students/application/dto/create-cv.dto';
import { APPLICATION_TRANSITIONS } from '../src/modules/applications/domain/application-state';
import { PrismaService } from '../src/shared/database/prisma.service';

const PASSWORD = 'CampusJob@123';
const pack = JSON.parse(readFileSync(
  join(__dirname, '../prisma/seed-data/CampusJob_Mock_Test_Data_Pack/campusjob_mock_data.json'), 'utf8',
)) as Record<string, Record<string, string>[]>;
type Stored = Application & { statusHistory: ApplicationStatusHistory[]; interviews: Interview[] };

describe('Demo seed acceptance: stored data and application/interview flow', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const account = (name: string) => `${name}@campusjob.example.test`;
  const signIn = (email: string) => http().post('/api/v1/auth/login').send({ email, password: PASSWORD });
  const login = async (name: string) => bearer((await signIn(account(name)).expect(200)).body.accessToken as string);

  const counts = async () => ({
    users: await prisma.user.count(), companies: await prisma.company.count(),
    branches: await prisma.companyBranch.count(), jobs: await prisma.jobPosting.count(),
    profiles: await prisma.studentProfile.count(), cvs: await prisma.cv.count(),
    applications: await prisma.application.count(), interviews: await prisma.interview.count(),
  });
  const packIds = (ids: string[]) => ids.map((id) => {
    const source = pack.applications.find((row) => row.application_id === id)!;
    const candidate = pack.candidates.find((row) => row.candidate_id === source.candidate_id)!;
    const job = pack.jobs.find((row) => row.job_id === source.job_id)!;
    return { email: candidate.email, title: job.title };
  });
  const stored = async (packId: string): Promise<Stored> => {
    const [{ email, title }] = packIds([packId]);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const job = await prisma.jobPosting.findFirstOrThrow({ where: { title } });
    return prisma.application.findUniqueOrThrow({
      where: { studentId_jobId: { studentId: user.id, jobId: job.id } },
      include: { statusHistory: { orderBy: { createdAt: 'asc' } }, interviews: true },
    });
  };
  const all = (): Promise<Stored[]> => prisma.application.findMany({
    include: { statusHistory: { orderBy: { createdAt: 'asc' } }, interviews: true }, orderBy: { id: 'asc' },
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useLogger(false);
    configureApplication(app);
    await app.init();
    prisma = app.get(PrismaService);
    if (await prisma.user.count()) throw new Error('Demo seed acceptance needs an empty migrated database.');
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await seedDemoPack(prisma);
  });
  afterAll(async () => { await app?.close(); });

  it('stores exactly the documented totals', async () => {
    expect(await counts()).toEqual({
      users: 24, companies: 10, branches: 13, jobs: 26, profiles: 12, cvs: 12, applications: 22, interviews: 6,
    });
    const roles = await prisma.user.groupBy({ by: ['role'], _count: true });
    expect(Object.fromEntries(roles.map((row) => [row.role, row._count])))
      .toEqual({ ADMIN: 1, MODERATOR: 1, EMPLOYER: 10, STUDENT: 12 });
  });

  it('hashes every password and signs in every documented account', async () => {
    const users = await prisma.user.findMany();
    expect(users.filter((user) => !user.passwordHash.startsWith('$argon2id$'))).toEqual([]);
    for (const user of users) {
      const response = await signIn(user.email);
      // hr008 owns the suspended company in the pack.
      expect([user.email, response.status]).toEqual([user.email, user.status === 'SUSPENDED' ? 403 : 200]);
    }
    expect(users.filter((user) => user.status === 'SUSPENDED').map((user) => user.email)).toEqual([account('hr008')]);
  });

  it('links every application to its own student, CV and job', async () => {
    for (const row of await all()) {
      const cv = await prisma.cv.findUniqueOrThrow({ where: { id: row.cvId }, include: { studentProfile: true } });
      expect(cv.studentProfile.userId).toBe(row.studentId);
      await prisma.jobPosting.findUniqueOrThrow({ where: { id: row.jobId } });
    }
  });

  it('stores a complete C-03 CV snapshot with the candidate identity', async () => {
    for (const row of await all()) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: row.studentId } });
      const cv = await prisma.cv.findUniqueOrThrow({ where: { id: row.cvId } });
      expect(row.cvSnapshot).toMatchObject({
        snapshotId: expect.any(String), originalCvId: row.cvId, studentId: row.studentId,
        fullName: user.fullName, email: user.email, phone: user.phone, title: cv.title, skills: cv.skills,
        capturedAt: row.createdAt.toISOString(),
      });
    }
  });

  it('stores CV sections in the shape the CV API accepts', async () => {
    for (const { title, summary, skills, educations, experiences, projects, certifications, languages } of await prisma.cv.findMany()) {
      const dto = plainToInstance(CreateCvDto, { title, summary, skills, educations, experiences, projects, certifications, languages });
      expect(await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    }
  });

  it('captures matching input so seeded applications have a real score', async () => {
    const matches = await prisma.applicationMatch.findMany();
    expect(matches).toHaveLength(22);
    expect(matches.filter((match) => (match.result as { state: string }).state === 'UNAVAILABLE')).toEqual([]);
  });

  it('dates every application inside the period its job was open', async () => {
    for (const row of await all()) {
      const job = await prisma.jobPosting.findUniqueOrThrow({ where: { id: row.jobId } });
      expect(row.createdAt.getTime()).toBeGreaterThanOrEqual(job.createdAt.getTime());
      expect(row.createdAt.getTime()).toBeLessThanOrEqual(job.deadline.getTime());
    }
  });

  it('finds a job by its exact title without listing every internship', async () => {
    const response = await http().get('/api/v1/jobs').query({ keyword: 'Content Marketing Intern' }).expect(200);
    // "Digital Marketing Intern" also matches: it is an internship that lists the skill "Content".
    expect(response.body.jobs.map((job: { title: string }) => job.title).sort())
      .toEqual(['Content Marketing Intern', 'Digital Marketing Intern']);
    const internships = await http().get('/api/v1/jobs').query({ keyword: 'thực tập' }).expect(200);
    expect(internships.body.total).toBeGreaterThan(10);
  });

  it('keeps a rejection reason only on rejected applications', async () => {
    for (const row of await all()) {
      expect([row.id, row.status, row.rejectionReason !== null]).toEqual([row.id, row.status, row.status === 'REJECTED']);
    }
  });

  it('records a history that the M04 state machine allows and that ends at the current status', async () => {
    const allowed = Object.values(APPLICATION_TRANSITIONS).flatMap((rule) => rule.from.map((from) => `${from}>${rule.to}`));
    allowed.push('INTERVIEW_SCHEDULED>WITHDRAWN'); // declineInvitation
    for (const row of await all()) {
      const history = row.statusHistory;
      expect(history[0]).toMatchObject({ fromStatus: null, toStatus: 'SUBMITTED', actorId: row.studentId });
      expect(history[history.length - 1].toStatus).toBe(row.status);
      expect(history[0].createdAt).toEqual(row.createdAt);
      history.slice(1).forEach((step, index) => {
        expect(step.fromStatus).toBe(history[index].toStatus);
        expect(allowed).toContain(`${step.fromStatus}>${step.toStatus}`);
        expect(step.createdAt.getTime()).toBeGreaterThan(history[index].createdAt.getTime());
      });
      expect(row.updatedAt.getTime()).toBeGreaterThanOrEqual(row.createdAt.getTime());
    }
  });

  it('keeps interviews consistent with their application and in chronological order', async () => {
    for (const row of await all()) {
      if (row.status === ApplicationStatus.INTERVIEW_SCHEDULED) expect(row.interviews).toHaveLength(1);
      for (const interview of row.interviews) {
        expect(['INTERVIEW_SCHEDULED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN']).toContain(row.status);
        expect(interview.result).toBe(['ACCEPTED', 'REJECTED'].includes(row.status) ? row.status : null);
        expect(interview.createdAt.getTime()).toBeGreaterThan(row.createdAt.getTime());
        expect(interview.scheduledAt.getTime()).toBeGreaterThan(interview.createdAt.getTime());
        if (interview.confirmedAt) {
          expect(interview.confirmedAt.getTime()).toBeGreaterThan(interview.createdAt.getTime());
          expect(interview.confirmedAt.getTime()).toBeLessThan(interview.scheduledAt.getTime());
        }
        if (interview.result) expect(interview.resultAt!.getTime()).toBeGreaterThan(interview.scheduledAt.getTime());
      }
    }
  });

  it('is idempotent and repairs drifted demo rows', async () => {
    const before = await all();
    const target = await stored('AP002');
    await prisma.application.update({ where: { id: target.id }, data: { cvSnapshot: {}, rejectionReason: 'stale' } });
    await seedDemoPack(prisma);
    expect(await all()).toEqual(before);
    expect(await counts()).toMatchObject({ users: 24, applications: 22, interviews: 6 });
  });

  it('shows seeded applications and interviews to their owners only', async () => {
    const [student, hr, otherHr] = await Promise.all([login('student002'), login('hr004'), login('hr001')]);
    const application = await stored('AP004');
    const detail = await http().get(`/api/v1/employer/applications/${application.id}`).set(hr).expect(200);
    expect(detail.body.cvSnapshot.fullName).toBe(pack.candidates.find((row) => row.candidate_id === 'CA002')!.full_name);
    expect(detail.body.history.map((step: { toStatus: string }) => step.toStatus))
      .toEqual(['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED']);
    await http().get(`/api/v1/employer/applications/${application.id}`).set(otherHr).expect(403);
    const mine = await http().get('/api/v1/interviews/me').set(student).expect(200);
    expect(mine.body.map((row: { application: { id: string } }) => row.application.id)).toEqual([application.id]);
  });

  it('refuses duplicate, closed and expired jobs and suspended or unverified companies', async () => {
    const student = await login('student001');
    const cvId = (await stored('AP001')).cvId;
    const codes: Record<string, string> = {};
    for (const id of ['JO001', 'JO017', 'JO019', 'JO022', 'JO021']) {
      const job = await prisma.jobPosting.findFirstOrThrow({ where: { title: pack.jobs.find((row) => row.job_id === id)!.title } });
      codes[id] = (await http().post(`/api/v1/jobs/${job.id}/apply`).set(student).send({ cvId }).expect(409)).body.code;
    }
    expect(codes.JO001).toBe('DUPLICATE_APPLICATION');
    expect(await prisma.application.count()).toBe(22);
  });

  it('persists submit -> review -> invite -> confirm -> reschedule -> result, and re-seeding keeps it', async () => {
    const [student, hr, seededStudent] = await Promise.all([login('student001'), login('hr003'), login('student006')]);
    const job = await prisma.jobPosting.findFirstOrThrow({ where: { title: pack.jobs.find((row) => row.job_id === 'JO008')!.title } });
    const { cvId } = await stored('AP001');
    const submitted = await http().post(`/api/v1/jobs/${job.id}/apply`).set(student)
      .send({ cvId, coverLetter: 'Thư ứng tuyển có dấu: Đặng Ưu Ỷ' }).expect(201);
    const id = submitted.body.id as string;
    await prisma.cv.update({ where: { id: cvId }, data: { title: 'CV gốc đã sửa sau khi nộp' } });
    await http().patch(`/api/v1/employer/applications/${id}/viewed`).set(hr).expect(200);
    const firstTime = new Date(Date.now() + 7 * 86_400_000);
    const secondTime = new Date(Date.now() + 8 * 86_400_000);
    const invited = await http().post(`/api/v1/employer/applications/${id}/interviews`).set(hr)
      .send({ scheduledAt: firstTime.toISOString(), mode: 'ONLINE', locationOrLink: 'https://meet.example.test/gk' }).expect(201);
    const interviewId = invited.body.id as string;
    await http().post(`/api/v1/interviews/${interviewId}/confirm`).set(student).expect(201);
    await http().post(`/api/v1/interviews/${interviewId}/change-request`).set(student)
      .send({ proposedAt: secondTime.toISOString(), message: 'Trùng lịch thi' }).expect(201);
    await http().patch(`/api/v1/employer/interviews/${interviewId}/change-request`).set(hr).send({ decision: 'APPROVED' }).expect(200);
    expect((await prisma.interview.findUniqueOrThrow({ where: { id: interviewId } })).scheduledAt).toEqual(secondTime);
    await http().patch(`/api/v1/employer/interviews/${interviewId}/result`).set(hr).send({ result: 'ACCEPTED' }).expect(409);
    // Only the clock is simulated: the interview has to be over before a result is accepted.
    await prisma.interview.update({ where: { id: interviewId }, data: { scheduledAt: new Date(Date.now() - 60_000) } });
    await http().patch(`/api/v1/employer/interviews/${interviewId}/result`).set(hr).send({ result: 'ACCEPTED' }).expect(200);

    // Confirming leaves no status history, so this covers the outbox-based check on a seeded row.
    const seeded = await stored('AP008');
    await http().post(`/api/v1/interviews/${seeded.interviews[0].id}/confirm`).set(seededStudent).expect(201);
    await http().patch(`/api/v1/employer/applications/${(await stored('AP012')).id}/viewed`).set(hr).expect(200);
    const read = async () => [await prisma.application.findUniqueOrThrow({
      where: { id }, include: { statusHistory: { orderBy: { createdAt: 'asc' } }, interviews: { include: { changeRequest: true } } },
    }), await stored('AP008'), await stored('AP012')] as const;
    const before = await read();
    expect(before[0]).toMatchObject({ status: 'ACCEPTED', rejectionReason: null, coverLetter: 'Thư ứng tuyển có dấu: Đặng Ưu Ỷ' });
    expect(before[0].cvSnapshot).toMatchObject({ title: pack.cv_profiles.find((row) => row.cv_id === 'CV001')!.title });
    expect(before[0].statusHistory.map((step) => step.toStatus)).toEqual(['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'ACCEPTED']);
    expect(before[0].interviews[0]).toMatchObject({ result: 'ACCEPTED', changeRequest: { decision: 'APPROVED', message: 'Trùng lịch thi' } });
    expect(before[1].interviews[0].confirmedAt).not.toBeNull();

    await seedDemoPack(prisma);
    expect(await read()).toEqual(before);
    expect(await prisma.m04EventOutbox.count({ where: { payload: { path: ['applicationId'], equals: id }, publishedAt: null } })).toBe(0);
  });
});
