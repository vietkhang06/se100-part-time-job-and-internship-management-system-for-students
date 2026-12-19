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
  let student2Id = '';
  let studentNoAppId = '';
  let employerToken = '';
  let employerId = '';
  let employerBToken = '';
  let employerBId = '';
  let employerNoCompanyToken = '';
  let moderatorToken = '';
  let adminToken = '';

  let companyId = '';
  let companyBId = '';
  let jobId = '';
  let jobBId = '';
  let reviewAId = '';
  let reviewBId = '';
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
    student2Id = s2.id;
    student2Token = s2.token;

    const s3 = await prisma.user.create({
      data: {
        email: `${PREFIX}student3-noapp-${RUN_ID}-${++seq}@campusjob.local`,
        fullName: `MP02 student3 ${seq}`,
        passwordHash: await PasswordHasher.hash(PASSWORD),
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(s3.id);
    studentNoAppId = s3.id;

    const emp = await createAndLoginUser('employer', UserRole.EMPLOYER);
    employerId = emp.id;
    employerToken = emp.token;

    const empB = await prisma.user.create({
      data: {
        email: `${PREFIX}employerB-${RUN_ID}-${++seq}@campusjob.local`,
        fullName: `MP02 employerB ${seq}`,
        passwordHash: await PasswordHasher.hash(PASSWORD),
        role: UserRole.EMPLOYER,
        status: UserStatus.ACTIVE,
      },
    });
    createdUserIds.push(empB.id);
    employerBId = empB.id;

    employerNoCompanyToken = (await createAndLoginUser('emp-nocomp', UserRole.EMPLOYER)).token;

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

    const companyB = await prisma.company.create({
      data: {
        name: `MP02 Corp B ${RUN_ID}`,
        taxId: `MP02B-${RUN_ID}-${++seq}`,
        verificationStatus: CompanyVerificationStatus.VERIFIED,
        members: {
          create: {
            userId: employerBId,
            role: CompanyMemberRole.OWNER,
            status: CompanyMemberStatus.ACTIVE,
          },
        },
        branches: {
          create: {
            branchName: 'Trụ sở B',
            addressLine: '456 Lê Lợi',
            city: 'TP. Hồ Chí Minh',
            isHeadquarter: true,
          },
        },
      },
      include: { branches: true },
    });
    companyBId = companyB.id;

    const jobB = await prisma.jobPosting.create({
      data: {
        company: { connect: { id: companyBId } },
        branch: { connect: { id: companyB.branches[0].id } },
        title: `MP02 Job B ${RUN_ID}`,
        description: 'Mô tả công việc B kiểm thử MP-02.',
        industry: 'CNTT',
        type: JobType.INTERNSHIP,
        skills: ['TypeScript'],
        quantity: 1,
        deadline: new Date(Date.now() + 7 * 86400_000),
        status: JobStatus.OPEN,
      },
    });
    jobBId = jobB.id;

    const prof1 = await prisma.studentProfile.create({ data: { userId: studentId, university: 'UIT', major: 'SE' } });
    const cv1 = await prisma.cv.create({
      data: { studentProfileId: prof1.id, title: 'CV 1', summary: 'Summary', skills: ['TS'], isDefault: true },
    });
    const appA = await prisma.application.create({
      data: {
        studentId,
        jobId,
        cvId: cv1.id,
        cvSnapshot: { fullName: 'MP02 student1', email: 's1@test.local', skills: ['TS'] },
        status: 'ACCEPTED',
      },
    });
    const revA = await prisma.review.create({
      data: {
        applicationId: appA.id,
        companyId,
        studentId,
        rating: 4,
        comment: 'Review thuộc công ty A.',
      },
    });
    reviewAId = revA.id;

    const prof2 = await prisma.studentProfile.create({ data: { userId: student2Id, university: 'UIT', major: 'SE' } });
    const cv2 = await prisma.cv.create({
      data: { studentProfileId: prof2.id, title: 'CV 2', summary: 'Summary', skills: ['TS'], isDefault: true },
    });
    const appB = await prisma.application.create({
      data: {
        studentId: student2Id,
        jobId: jobBId,
        cvId: cv2.id,
        cvSnapshot: { fullName: 'MP02 student2', email: 's2@test.local', skills: ['TS'] },
        status: 'ACCEPTED',
      },
    });
    const revB = await prisma.review.create({
      data: {
        applicationId: appB.id,
        companyId: companyBId,
        studentId: student2Id,
        rating: 3,
        comment: 'Review thuộc công ty B.',
      },
    });
    reviewBId = revB.id;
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
    await prisma.review.deleteMany({ where: { id: { in: [reviewAId, reviewBId].filter(Boolean) } } });
    await prisma.application.deleteMany({ where: { studentId: { in: createdUserIds } } });
    await prisma.cv.deleteMany({ where: { studentProfile: { userId: { in: createdUserIds } } } });
    await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
    if (jobId || jobBId) {
      await prisma.jobPosting.deleteMany({ where: { id: { in: [jobId, jobBId].filter(Boolean) } } });
    }
    for (const cid of [companyId, companyBId].filter(Boolean)) {
      await prisma.companyBranch.deleteMany({ where: { companyId: cid } });
      await prisma.companyMember.deleteMany({ where: { companyId: cid } });
      await prisma.company.deleteMany({ where: { id: cid } });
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

  it('enforces P1 object-level authorization (Anti-IDOR) for EMPLOYER -> STUDENT and EMPLOYER -> REVIEW on both GET and POST', async () => {
    const beforeCount = await prisma.violationReport.count({
      where: { reporterId: { in: createdUserIds } },
    });

    // Allowed: Employer A -> Student 1 (applied to Company A) & Review A (belongs to Company A)
    const allowedStu = await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.STUDENT, targetId: studentId })
      .set(bearer(employerToken))
      .expect(200);
    expect(allowedStu.body.targetLabel).toContain('MP02 student1');

    const allowedRev = await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.REVIEW, targetId: reviewAId })
      .set(bearer(employerToken))
      .expect(200);
    expect(allowedRev.body.targetLabel).toContain('Đánh giá 4 sao');

    // Denied: Employer A -> Student 2 (only applied to Company B)
    await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.STUDENT, targetId: student2Id })
      .set(bearer(employerToken))
      .expect(404);
    await api()
      .post('/api/v1/reports')
      .set(bearer(employerToken))
      .send({
        targetType: ViolationTargetType.STUDENT,
        targetId: student2Id,
        reason: ViolationReason.HARASSMENT,
        description: 'Cố tình báo cáo sinh viên thuộc doanh nghiệp khác.',
      })
      .expect(404);

    // Denied: Employer A -> Student with no application relationship
    await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.STUDENT, targetId: studentNoAppId })
      .set(bearer(employerToken))
      .expect(404);
    await api()
      .post('/api/v1/reports')
      .set(bearer(employerToken))
      .send({
        targetType: ViolationTargetType.STUDENT,
        targetId: studentNoAppId,
        reason: ViolationReason.SPAM,
        description: 'Cố tình báo cáo sinh viên không có quan hệ ứng tuyển.',
      })
      .expect(404);

    // Denied: Employer A -> Review B (belongs to Company B)
    await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.REVIEW, targetId: reviewBId })
      .set(bearer(employerToken))
      .expect(404);
    await api()
      .post('/api/v1/reports')
      .set(bearer(employerToken))
      .send({
        targetType: ViolationTargetType.REVIEW,
        targetId: reviewBId,
        reason: ViolationReason.FAKE_INFORMATION,
        description: 'Cố tình báo cáo đánh giá của doanh nghiệp khác.',
      })
      .expect(404);

    // Denied: Employer with no active company membership
    await api()
      .get('/api/v1/reports/target-context')
      .query({ targetType: ViolationTargetType.STUDENT, targetId: studentId })
      .set(bearer(employerNoCompanyToken))
      .expect(404);
    await api()
      .post('/api/v1/reports')
      .set(bearer(employerNoCompanyToken))
      .send({
        targetType: ViolationTargetType.STUDENT,
        targetId: studentId,
        reason: ViolationReason.SPAM,
        description: 'Nhà tuyển dụng không thuộc doanh nghiệp nào cố tình báo cáo.',
      })
      .expect(404);

    const afterCount = await prisma.violationReport.count({
      where: { reporterId: { in: createdUserIds } },
    });
    expect(afterCount).toBe(beforeCount);
  });

  it('blocks Student from resolving or reporting an unpublished (PENDING_APPROVAL) JOB without leaking targetLabel or mutating DB', async () => {
    const pendingJob = await prisma.jobPosting.create({
      data: {
        company: { connect: { id: companyBId } },
        branch: { connect: { id: (await prisma.companyBranch.findFirstOrThrow({ where: { companyId: companyBId } })).id } },
        title: `MP02 Secret Pending Job ${RUN_ID}`,
        description: 'Tin nội bộ chưa duyệt, không được phép lộ cho Student.',
        industry: 'CNTT',
        type: JobType.INTERNSHIP,
        skills: ['TypeScript'],
        quantity: 1,
        deadline: new Date(Date.now() + 7 * 86400_000),
        status: JobStatus.PENDING_APPROVAL,
      },
    });

    const beforeCount = await prisma.violationReport.count({
      where: { reporterId: { in: createdUserIds } },
    });

    try {
      const getRes = await api()
        .get('/api/v1/reports/target-context')
        .query({ targetType: ViolationTargetType.JOB, targetId: pendingJob.id })
        .set(bearer(studentToken))
        .expect(404);
      expect(getRes.body.code).toBe('REPORT_TARGET_NOT_FOUND');
      expect(JSON.stringify(getRes.body)).not.toContain('Secret Pending Job');

      const postRes = await api()
        .post('/api/v1/reports')
        .set(bearer(studentToken))
        .send({
          targetType: ViolationTargetType.JOB,
          targetId: pendingJob.id,
          reason: ViolationReason.FRAUD,
          description: 'Cố tình báo cáo tin tuyển dụng chưa từng công khai.',
        })
        .expect(404);
      expect(postRes.body.code).toBe('REPORT_TARGET_NOT_FOUND');

      const afterCount = await prisma.violationReport.count({
        where: { reporterId: { in: createdUserIds } },
      });
      expect(afterCount).toBe(beforeCount);
    } finally {
      await prisma.jobPosting.deleteMany({ where: { id: pendingJob.id } });
    }
  });
});
