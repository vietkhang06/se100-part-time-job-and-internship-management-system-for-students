import { browserIds as ids, browserJobs, browserEmails } from './m04-browser-data';
import { PrismaClient, CompanyMemberRole, CompanyMemberStatus, CompanyVerificationStatus, JobStatus, JobType, UserRole, UserStatus } from '@prisma/client';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';

const raw = process.env.M04_TEST_DATABASE_URL;
if (!raw) throw new Error('M04_TEST_DATABASE_URL is required.');
const target = new URL(raw);
if (!['postgresql:', 'postgres:'].includes(target.protocol) || target.searchParams.has('options') ||
    (target.searchParams.get('schema') || 'public') !== 'public' ||
    !['localhost', '127.0.0.1'].includes(target.hostname) || !/^\/campusjob_m04(?:_pr93(?:_[a-z0-9]+)*)?_test$/.test(target.pathname)) {
  throw new Error('Browser fixture only supports a designated local M04 browser test database.');
}
process.env.DATABASE_URL = raw;

const prisma = new PrismaClient();
const quotaJobIds = browserJobs.map(job => job.id);

async function cleanup() {
  await prisma.m04EventOutbox.deleteMany({ where: { OR: [{ actorId: { in: [ids.student, ids.hr] } }, { recipientId: { in: [ids.student, ids.hr] } }] } });
  await prisma.notification.deleteMany({ where: { recipientId: { in: [ids.student, ids.hr] } } });
  await prisma.application.deleteMany({ where: { OR: [{ studentId: ids.student }, { jobId: { in: quotaJobIds } }] } });
  await prisma.jobPosting.deleteMany({ where: { id: { in: quotaJobIds } } });
  await prisma.company.deleteMany({ where: { id: ids.company } });
  await prisma.user.deleteMany({ where: { id: { in: [ids.student, ids.hr] } } });
}

async function seed() {
  await cleanup();
  const password = process.env.M04_BROWSER_PASSWORD;
  if (password) return seedUsers(await PasswordHasher.hash(password));
  // Preserve the existing local credential used by the older FIN browser tests.
  const passwordHash = await PasswordHasher.hash('CampusJob1!');
  return seedUsers(passwordHash);
}

async function seedUsers(passwordHash: string) {
  await prisma.user.createMany({ data: [
    { id: ids.student, email: browserEmails.student, fullName: 'Browser Student', passwordHash, role: UserRole.STUDENT, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
    { id: ids.hr, email: browserEmails.hr, fullName: 'Browser HR', passwordHash, role: UserRole.EMPLOYER, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
  ] });
  const profile = await prisma.studentProfile.create({ data: { userId: ids.student, university: 'UIT', major: 'Software Engineering' } });
  await prisma.cv.create({ data: { id: ids.cv, studentProfileId: profile.id, title: 'Browser CV', summary: 'CV for browser smoke', skills: ['TypeScript', 'NestJS'], isDefault: true } });
  await prisma.company.create({ data: { id: ids.company, name: 'Browser Test Company', taxId: 'M04-BROWSER-TEST', verificationStatus: CompanyVerificationStatus.VERIFIED } });
  await prisma.companyMember.create({ data: { companyId: ids.company, userId: ids.hr, role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE } });
  await prisma.companyBranch.create({ data: { id: ids.branch, companyId: ids.company, branchName: 'Browser HQ', addressLine: '1 Test Road', city: 'Ho Chi Minh City' } });
  await prisma.jobPosting.createMany({ data: browserJobs.map(({ id, title }) => ({
    id, companyId: ids.company, branchId: ids.branch,
    title,
    description: 'Browser smoke fixture', industry: 'Software', type: JobType.INTERNSHIP,
    skills: ['TypeScript'], quantity: 1, deadline: new Date(Date.now() + 365 * 86_400_000), status: JobStatus.OPEN,
  })) });
}

const action = process.argv[2];
(action === 'seed' ? seed() : action === 'cleanup' ? cleanup() : Promise.reject(new Error('Use seed or cleanup.')))
  .finally(() => prisma.$disconnect());
