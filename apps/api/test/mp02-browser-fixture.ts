import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
  PrismaClient,
  ReviewVisibility,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';

const raw = process.env.M04_TEST_DATABASE_URL;
if (!raw) throw new Error('M04_TEST_DATABASE_URL is required.');
const target = new URL(raw);
if (
  !['postgresql:', 'postgres:'].includes(target.protocol) ||
  target.searchParams.has('options') ||
  (target.searchParams.get('schema') || 'public') !== 'public' ||
  !['localhost', '127.0.0.1'].includes(target.hostname) ||
  !/^\/campusjob_m04(?:_pr93(?:_[a-z0-9]+)*)?_test$/.test(target.pathname)
) {
  throw new Error('MP-02 browser fixture only supports a designated local M04 test database.');
}
process.env.DATABASE_URL = raw;

const prisma = new PrismaClient();
const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const mp02Ids = {
  student: id(1),
  hr: id(2),
  company: id(3),
  branch: id(4),
  cv: id(5),
  jobA: id(6),
  jobB: id(7),
  application: id(8),
  review: id(9),
};

export const mp02Emails = {
  student: 'mp02-browser-student@example.test',
  hr: 'mp02-browser-hr@example.test',
};

async function cleanup() {
  const userIds = [mp02Ids.student, mp02Ids.hr];
  const reports = await prisma.violationReport.findMany({
    where: { reporterId: { in: userIds } },
    select: { id: true },
  });
  const reportIds = reports.map((r) => r.id);

  await prisma.moderationItem.deleteMany({
    where: {
      OR: [
        { targetId: { in: [...reportIds, mp02Ids.review] } },
        { submitterId: { in: userIds } },
      ],
    },
  });
  await prisma.violationReport.deleteMany({ where: { reporterId: { in: userIds } } });
  await prisma.notification.deleteMany({ where: { recipientId: { in: userIds } } });
  await prisma.review.deleteMany({ where: { id: mp02Ids.review } });
  await prisma.application.deleteMany({ where: { id: mp02Ids.application } });
  await prisma.jobPosting.deleteMany({ where: { id: { in: [mp02Ids.jobA, mp02Ids.jobB] } } });
  await prisma.companyBranch.deleteMany({ where: { id: mp02Ids.branch } });
  await prisma.companyMember.deleteMany({ where: { companyId: mp02Ids.company } });
  await prisma.company.deleteMany({ where: { id: mp02Ids.company } });
  await prisma.cv.deleteMany({ where: { id: mp02Ids.cv } });
  await prisma.studentProfile.deleteMany({ where: { userId: mp02Ids.student } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function seed() {
  await cleanup();
  const password = process.env.M04_BROWSER_PASSWORD || process.env.UAT_LOGIN_PASSWORD || 'CampusJob1!';
  const passwordHash = await PasswordHasher.hash(password);

  await prisma.user.createMany({
    data: [
      {
        id: mp02Ids.student,
        email: mp02Emails.student,
        fullName: 'MP02 Browser Student',
        passwordHash,
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
      {
        id: mp02Ids.hr,
        email: mp02Emails.hr,
        fullName: 'MP02 Browser HR',
        passwordHash,
        role: UserRole.EMPLOYER,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    ],
  });

  const profile = await prisma.studentProfile.create({
    data: { userId: mp02Ids.student, university: 'UIT', major: 'Software Engineering' },
  });
  await prisma.cv.create({
    data: {
      id: mp02Ids.cv,
      studentProfileId: profile.id,
      title: 'MP02 Browser CV',
      summary: 'CV for MP-02 browser verification',
      skills: ['TypeScript', 'NestJS'],
      isDefault: true,
    },
  });

  await prisma.company.create({
    data: {
      id: mp02Ids.company,
      name: 'MP02 Browser Company',
      taxId: 'MP02-BROWSER-TEST',
      verificationStatus: CompanyVerificationStatus.VERIFIED,
    },
  });
  await prisma.companyMember.create({
    data: {
      companyId: mp02Ids.company,
      userId: mp02Ids.hr,
      role: CompanyMemberRole.OWNER,
      status: CompanyMemberStatus.ACTIVE,
    },
  });
  await prisma.companyBranch.create({
    data: {
      id: mp02Ids.branch,
      companyId: mp02Ids.company,
      branchName: 'MP02 HQ',
      addressLine: '1 Test Road',
      city: 'Ho Chi Minh City',
    },
  });

  await prisma.jobPosting.createMany({
    data: [
      {
        id: mp02Ids.jobA,
        companyId: mp02Ids.company,
        branchId: mp02Ids.branch,
        title: 'MP02 Browser Job A',
        description: 'MP-02 browser smoke fixture job A',
        industry: 'Software',
        type: JobType.INTERNSHIP,
        skills: ['TypeScript'],
        quantity: 2,
        deadline: new Date(Date.now() + 365 * 86_400_000),
        status: JobStatus.OPEN,
      },
      {
        id: mp02Ids.jobB,
        companyId: mp02Ids.company,
        branchId: mp02Ids.branch,
        title: 'MP02 Browser Job B',
        description: 'MP-02 browser smoke fixture job B',
        industry: 'Software',
        type: JobType.INTERNSHIP,
        skills: ['TypeScript'],
        quantity: 2,
        deadline: new Date(Date.now() + 365 * 86_400_000),
        status: JobStatus.OPEN,
      },
    ],
  });

  await prisma.application.create({
    data: {
      id: mp02Ids.application,
      studentId: mp02Ids.student,
      jobId: mp02Ids.jobA,
      cvId: mp02Ids.cv,
      cvSnapshot: {
        fullName: 'MP02 Browser Student',
        email: mp02Emails.student,
        skills: ['TypeScript', 'NestJS'],
      },
      status: 'ACCEPTED',
    },
  });

  await prisma.review.create({
    data: {
      id: mp02Ids.review,
      applicationId: mp02Ids.application,
      companyId: mp02Ids.company,
      studentId: mp02Ids.student,
      rating: 2,
      comment: 'MP02 Fixture Review: Cần cải thiện quy trình phỏng vấn.',
      visibility: ReviewVisibility.VISIBLE,
    },
  });
}

if (require.main === module) {
  const action = process.argv[2];
  (action === 'seed' ? seed() : action === 'cleanup' ? cleanup() : Promise.reject(new Error('Use seed or cleanup.')))
    .finally(() => prisma.$disconnect());
}
