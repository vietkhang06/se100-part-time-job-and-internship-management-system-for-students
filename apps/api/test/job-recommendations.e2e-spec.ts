import './local-test-database.cjs';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { CompanyVerificationStatus, JobStatus, JobType, UserRole, UserStatus } from '@campusjob/contracts';
import type { JobRecommendationItemDto } from '@campusjob/contracts';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { JwtService } from '@nestjs/jwt';
import {
  STUDENT_RECOMMENDATION_PROFILE_SOURCE,
  StudentRecommendationProfileSource,
} from '../src/modules/students/application/ports/student-recommendation-profile.source';

describe('UC15 Job Recommendations (e2e against PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;

  const createdUserIds: string[] = [];
  const createdCompanyIds: string[] = [];
  let studentAToken: string;
  let studentBToken: string;
  let employerToken: string;
  let adminToken: string;

  let eligibleMatchJobId: string;
  let eligibleOtherJobId: string;
  let expiredJobId: string;
  let hiddenJobId: string;
  let closedJobId: string;
  let draftJobId: string;
  let unverifiedJobId: string;
  let suspendedJobId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    jwtService = app.get(JwtService);

    const ts = Date.now();

    const [studentA, studentB, employer, admin] = await Promise.all([
      prisma.user.create({
        data: {
          email: `uc15.student.a.${ts}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'UC15 Student A',
          role: UserRole.STUDENT,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `uc15.student.b.${ts}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'UC15 Student B',
          role: UserRole.STUDENT,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `uc15.employer.${ts}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'UC15 Employer',
          role: UserRole.EMPLOYER,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          email: `uc15.admin.${ts}@campusjob.local`,
          passwordHash: 'hash',
          fullName: 'UC15 Admin',
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    createdUserIds.push(studentA.id, studentB.id, employer.id, admin.id);

    studentAToken = jwtService.sign({ sub: studentA.id, email: studentA.email, role: studentA.role });
    studentBToken = jwtService.sign({ sub: studentB.id, email: studentB.email, role: studentB.role });
    employerToken = jwtService.sign({ sub: employer.id, email: employer.email, role: employer.role });
    adminToken = jwtService.sign({ sub: admin.id, email: admin.email, role: admin.role });

    // Student A has default CV with React + TypeScript
    const profileA = await prisma.studentProfile.create({
      data: { userId: studentA.id, major: 'Kỹ thuật phần mềm' },
    });
    await prisma.cv.create({
      data: {
        studentProfileId: profileA.id,
        title: 'CV Default A',
        isDefault: true,
        skills: ['React', 'TypeScript'],
      },
    });

    // Student B has profile but NO default CV
    await prisma.studentProfile.create({
      data: { userId: studentB.id, major: 'Khoa học máy tính' },
    });

    // Companies: Verified, Unverified, Suspended
    const verifiedCo = await prisma.company.create({
      data: {
        name: `UC15 Verified Co ${ts}`,
        taxId: `91${String(ts).slice(-8)}`,
        verificationStatus: CompanyVerificationStatus.VERIFIED,
      },
    });
    const unverifiedCo = await prisma.company.create({
      data: {
        name: `UC15 Unverified Co ${ts}`,
        taxId: `92${String(ts).slice(-8)}`,
        verificationStatus: CompanyVerificationStatus.PENDING_REVIEW,
      },
    });
    const suspendedCo = await prisma.company.create({
      data: {
        name: `UC15 Suspended Co ${ts}`,
        taxId: `93${String(ts).slice(-8)}`,
        verificationStatus: CompanyVerificationStatus.VERIFIED,
      },
    });
    createdCompanyIds.push(verifiedCo.id, unverifiedCo.id, suspendedCo.id);

    const suspVer = await prisma.companyVerification.create({
      data: {
        companyId: suspendedCo.id,
        status: CompanyVerificationStatus.VERIFIED,
      },
    });
    await prisma.companySuspension.create({
      data: {
        sanctionId: randomUUID(),
        companyId: suspendedCo.id,
        verificationId: suspVer.id,
        previousVerificationStatus: CompanyVerificationStatus.VERIFIED,
        reason: 'UC15 Test Suspension',
      },
    });

    const [b1, b2, b3] = await Promise.all([
      prisma.companyBranch.create({ data: { companyId: verifiedCo.id, branchName: 'HCM', addressLine: '123', city: 'TP.HCM' } }),
      prisma.companyBranch.create({ data: { companyId: unverifiedCo.id, branchName: 'HCM', addressLine: '123', city: 'TP.HCM' } }),
      prisma.companyBranch.create({ data: { companyId: suspendedCo.id, branchName: 'HCM', addressLine: '123', city: 'TP.HCM' } }),
    ]);

    const future = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    const past = new Date(Date.now() - 1000);

    const [jMatch, jOther, jExpired, jHidden, jClosed, jDraft, jUnver, jSusp] = await Promise.all([
      prisma.jobPosting.create({
        data: {
          companyId: verifiedCo.id,
          branchId: b1.id,
          title: `UC15 Eligible React Job ${ts}`,
          description: 'Eligible match job',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React', 'TypeScript'],
          quantity: 1,
          deadline: future,
          status: JobStatus.OPEN,
          hiddenByModeration: false,
          viewCount: 0,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: verifiedCo.id,
          branchId: b1.id,
          title: `UC15 Eligible Java Job ${ts}`,
          description: 'Eligible non-matching job',
          industry: 'IT',
          type: JobType.PART_TIME,
          skills: ['Java'],
          quantity: 1,
          deadline: future,
          status: JobStatus.OPEN,
          hiddenByModeration: false,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: verifiedCo.id,
          branchId: b1.id,
          title: `UC15 Expired Job ${ts}`,
          description: 'Expired',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React'],
          quantity: 1,
          deadline: past,
          status: JobStatus.OPEN,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: verifiedCo.id,
          branchId: b1.id,
          title: `UC15 Hidden Job ${ts}`,
          description: 'Hidden',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React'],
          quantity: 1,
          deadline: future,
          status: JobStatus.OPEN,
          hiddenByModeration: true,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: verifiedCo.id,
          branchId: b1.id,
          title: `UC15 Closed Job ${ts}`,
          description: 'Closed',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React'],
          quantity: 1,
          deadline: future,
          status: JobStatus.CLOSED,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: verifiedCo.id,
          branchId: b1.id,
          title: `UC15 Pending Approval Job ${ts}`,
          description: 'Pending approval',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React'],
          quantity: 1,
          deadline: future,
          status: JobStatus.PENDING_APPROVAL,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: unverifiedCo.id,
          branchId: b2.id,
          title: `UC15 Unverified Co Job ${ts}`,
          description: 'Unverified co',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React'],
          quantity: 1,
          deadline: future,
          status: JobStatus.OPEN,
        },
      }),
      prisma.jobPosting.create({
        data: {
          companyId: suspendedCo.id,
          branchId: b3.id,
          title: `UC15 Suspended Co Job ${ts}`,
          description: 'Suspended co',
          industry: 'IT',
          type: JobType.INTERNSHIP,
          skills: ['React'],
          quantity: 1,
          deadline: future,
          status: JobStatus.OPEN,
        },
      }),
    ]);

    eligibleMatchJobId = jMatch.id;
    eligibleOtherJobId = jOther.id;
    expiredJobId = jExpired.id;
    hiddenJobId = jHidden.id;
    closedJobId = jClosed.id;
    draftJobId = jDraft.id;
    unverifiedJobId = jUnver.id;
    suspendedJobId = jSusp.id;
  });

  afterAll(async () => {
    await prisma.companySuspension.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
    await prisma.companyVerification.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
    await prisma.jobPosting.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
    await prisma.companyBranch.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
    await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
    await prisma.cv.deleteMany({ where: { studentProfile: { userId: { in: createdUserIds } } } });
    await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await app.close();
  });

  it('denies guest (401) and non-student roles (403) and rejects invalid limit (400)', async () => {
    await request(app.getHttpServer()).get('/api/v1/students/job-recommendations').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations')
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations?limit=0')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations?limit=21')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(400);
  });

  it('returns PERSONALIZED for student A, RECENT for student B, excludes ineligible jobs, and does not increment viewCount', async () => {
    const resA = await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations?limit=20')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);

    expect(resA.headers['cache-control']).toBe('private, no-store');
    expect(resA.body.mode).toBe('PERSONALIZED');
    const idsA = resA.body.items.map((item: JobRecommendationItemDto) => item.job.id);
    expect(idsA[0]).toBe(eligibleMatchJobId);
    expect(idsA).toContain(eligibleOtherJobId);
    expect(idsA).not.toContain(expiredJobId);
    expect(idsA).not.toContain(hiddenJobId);
    expect(idsA).not.toContain(closedJobId);
    expect(idsA).not.toContain(draftJobId);
    expect(idsA).not.toContain(unverifiedJobId);
    expect(idsA).not.toContain(suspendedJobId);

    // Ensure viewCount stayed 0
    const jobRow = await prisma.jobPosting.findUnique({ where: { id: eligibleMatchJobId } });
    expect(jobRow?.viewCount).toBe(0);

    // Student B has no default CV -> RECENT fallback
    const resB = await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations?limit=20')
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(200);
    expect(resB.body.mode).toBe('RECENT');
    expect(resB.body.items.every((item: JobRecommendationItemDto) => item.matchKind === 'RECENT')).toBe(true);
  });

  it('FIN-M02-01: changes UC15 skills only when the owner switches the default CV', async () => {
    const source = app.get<StudentRecommendationProfileSource>(STUDENT_RECOMMENDATION_PROFILE_SOURCE);
    const [userA, userB] = createdUserIds;
    const profile = await prisma.studentProfile.findUniqueOrThrow({
      where: { userId: userA },
      select: { id: true, cvs: { where: { isDefault: true }, select: { id: true } } },
    });
    const original = profile.cvs[0];
    const other = await prisma.cv.create({
      data: {
        studentProfileId: profile.id, title: 'Second CV', isDefault: false,
        skills: ['Java'], educations: [{ school: 'UIT', major: 'Another major' }],
      },
    });
    const setDefault = (id: string, token: string) => request(app.getHttpServer())
      .patch(`/api/v1/students/cvs/${id}/default`)
      .set('Authorization', `Bearer ${token}`);
    try {
      await expect(source.findByUserId(userB)).resolves.toEqual({ major: 'Khoa học máy tính', skills: [] });
      await setDefault(other.id, studentBToken).expect(404);
      await expect(source.findByUserId(userA)).resolves.toEqual({
        major: 'Kỹ thuật phần mềm', skills: ['React', 'TypeScript'],
      });
      await setDefault(other.id, studentAToken).expect(200);
      await expect(source.findByUserId(userA)).resolves.toEqual({
        major: 'Kỹ thuật phần mềm', skills: ['Java'],
      });
      const recommendations = await request(app.getHttpServer())
        .get('/api/v1/students/job-recommendations')
        .set('Authorization', `Bearer ${studentAToken}`).expect(200);
      expect(recommendations.body.items[0].job.id).toBe(eligibleOtherJobId);
      await Promise.all([original, other].map(cv => setDefault(cv.id, studentAToken).expect(200)));
      expect(await prisma.cv.count({ where: { studentProfileId: profile.id, isDefault: true } })).toBe(1);
    } finally {
      await setDefault(original.id, studentAToken).expect(200);
      await prisma.cv.delete({ where: { id: other.id } });
    }
  });

  it('removes an eligible job immediately after moderation hide', async () => {
    await prisma.jobPosting.update({
      where: { id: eligibleMatchJobId },
      data: { hiddenByModeration: true },
    });

    const resAfter = await request(app.getHttpServer())
      .get('/api/v1/students/job-recommendations?limit=20')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);

    const idsAfter = resAfter.body.items.map((item: JobRecommendationItemDto) => item.job.id);
    expect(idsAfter).not.toContain(eligibleMatchJobId);
  });
});
