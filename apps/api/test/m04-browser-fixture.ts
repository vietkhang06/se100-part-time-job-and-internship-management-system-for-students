import { PrismaClient, CompanyMemberRole, CompanyMemberStatus, CompanyVerificationStatus, JobStatus, JobType, UserRole, UserStatus } from '@prisma/client';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';

const raw = process.env.M04_TEST_DATABASE_URL;
if (!raw) throw new Error('M04_TEST_DATABASE_URL is required.');
const target = new URL(raw);
if (!['localhost', '127.0.0.1'].includes(target.hostname) || target.pathname !== '/campusjob_m04_test') {
  throw new Error('Browser fixture only supports the local campusjob_m04_test database.');
}
process.env.DATABASE_URL = raw;

const prisma = new PrismaClient();
const ids = {
  student: '10000000-0000-4000-8000-000000000001',
  hr: '10000000-0000-4000-8000-000000000002',
  company: '10000000-0000-4000-8000-000000000003',
  branch: '10000000-0000-4000-8000-000000000004',
  job: '10000000-0000-4000-8000-000000000005',
  cv: '10000000-0000-4000-8000-000000000006',
};

async function cleanup() {
  await prisma.m04EventOutbox.deleteMany({ where: { OR: [{ maNguoiThucHien: { in: [ids.student, ids.hr] } }, { maNguoiNhan: { in: [ids.student, ids.hr] } }] } });
  await prisma.notification.deleteMany({ where: { maNguoiNhan: { in: [ids.student, ids.hr] } } });
  await prisma.application.deleteMany({ where: { OR: [{ maTaiKhoanSinhVien: ids.student }, { maTin: ids.job }] } });
  await prisma.jobPosting.deleteMany({ where: { maTin: ids.job } });
  await prisma.company.deleteMany({ where: { maDoanhNghiep: ids.company } });
  await prisma.user.deleteMany({ where: { maTaiKhoan: { in: [ids.student, ids.hr] } } });
}

async function seed() {
  await cleanup();
  const matKhauBam = await PasswordHasher.hash('CampusJob1!');
  await prisma.user.createMany({ data: [
    { maTaiKhoan: ids.student, email: 'm04-browser-student@example.test', hoTen: 'Browser Student', matKhauBam, vaiTro: UserRole.STUDENT, trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
    { maTaiKhoan: ids.hr, email: 'm04-browser-hr@example.test', hoTen: 'Browser HR', matKhauBam, vaiTro: UserRole.EMPLOYER, trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
  ] });
  const profile = await prisma.studentProfile.create({ data: { maTaiKhoan: ids.student, truong: 'UIT', chuyenNganh: 'Software Engineering' } });
  await prisma.cv.create({ data: { maCV: ids.cv, maHoSo: profile.maHoSo, tenCV: 'Browser CV', tomTat: 'CV for browser smoke', kyNang: ['TypeScript', 'NestJS'], macDinh: true } });
  await prisma.company.create({ data: { maDoanhNghiep: ids.company, tenDoanhNghiep: 'Browser Test Company', maSoThue: 'M04-BROWSER-TEST', trangThaiXacThuc: CompanyVerificationStatus.VERIFIED } });
  await prisma.companyMember.create({ data: { maDoanhNghiep: ids.company, maTaiKhoan: ids.hr, vaiTro: CompanyMemberRole.OWNER, trangThai: CompanyMemberStatus.ACTIVE } });
  await prisma.companyBranch.create({ data: { maChiNhanh: ids.branch, maDoanhNghiep: ids.company, tenChiNhanh: 'Browser HQ', diaChi: '1 Test Road', thanhPho: 'Ho Chi Minh City' } });
  await prisma.jobPosting.create({ data: { maTin: ids.job, maDoanhNghiep: ids.company, maChiNhanh: ids.branch, tieuDe: 'M04 Browser Test Job', moTa: 'Browser smoke fixture', nganhNghe: 'Software', loaiCongViec: JobType.INTERNSHIP, kyNangYeuCau: ['TypeScript'], soLuongTuyen: 1, hanNop: new Date('2035-12-31T00:00:00.000Z'), trangThai: JobStatus.OPEN } });
}

const action = process.argv[2];
(action === 'seed' ? seed() : action === 'cleanup' ? cleanup() : Promise.reject(new Error('Use seed or cleanup.')))
  .finally(() => prisma.$disconnect());
