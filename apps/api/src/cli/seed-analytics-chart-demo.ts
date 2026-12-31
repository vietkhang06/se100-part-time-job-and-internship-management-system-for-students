import 'dotenv/config';
import { createHash } from 'node:crypto';
import { JobStatus, JobType, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const years: Record<number, readonly number[]> = {
  2024: [2, 1, 3, 2, 4, 3, 2, 5, 4, 3, 5, 4],
  2025: [3, 2, 4, 3, 5, 4, 6, 4, 7, 5, 8, 6],
  2026: [4, 3, 5, 6, 4, 7, 6, 8, 7, 9, 8, 11],
};
const jobTypes = [JobType.PART_TIME, JobType.INTERNSHIP, JobType.FULL_TIME] as const;

function stableId(key: string): string {
  const hex = createHash('sha256').update(`campusjob-analytics-chart-demo-v1:${key}`).digest('hex').slice(0, 32).split('');
  hex[12] = '4';
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function assertSafeTarget(): void {
  if (process.env.NODE_ENV !== 'development' || process.env.CAMPUSJOB_ANALYTICS_DEMO_SEED !== 'YES') {
    throw new Error('Refusing analytics demo seed: require NODE_ENV=development and CAMPUSJOB_ANALYTICS_DEMO_SEED=YES.');
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. Load the root .env first.');
  const url = new URL(process.env.DATABASE_URL);
  const database = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase()) || database !== 'campusjob') {
    throw new Error(`Refusing to seed ${url.hostname}/${database}; only the local campusjob database is allowed.`);
  }
}

async function main(): Promise<void> {
  assertSafeTarget();
  const companies = await prisma.company.findMany({
    where: { verificationStatus: 'VERIFIED' },
    include: { branches: { where: { status: 'ACTIVE' }, orderBy: { isHeadquarter: 'desc' }, take: 1 } },
    orderBy: { id: 'asc' },
  });
  const usableCompanies = companies.filter(company => company.branches.length > 0);
  if (usableCompanies.length === 0) throw new Error('Seed the core mock data first; no verified company with an active branch was found.');

  let total = 0;
  for (const [yearText, monthlyCounts] of Object.entries(years)) {
    const year = Number(yearText);
    for (const [monthIndex, count] of monthlyCounts.entries()) {
      for (let index = 0; index < count; index += 1) {
        const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`;
        const company = usableCompanies[total % usableCompanies.length];
        const branch = company.branches[0];
        const createdAt = new Date(Date.UTC(year, monthIndex, 8 + (index % 12), 5, 0, 0));
        const type = jobTypes[(year + monthIndex + index) % jobTypes.length];
        const title = `Tin demo biểu đồ ${String(monthIndex + 1).padStart(2, '0')}/${year} · ${index + 1}`;
        await prisma.jobPosting.upsert({
          where: { id: stableId(key) },
          update: {
            companyId: company.id, branchId: branch.id, title,
            description: `Tin tuyển dụng lịch sử giả lập phục vụ kiểm thử biểu đồ tăng trưởng tháng ${monthIndex + 1}/${year}. Tin đã đóng và không nhận hồ sơ.`,
            industry: company.industry ?? 'Công nghệ thông tin', type, skills: ['Demo dữ liệu', 'Báo cáo'],
            preferredSkills: [], quantity: 1, salary: '5.000.000 - 8.000.000 VND/tháng',
            schedule: 'Lịch làm việc theo thỏa thuận', benefits: 'Dữ liệu demo nội bộ.',
            deadline: new Date(createdAt.getTime() + 45 * 86400000), status: JobStatus.CLOSED,
            hiddenByModeration: false, createdAt,
          },
          create: {
            id: stableId(key), companyId: company.id, branchId: branch.id, title,
            description: `Tin tuyển dụng lịch sử giả lập phục vụ kiểm thử biểu đồ tăng trưởng tháng ${monthIndex + 1}/${year}. Tin đã đóng và không nhận hồ sơ.`,
            industry: company.industry ?? 'Công nghệ thông tin', type, skills: ['Demo dữ liệu', 'Báo cáo'],
            preferredSkills: [], quantity: 1, salary: '5.000.000 - 8.000.000 VND/tháng',
            schedule: 'Lịch làm việc theo thỏa thuận', benefits: 'Dữ liệu demo nội bộ.',
            deadline: new Date(createdAt.getTime() + 45 * 86400000), status: JobStatus.CLOSED,
            hiddenByModeration: false, createdAt,
          },
        });
        total += 1;
      }
    }
  }
  console.log(`Analytics chart demo seed ready: ${total} closed historical job postings across 2024, 2025, and 2026.`);
}

main()
  .catch((error: unknown) => { console.error(error); process.exitCode = 1; })
  .finally(async () => prisma.$disconnect());
