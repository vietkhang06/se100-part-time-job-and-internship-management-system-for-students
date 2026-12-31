import 'dotenv/config';
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DAY_MS = 24 * 60 * 60 * 1000;

function stableId(kind: string, key: string): string {
  const hex = createHash('sha256').update(`campusjob-m05-demo-v1:${kind}:${key}`).digest('hex').slice(0, 32).split('');
  hex[12] = '4';
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function assertSafeTarget(): void {
  if (process.env.NODE_ENV !== 'development' || process.env.CAMPUSJOB_DEMO_SEED !== 'YES') {
    throw new Error('Refusing to seed M05 demo data: require NODE_ENV=development and CAMPUSJOB_DEMO_SEED=YES.');
  }
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error('DATABASE_URL is missing.');
  const url = new URL(rawUrl);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase()) || databaseName !== 'campusjob') {
    throw new Error(`Refusing to seed ${url.hostname}/${databaseName}; only localhost database "campusjob" is allowed.`);
  }
}

async function requireUser(email: string) {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, fullName: true } });
  if (!user) throw new Error(`Seed the core demo pack first; account not found: ${email}`);
  return user;
}

async function main() {
  assertSafeTarget();
  const now = new Date();
  const admin = await requireUser('admin@campusjob.example.test');
  const students = await Promise.all([
    requireUser('student001@campusjob.example.test'),
    requireUser('student002@campusjob.example.test'),
    requireUser('student003@campusjob.example.test'),
    requireUser('student004@campusjob.example.test'),
    requireUser('student005@campusjob.example.test'),
    requireUser('student006@campusjob.example.test'),
  ]);
  const companies = await Promise.all([
    prisma.company.findUnique({ where: { taxId: 'CJ-MOCK-CO003' }, select: { id: true, name: true } }),
  ]);
  const reviewCompany = companies[0];
  if (!reviewCompany) throw new Error('Seed the core demo pack first; company CJ-MOCK-CO003 not found.');

  const targetStudent = students[5];
  const warningStudent = students[4];
  const reportSpecs = [
    {
      key: 'student-lock-incident-1', reporterId: students[0].id, targetId: targetStudent.id,
      targetLabel: targetStudent.fullName, reason: 'SPAM' as const,
      description: 'Báo cáo demo: tài khoản gửi cùng một nội dung tuyển cộng tác viên vào nhiều tin liên tiếp trong một buổi. Nội dung mẫu phục vụ kiểm thử hồ sơ vi phạm.',
      status: 'RESOLVED' as const, ageDays: 110, resolved: true,
    },
    {
      key: 'student-lock-incident-2', reporterId: students[1].id, targetId: targetStudent.id,
      targetLabel: targetStudent.fullName, reason: 'HARASSMENT' as const,
      description: 'Báo cáo demo: tin nhắn trao đổi sau ứng tuyển có lời lẽ gây áp lực, không phù hợp quy tắc giao tiếp. Đây là tình huống giả lập để xem lịch sử xử lý.',
      status: 'RESOLVED' as const, ageDays: 65, resolved: true,
    },
    {
      key: 'student-lock-incident-3', reporterId: students[2].id, targetId: targetStudent.id,
      targetLabel: targetStudent.fullName, reason: 'FAKE_INFORMATION' as const,
      description: 'Báo cáo demo: thông tin kinh nghiệm được khai báo trong hồ sơ ứng tuyển không khớp nội dung xác minh kèm theo. Tệp và nội dung chỉ là dữ liệu giả lập.',
      status: 'RESOLVED' as const, ageDays: 24, resolved: true,
    },
    {
      key: 'company-verdict-ready', reporterId: students[3].id, targetId: reviewCompany.id,
      targetLabel: reviewCompany.name, reason: 'FAKE_INFORMATION' as const,
      description: 'Báo cáo demo: nội dung tin tuyển dụng mô tả thời gian làm việc và mức hỗ trợ khác với thông tin phản hồi sau vòng trao đổi. Cần đối chiếu bằng chứng trước khi ra phán quyết.',
      status: 'SUBSTANTIATED' as const, ageDays: 2, resolved: false,
    },
    {
      key: 'student-warning-history', reporterId: students[0].id, targetId: warningStudent.id,
      targetLabel: warningStudent.fullName, reason: 'INAPPROPRIATE_CONTENT' as const,
      description: 'Báo cáo demo: nội dung trao đổi có ngôn từ thiếu chuyên nghiệp. Quản trị viên đã ghi nhận cảnh cáo và thu hồi sau khi hai bên hoàn tất xác minh.',
      status: 'RESOLVED' as const, ageDays: 55, resolved: true,
    },
  ];

  const reportIds = new Map<string, string>();
  for (const spec of reportSpecs) {
    const id = stableId('report', spec.key);
    const createdAt = new Date(now.getTime() - spec.ageDays * DAY_MS);
    const moderatedAt = spec.status === 'SUBSTANTIATED' ? new Date(now.getTime() - DAY_MS) : createdAt;
    const resolvedAt = spec.resolved ? new Date(createdAt.getTime() + DAY_MS) : null;
    await prisma.violationReport.upsert({
      where: { id },
      update: {
        reporterId: spec.reporterId, targetType: spec.targetId === reviewCompany.id ? 'COMPANY' : 'STUDENT',
        targetId: spec.targetId, targetLabel: spec.targetLabel, reason: spec.reason,
        description: spec.description, status: spec.status, openKey: null,
        moderatedAt, resolvedAt, createdAt,
      },
      create: {
        id, reporterId: spec.reporterId,
        targetType: spec.targetId === reviewCompany.id ? 'COMPANY' : 'STUDENT',
        targetId: spec.targetId, targetLabel: spec.targetLabel, reason: spec.reason,
        description: spec.description, status: spec.status, openKey: null,
        moderatedAt, resolvedAt, createdAt,
      },
    });
    reportIds.set(spec.key, id);
  }

  const evidence = [
    { key: 'company-verdict-chat', reportKey: 'company-verdict-ready', url: 'https://example.test/campusjob-demo/evidence/response-timeline.png', note: 'Ảnh trao đổi mẫu; dùng để đối chiếu thời điểm phản hồi.' },
    { key: 'company-verdict-post', reportKey: 'company-verdict-ready', url: 'https://example.test/campusjob-demo/evidence/job-details.pdf', note: 'Bản mô tả tin tuyển dụng mẫu được lưu cùng báo cáo.' },
    { key: 'student-lock-proof', reportKey: 'student-lock-incident-3', url: 'https://example.test/campusjob-demo/evidence/profile-claim.png', note: 'Ảnh hồ sơ giả lập, không chứa thông tin cá nhân thật.' },
  ];
  for (const item of evidence) {
    const id = stableId('evidence', item.key);
    await prisma.violationEvidence.upsert({
      where: { id },
      update: { reportId: reportIds.get(item.reportKey)!, kind: 'URL', url: item.url, note: item.note, storageKey: null, fileName: null },
      create: { id, reportId: reportIds.get(item.reportKey)!, kind: 'URL', url: item.url, note: item.note },
    });
  }

  const activeReportId = reportIds.get('student-lock-incident-3')!;
  const activeSanctionId = stableId('sanction', 'student-active-application-lock');
  const activeStartsAt = new Date(now.getTime() - DAY_MS);
  const activeEndsAt = new Date(now.getTime() + 29 * DAY_MS);
  await prisma.sanction.upsert({
    where: { id: activeSanctionId },
    update: {
      reportId: activeReportId, targetType: 'STUDENT', targetId: targetStudent.id,
      type: 'APPLICATION_LOCK', status: 'ACTIVE', reason: 'Khóa ứng tuyển 30 ngày theo lịch sử ba báo cáo có căn cứ trong 180 ngày (kịch bản demo).',
      startsAt: activeStartsAt, endsAt: activeEndsAt, imposedBy: admin.id,
      liftedBy: null, liftedAt: null, liftReason: null,
    },
    create: {
      id: activeSanctionId, reportId: activeReportId, targetType: 'STUDENT', targetId: targetStudent.id,
      type: 'APPLICATION_LOCK', status: 'ACTIVE', reason: 'Khóa ứng tuyển 30 ngày theo lịch sử ba báo cáo có căn cứ trong 180 ngày (kịch bản demo).',
      startsAt: activeStartsAt, endsAt: activeEndsAt, imposedBy: admin.id,
    },
  });
  await prisma.sanctionEvent.upsert({
    where: { id: stableId('sanction-event', 'student-active-application-lock-applied') },
    update: { sanctionId: activeSanctionId, action: 'APPLIED', actorId: admin.id, note: 'Áp dụng trong dữ liệu demo; có ba báo cáo có căn cứ trong cửa sổ 180 ngày.', createdAt: activeStartsAt },
    create: { id: stableId('sanction-event', 'student-active-application-lock-applied'), sanctionId: activeSanctionId, action: 'APPLIED', actorId: admin.id, note: 'Áp dụng trong dữ liệu demo; có ba báo cáo có căn cứ trong cửa sổ 180 ngày.', createdAt: activeStartsAt },
  });

  const liftedReportId = reportIds.get('student-warning-history')!;
  const liftedSanctionId = stableId('sanction', 'student-lifted-warning');
  const liftedStartsAt = new Date(now.getTime() - 40 * DAY_MS);
  const liftedAt = new Date(now.getTime() - 12 * DAY_MS);
  await prisma.sanction.upsert({
    where: { id: liftedSanctionId },
    update: {
      reportId: liftedReportId, targetType: 'STUDENT', targetId: warningStudent.id,
      type: 'WARNING', status: 'LIFTED', reason: 'Cảnh cáo ghi nhận trong kịch bản demo sau khi thẩm tra nội dung trao đổi.',
      startsAt: liftedStartsAt, endsAt: null, imposedBy: admin.id,
      liftedBy: admin.id, liftedAt, liftReason: 'Đã xác minh lại ngữ cảnh trao đổi; thu hồi cảnh cáo theo kết quả rà soát.',
    },
    create: {
      id: liftedSanctionId, reportId: liftedReportId, targetType: 'STUDENT', targetId: warningStudent.id,
      type: 'WARNING', status: 'LIFTED', reason: 'Cảnh cáo ghi nhận trong kịch bản demo sau khi thẩm tra nội dung trao đổi.',
      startsAt: liftedStartsAt, endsAt: null, imposedBy: admin.id,
      liftedBy: admin.id, liftedAt, liftReason: 'Đã xác minh lại ngữ cảnh trao đổi; thu hồi cảnh cáo theo kết quả rà soát.',
    },
  });
  for (const event of [
    { key: 'warning-applied', action: 'APPLIED', actorId: admin.id, note: 'Ghi nhận cảnh cáo trong kịch bản demo.', createdAt: liftedStartsAt },
    { key: 'warning-lifted', action: 'LIFTED', actorId: admin.id, note: 'Đã xác minh lại ngữ cảnh trao đổi; thu hồi cảnh cáo theo kết quả rà soát.', createdAt: liftedAt },
  ]) {
    const id = stableId('sanction-event', event.key);
    await prisma.sanctionEvent.upsert({
      where: { id },
      update: { sanctionId: liftedSanctionId, action: event.action, actorId: event.actorId, note: event.note, createdAt: event.createdAt },
      create: { id, sanctionId: liftedSanctionId, action: event.action, actorId: event.actorId, note: event.note, createdAt: event.createdAt },
    });
  }

  console.log('Seeded M05 demo: 1 report awaiting verdict, 1 active 30-day application lock, 1 lifted warning, and evidence/history.');
  console.log(`Active sanction target: ${targetStudent.fullName}; lifted sanction target: ${warningStudent.fullName}; pending verdict target: ${reviewCompany.name}.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
