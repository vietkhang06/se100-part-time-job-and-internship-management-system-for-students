/** Temporary browser data, restricted to the dedicated acceptance database. */
import './m04-test-database.cjs';
import { PrismaClient, Prisma } from '@prisma/client';
import { acceptanceId } from './database-acceptance-fixture';

const prisma = new PrismaClient();
const fixtureId = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function run() {
  const action = process.argv[2];
  if (!['prepare', 'cleanup'].includes(action)) throw new Error('Use prepare or cleanup.');
  const [target] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
  if (target.name !== 'campusjob_m04_test') throw new Error('Unexpected database.');
  const students = Array.from({ length: 21 }, (_, i) => fixtureId(i + 1));
  if (action === 'cleanup') {
    await prisma.$transaction(async tx => {
      await tx.application.deleteMany({ where: { id: { in: students.map((_, i) => fixtureId(200 + i)) }, studentId: { in: students } } });
      await tx.user.deleteMany({ where: { id: { in: students }, email: { endsWith: '@pagination.example.test' } } });
    });
    console.log('Removed only the twenty-one pagination fixture students and applications.');
    return;
  }
  const original = await prisma.application.findUniqueOrThrow({ where: { id: acceptanceId(200) } });
  await prisma.$transaction(async tx => {
    for (let i = 0; i < students.length; i++) {
      const studentId = students[i];
      const cvId = fixtureId(100 + i);
      const fullName = `QA phân trang ${String(i + 1).padStart(2, '0')}`;
      await tx.user.upsert({ where: { id: studentId }, update: {}, create: {
        id: studentId, email: `${i + 1}@pagination.example.test`, fullName,
        passwordHash: 'not-a-login-fixture', role: 'STUDENT', status: 'ACTIVE',
        studentProfile: { create: { cvs: { create: { id: cvId, title: fullName } } } },
      } });
      await tx.application.upsert({ where: { id: fixtureId(200 + i) }, update: {}, create: {
        id: fixtureId(200 + i), studentId, jobId: acceptanceId(106), cvId,
        cvSnapshot: { ...original.cvSnapshot as object, studentId, originalCvId: cvId, fullName } as Prisma.InputJsonValue,
      } });
    }
  });
  console.log('Prepared twenty-one extra candidates for the UAT direct-application job.');
}

run().finally(() => prisma.$disconnect()).catch(() => { console.error('Pagination fixture failed.'); process.exitCode = 1; });
