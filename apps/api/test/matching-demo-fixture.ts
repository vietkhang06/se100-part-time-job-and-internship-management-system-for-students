import { PrismaClient } from '@prisma/client';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { acceptanceId } from './database-acceptance-fixture';
require('./m04-test-database.cjs');

const id = (n: number) => `51000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function main() {
  const password = process.env.UAT_LOGIN_PASSWORD;
  if (!password || password.length < 12) throw new Error('Local fixture password is required.');
  const db = new PrismaClient();
  try {
    await db.user.upsert({ where: { id: id(1) }, update: {}, create: { id: id(1), email: 'matching-student@example.test',
      fullName: 'Ứng viên Matching Demo', passwordHash: await PasswordHasher.hash(password), role: 'STUDENT', status: 'ACTIVE', emailVerifiedAt: new Date(),
      studentProfile: { create: { id: id(2), university: 'UIT', major: 'Software Engineering' } } } });
    await db.cv.upsert({ where: { id: id(3) }, update: {}, create: { id: id(3), studentProfileId: id(2), title: 'CV Java Matching Demo', isDefault: true,
      summary: '2 years experience Java backend API developer. Bachelor software engineering. Docker PostgreSQL integration testing.',
      skills: ['Java', 'Docker', 'PostgreSQL'], educations: [{ school: 'UIT', major: 'Software Engineering', degree: 'Bachelor', startDate: '2022-09' }],
      languages: [{ language: 'English', proficiency: 'B2' }], projects: [{ name: 'Backend API', description: 'Java Docker PostgreSQL integration testing' }] } });
    await db.jobPosting.upsert({ where: { id: id(4) }, update: {}, create: { id: id(4), companyId: acceptanceId(20), branchId: acceptanceId(21),
      title: 'Matching Demo — Java Backend', description: 'Java backend API developer. 2 years experience Java. Bachelor software engineering. Docker PostgreSQL integration testing.',
      industry: 'Software', type: 'INTERNSHIP', skills: ['Java', 'JavaScript'], preferredSkills: ['Docker'], quantity: 2,
      deadline: new Date('2035-01-01T00:00:00Z'), status: 'OPEN' } });
    console.log('Matching demo fixture ready on dedicated local DB: student, CV, job. Existing rows preserved.');
  } finally { await db.$disconnect(); }
}
void main().catch(() => { console.error('Matching demo fixture failed. Check local setup.'); process.exitCode = 1; });
