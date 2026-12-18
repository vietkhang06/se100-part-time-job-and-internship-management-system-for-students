import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import supertest from 'supertest';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
  ModerationDecisionType,
  ModerationTargetType,
  UserRole,
  UserStatus,
  ViolationReason,
  ViolationReportStatus,
  ViolationTargetType,
} from '@campusjob/contracts';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { GlobalExceptionFilter } from '../src/shared/filters/http-exception.filter';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import {
  INotificationEmailSender,
  NOTIFICATION_EMAIL_SENDER_TOKEN,
} from '../src/modules/notifications/application/ports/notification-email-sender.port';

const request = supertest;
const PREFIX = 'mp02e2e-';
const PASSWORD = 'Password123!@#$';
const RUN_ID = Date.now().toString(36);

class NoopEmailSender implements INotificationEmailSender {
  async send(): Promise<void> {
    return;
  }
}

describe('MP-02 Contextual Reporting (Real AppModule + PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seq = 0;

  let studentToken = '';
  let studentId = '';
  let student2Token = '';
  let employerToken = '';
  let employerId = '';
  let moderatorToken = '';
  let adminToken = '';

  let companyId = '';
  let jobId = '';
  const createdUserIds: string[] = [];

  const api = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createAndLoginUser(label: string, role: UserRole) {
    const email = `${PREFIX}${label}-${RUN_ID}-${++seq}@campusjob.local`;
    const user = await prisma.user.create({
      data: {
        email,
        fullName: `MP02 ${label} ${seq}`,
        passwordHash: await PasswordHasher.hash(PASSWORD),
        role,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(user.id);
    const res = await api().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
    return { id: user.id, token: res.body.accessToken as string };
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(NOTIFICATION_EMAIL_SENDER_TOKEN)
      .useValue(new NoopEmailSender())
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = moduleFixture.get(PrismaService);

    const s1 = await createAndLoginUser('student1', UserRole.STUDENT);
    studentId = s1.id;
    studentToken = s1.token;

    const s2 = await createAndLoginUser('student2', UserRole.STUDENT);
    student2Token = s2.token;

    const emp = await createAndLoginUser('employer', UserRole.EMPLOYER);
    employerId = emp.id;
    employerToken = emp.token;

    moderatorToken = (await createAndLoginUser('mod', UserRole.MODERATOR)).token;
    adminToken = (await createAndLoginUser('admin', UserRole.ADMIN)).token;

    const company = await prisma.company.create({
      data: {
        name: `MP02 Tech Corp ${RUN_ID}`,
        taxId: `MP02-${RUN_ID}-${++seq}`,
        verificationStatus: CompanyVerificationStatus.VERIFIED,
        members: {
          create: {
            userId: employerId,
            role: CompanyMemberRole.OWNER,
            status: CompanyMemberStatus.ACTIVE,
          },
        },
        branches: {
          create: {
            branchName: 'Trụ sở chính',
            addressLine: '123 Nguyễn Văn Cừ',
            city: 'TP. Hồ Chí Minh',
            isHeadquarter: true,
          },
        },
      },
      include: { branches: true },
    });
    companyId = company.id;

    const job = await prisma.jobPosting.create({
      data: {
        company: { connect: { id: companyId } },
        branch: { connect: { id: company.branches[0].id } },
        title: `MP02 Backend Intern ${RUN_ID}`,
        description: 'Mô tả công việc kiểm thử MP-02 contextual reporting.',
        industry: 'CNTT',
        type: JobType.INTERNSHIP,
        skills: ['TypeScript'],
        quantity: 2,
        deadline: new Date(Date.now() + 7 * 86400_000),
        status: JobStatus.OPEN,
      },
    });
    jobId = job.id;
  });

  afterAll(async () => {
    await prisma.moderationItem.deleteMany({
      where: { submitterId: { in: createdUserIds } },
    });
    await prisma.violationReport.deleteMany({
      where: { reporterId: { in: createdUserIds } },
    });
    await prisma.notification.deleteMany({
      where: { recipientId: { in: createdUserIds } },
    });
    if (jobId) {
      await prisma.jobPosting.deleteMany({ where: { id: jobId } });
    }
    if (companyId) {
      await prisma.companyBranch.deleteMany({ where: { companyId } });
      await prisma.companyMember.deleteMany({ where: { companyId } });
      await prisma.company.deleteMany({ where: { id: companyId } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  it('resolves valid target context for STUDENT -> JOB/COMPANY and EMPLOYER -> STUDENT', async () => {
    const jobCtx = await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.JOB, targetId: jobId })
      .set(bearer(studentToken))
      .expect(200);
    expect(jobCtx.body).toEqual({
      targetType: ViolationTargetType.JOB,
      targetId: jobId,
      targetLabel: `MP02 Backend Intern ${RUN_ID}`,
    });

    const compCtx = await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.COMPANY, targetId: companyId })
      .set(bearer(studentToken))
      .expect(200);
    expect(compCtx.body.targetLabel).toBe(`MP02 Tech Corp ${RUN_ID}`);

    const stuCtx = await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.STUDENT, targetId: studentId })
      .set(bearer(employerToken))
      .expect(200);
    expect(stuCtx.body.targetLabel).toContain('MP02 student1');
  });

  it('rejects tampered targetType/targetId, unauthenticated, unauthorized role, and whitespace-only description without mutating DB', async () => {
    const beforeCount = await prisma.violationReport.count({
      where: { reporterId: { in: createdUserIds } },
    });

    // Unauthenticated
    await api()
      .post('/api/v1/reports')
      .send({
        targetType: ViolationTargetType.JOB,
        targetId: jobId,
        reason: ViolationReason.FRAUD,
        description: 'Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.',
      })
      .expect(401);

    // Unauthorized role (MODERATOR)
    await api()
      .post('/api/v1/reports')
      .set(bearer(moderatorToken))
      .send({
        targetType: ViolationTargetType.JOB,
        targetId: jobId,
        reason: ViolationReason.FRAUD,
        description: 'Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.',
      })
      .expect(403);

    // Role cannot report targetType (STUDENT -> STUDENT)
    await api()
      .post('/api/v1/reports')
      .set(bearer(studentToken))
      .send({
        targetType: ViolationTargetType.STUDENT,
        targetId: studentId,
        reason: ViolationReason.HARASSMENT,
        description: 'Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.',
      })
      .expect(400);

    // TargetType & targetId mismatch (COMPANY type with JOB id)
    await api()
      .post('/api/v1/reports')
      .set(bearer(studentToken))
      .send({
        targetType: ViolationTargetType.COMPANY,
        targetId: jobId,
        reason: ViolationReason.FRAUD,
        description: 'Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.',
      })
      .expect(404);

    // Non-existent targetId
    await api()
      .post('/api/v1/reports')
      .set(bearer(studentToken))
      .send({
        targetType: ViolationTargetType.JOB,
        targetId: randomUUID(),
        reason: ViolationReason.FRAUD,
        description: 'Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.',
      })
      .expect(404);

    // Self-target (EMPLOYER -> own COMPANY is already disallowed by role, check EMPLOYER -> own user not student)
    await api()
      .post('/api/v1/reports')
      .set(bearer(employerToken))
      .send({
        targetType: ViolationTargetType.STUDENT,
        targetId: employerId,
        reason: ViolationReason.SPAM,
        description: 'Mô tả hợp lệ dài hơn hai mươi ký tự để kiểm tra.',
      })
      .expect(404);

    // Whitespace-only description (30 spaces)
    await api()
      .post('/api/v1/reports')
      .set(bearer(studentToken))
      .send({
        targetType: ViolationTargetType.JOB,
        targetId: jobId,
        reason: ViolationReason.SPAM,
        description: ' '.repeat(30),
      })
      .expect(400);

    const afterCount = await prisma.violationReport.count({
      where: { reporterId: { in: createdUserIds } },
    });
    expect(afterCount).toBe(beforeCount);
  });

  it('creates report with exact reporter/target, prevents duplicate, and delivers to Moderator & Admin without leaking storageKey', async () => {
    const createRes = await api()
      .post('/api/v1/reports')
      .set(bearer(studentToken))
      .send({
        targetType: ViolationTargetType.JOB,
        targetId: jobId,
        reason: ViolationReason.FAKE_INFORMATION,
        description: 'Tin tuyển dụng ghi sai mức lương và địa điểm làm việc thực tế.',
        evidence: [{ url: 'https://example.com/mp02-proof.png' }],
      })
      .expect(201);

    const reportId = createRes.body.id as string;
    expect(createRes.body.targetType).toBe(ViolationTargetType.JOB);
    expect(createRes.body.targetId).toBe(jobId);
    expect(createRes.body.targetLabel).toBe(`MP02 Backend Intern ${RUN_ID}`);
    expect(createRes.body.status).toBe(ViolationReportStatus.UNDER_REVIEW);

    // Verify DB row
    const dbRow = await prisma.violationReport.findUnique({
      where: { id: reportId },
      include: { evidence: true },
    });
    expect(dbRow).not.toBeNull();
    expect(dbRow?.reporterId).toBe(studentId);
    expect(dbRow?.targetType).toBe(ViolationTargetType.JOB);
    expect(dbRow?.targetId).toBe(jobId);
    expect(dbRow?.evidence).toHaveLength(1);

    // Duplicate open report rejected 409
    await api()
      .post('/api/v1/reports')
      .set(bearer(studentToken))
      .send({
        targetType: ViolationTargetType.JOB,
        targetId: jobId,
        reason: ViolationReason.FAKE_INFORMATION,
        description: 'Gửi trùng lặp lần hai cho cùng một tin tuyển dụng.',
      })
      .expect(409);

    // Other student cannot read reporter's report (404)
    await api().get(`/api/v1/reports/${reportId}`).set(bearer(student2Token)).expect(404);

    // Moderator sees report in queue and can read full detail without storageKey
    const queueRes = await api()
      .get('/api/v1/moderation/queue')
      .query({ targetType: ModerationTargetType.REPORT })
      .set(bearer(moderatorToken))
      .expect(200);
    const modItem = (queueRes.body.data as { id: string; targetId: string }[]).find(
      (item) => item.targetId === reportId,
    );
    expect(modItem).toBeDefined();

    const reviewRes = await api()
      .get(`/api/v1/reports/review/${reportId}`)
      .set(bearer(moderatorToken))
      .expect(200);
    expect(reviewRes.body.targetType).toBe(ViolationTargetType.JOB);
    expect(reviewRes.body.targetId).toBe(jobId);
    expect(reviewRes.body.targetLabel).toBe(`MP02 Backend Intern ${RUN_ID}`);
    expect(JSON.stringify(reviewRes.body)).not.toContain('storageKey');

    // Moderator claims & substantiates -> Admin sees it in /sanctions/reports
    await api().post(`/api/v1/moderation/items/${modItem!.id}/claim`).set(bearer(moderatorToken)).expect(200);
    await api()
      .post(`/api/v1/moderation/items/${modItem!.id}/decision`)
      .set(bearer(moderatorToken))
      .send({ decision: ModerationDecisionType.SUBSTANTIATE, reason: 'Xác minh tin tuyển dụng sai thông tin.' })
      .expect(200);

    const adminList = await api()
      .get('/api/v1/sanctions/reports')
      .set(bearer(adminToken))
      .expect(200);
    const adminFound = (adminList.body.data as { id: string; targetId: string }[]).find(
      (item) => item.id === reportId,
    );
    expect(adminFound).toBeDefined();
    expect(adminFound?.targetId).toBe(jobId);
  });
});
