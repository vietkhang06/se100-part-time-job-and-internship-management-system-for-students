import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  CompanyMemberRole, CompanyMemberStatus, CompanyVerificationStatus,
  JobStatus, JobType, UserRole, UserStatus,
} from '@prisma/client';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-app';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import { PrismaService } from '../src/shared/database/prisma.service';

describe('S6-M04-01 production AppModule E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tag = `m04-e2e-${randomUUID()}`;
  const password = 'CampusJob1!';
  const ids = { student: randomUUID(), otherStudent: randomUUID(), hr: randomUUID(), otherHr: randomUUID() };
  const danhSachMaTin: string[] = [];
  let maCV: string;
  let otherCvId: string;
  let primaryJobId: string;
  const ineligibleJobIds: string[] = [];

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const waitFor = async (condition: () => Promise<boolean>, timeoutMs = 5000) => {
    const hanNop = Date.now() + timeoutMs;
    while (!(await condition())) {
      if (Date.now() >= hanNop) throw new Error('Timed out waiting for persisted side effect.');
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
  const login = async (email: string) => {
    const response = await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ email, password }).expect(200);
    return response.body.accessToken as string;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApplication(app);
    await app.init();
    prisma = app.get(PrismaService);

    const matKhauBam = await PasswordHasher.hash(password);
    await prisma.user.createMany({ data: [
      { maTaiKhoan: ids.student, email: `${tag}-student@example.test`, hoTen: 'M04 Student', matKhauBam, vaiTro: UserRole.STUDENT, trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
      { maTaiKhoan: ids.otherStudent, email: `${tag}-student-2@example.test`, hoTen: 'Other Student', matKhauBam, vaiTro: UserRole.STUDENT, trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
      { maTaiKhoan: ids.hr, email: `${tag}-hr@example.test`, hoTen: 'M04 HR', matKhauBam, vaiTro: UserRole.EMPLOYER, trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
      { maTaiKhoan: ids.otherHr, email: `${tag}-hr-2@example.test`, hoTen: 'Other HR', matKhauBam, vaiTro: UserRole.EMPLOYER, trangThai: UserStatus.ACTIVE, thoiDiemXacMinhEmail: new Date() },
    ] });
    const studentProfile = await prisma.studentProfile.create({ data: { maTaiKhoan: ids.student, truong: 'UIT' } });
    const otherProfile = await prisma.studentProfile.create({ data: { maTaiKhoan: ids.otherStudent, truong: 'UIT' } });
    maCV = randomUUID(); otherCvId = randomUUID();
    await prisma.cv.createMany({ data: [
      { maCV: maCV, maHoSo: studentProfile.maHoSo, tenCV: 'Original CV', tomTat: 'Snapshot source', kyNang: ['TypeScript', 'NestJS'] },
      { maCV: otherCvId, maHoSo: otherProfile.maHoSo, tenCV: 'Other CV', kyNang: ['Java'] },
    ] });

    const company = await prisma.company.create({ data: { tenDoanhNghiep: `${tag} Company`, maSoThue: `${tag}-tax`, trangThaiXacThuc: CompanyVerificationStatus.VERIFIED } });
    const otherCompany = await prisma.company.create({ data: { tenDoanhNghiep: `${tag} Other Company`, maSoThue: `${tag}-tax-2`, trangThaiXacThuc: CompanyVerificationStatus.VERIFIED } });
    const unverifiedCompany = await prisma.company.create({ data: { tenDoanhNghiep: `${tag} Unverified Company`, maSoThue: `${tag}-tax-3`, trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW } });
    await prisma.companyMember.createMany({ data: [
      { maDoanhNghiep: company.maDoanhNghiep, maTaiKhoan: ids.hr, vaiTro: CompanyMemberRole.OWNER, trangThai: CompanyMemberStatus.ACTIVE },
      { maDoanhNghiep: otherCompany.maDoanhNghiep, maTaiKhoan: ids.otherHr, vaiTro: CompanyMemberRole.OWNER, trangThai: CompanyMemberStatus.ACTIVE },
    ] });
    const branch = await prisma.companyBranch.create({ data: { maDoanhNghiep: company.maDoanhNghiep, tenChiNhanh: 'HQ', diaChi: '1 Test Road', thanhPho: 'Ho Chi Minh City' } });
    const otherBranch = await prisma.companyBranch.create({ data: { maDoanhNghiep: otherCompany.maDoanhNghiep, tenChiNhanh: 'HQ', diaChi: '2 Test Road', thanhPho: 'Ho Chi Minh City' } });
    const unverifiedBranch = await prisma.companyBranch.create({ data: { maDoanhNghiep: unverifiedCompany.maDoanhNghiep, tenChiNhanh: 'HQ', diaChi: '3 Test Road', thanhPho: 'Ho Chi Minh City' } });
    primaryJobId = randomUUID();
    const baseJob = { moTa: 'Production M04 E2E fixture', nganhNghe: 'Software', loaiCongViec: JobType.INTERNSHIP,
      kyNangYeuCau: ['TypeScript'], soLuongTuyen: 1, hanNop: new Date('2035-12-31T00:00:00.000Z'), trangThai: JobStatus.OPEN };
    const jobs = [
      { maTin: primaryJobId, maDoanhNghiep: company.maDoanhNghiep, maChiNhanh: branch.maChiNhanh, tieuDe: 'Primary E2E Job', ...baseJob },
      ...Array.from({ length: 6 }, (_, index) => ({ maTin: randomUUID(), maDoanhNghiep: company.maDoanhNghiep, maChiNhanh: branch.maChiNhanh, tieuDe: `Quota Job ${index + 1}`, ...baseJob })),
      { maTin: randomUUID(), maDoanhNghiep: otherCompany.maDoanhNghiep, maChiNhanh: otherBranch.maChiNhanh, tieuDe: 'Other Company Job', ...baseJob },
      { maTin: randomUUID(), maDoanhNghiep: company.maDoanhNghiep, maChiNhanh: branch.maChiNhanh, tieuDe: 'Pending Job', ...baseJob, trangThai: JobStatus.PENDING_APPROVAL },
      { maTin: randomUUID(), maDoanhNghiep: company.maDoanhNghiep, maChiNhanh: branch.maChiNhanh, tieuDe: 'Paused Job', ...baseJob, trangThai: JobStatus.PAUSED },
      { maTin: randomUUID(), maDoanhNghiep: company.maDoanhNghiep, maChiNhanh: branch.maChiNhanh, tieuDe: 'Closed Job', ...baseJob, trangThai: JobStatus.CLOSED },
      { maTin: randomUUID(), maDoanhNghiep: company.maDoanhNghiep, maChiNhanh: branch.maChiNhanh, tieuDe: 'Expired Job', ...baseJob, hanNop: new Date('2020-01-01T00:00:00.000Z') },
      { maTin: randomUUID(), maDoanhNghiep: unverifiedCompany.maDoanhNghiep, maChiNhanh: unverifiedBranch.maChiNhanh, tieuDe: 'Unverified Company Job', ...baseJob },
    ];
    ineligibleJobIds.push(...jobs.slice(-5).map((job) => job.maTin));
    danhSachMaTin.push(...jobs.map((job) => job.maTin));
    await prisma.jobPosting.createMany({ data: jobs });
  });

  afterAll(async () => {
    await prisma.review.deleteMany({ where: { maTaiKhoanSinhVien: { in: [ids.student, ids.otherStudent] } } });
    await prisma.m04EventOutbox.deleteMany({ where: { OR: [
      { maNguoiThucHien: { in: Object.values(ids) } }, { maNguoiNhan: { in: Object.values(ids) } },
    ] } });
    await prisma.notification.deleteMany({ where: { maNguoiNhan: { in: Object.values(ids) } } });
    await prisma.application.deleteMany({ where: { OR: [{ maTaiKhoanSinhVien: { in: [ids.student, ids.otherStudent] } }, { maTin: { in: danhSachMaTin } }] } });
    await prisma.jobPosting.deleteMany({ where: { maTin: { in: danhSachMaTin } } });
    await prisma.company.deleteMany({ where: { maSoThue: { startsWith: tag } } });
    await prisma.user.deleteMany({ where: { maTaiKhoan: { in: Object.values(ids) } } });
    await app.close();
  });

  it.each(['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'WITHDRAWN', 'ACCEPTED', 'REJECTED'] as const)(
    'enforces review ownership, eligibility and uniqueness for %s through production AppModule', async status => {
      const [token, stranger] = await Promise.all([
        login(`${tag}-student-2@example.test`), login(`${tag}-student@example.test`),
      ]);
      const application = await prisma.application.create({ data: {
        maTaiKhoanSinhVien: ids.otherStudent, maTin: primaryJobId, maCV: otherCvId, banChupCV: {}, trangThai: status,
      } });
      const review = (actor: string, maPhieu = application.maPhieu) => request(app.getHttpServer())
        .post('/api/v1/reviews').set(auth(actor)).send({ maPhieu, soSao: 4 });
      try {
        await review(stranger).expect(404);
        await review(token, randomUUID()).expect(404);
        await request(app.getHttpServer()).post('/api/v1/reviews').set(auth(token)).send({ soSao: 4 }).expect(400);
        if (status === 'ACCEPTED' || status === 'REJECTED') {
          const responses = await Promise.all([review(token), review(token)]);
          expect(responses.map(r => r.status).sort()).toEqual([201, 409]);
          expect(responses.find(r => r.status === 409)?.body.code).toBe('REVIEW_ALREADY_EXISTS');
          expect(await prisma.review.count({ where: { maPhieu: application.maPhieu } })).toBe(1);
        } else {
          const rejected = await review(token).expect(409);
          expect(rejected.body.code).toBe('REVIEW_NOT_ELIGIBLE');
          expect(await prisma.review.count({ where: { maPhieu: application.maPhieu } })).toBe(0);
        }
      } finally {
        await prisma.review.deleteMany({ where: { maPhieu: application.maPhieu } });
        await prisma.application.delete({ where: { maPhieu: application.maPhieu } });
      }
    },
  );

  it('runs submit → review → interview → reschedule → result through real adapters and M05', async () => {
    const [studentToken, otherStudentToken, hrToken, otherHrToken] = await Promise.all([
      login(`${tag}-student@example.test`), login(`${tag}-student-2@example.test`),
      login(`${tag}-hr@example.test`), login(`${tag}-hr-2@example.test`),
    ]);

    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`).send({ maCV }).expect(401);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(hrToken)).send({ maCV }).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ maCV, maTaiKhoanSinhVien: ids.otherStudent }).expect(400);
    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ maCV: otherCvId }).expect(404);

    const submitted = await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ maCV, thuGioiThieu: 'Production E2E' }).expect(201);
    const maPhieu = submitted.body.maPhieu as string;
    await prisma.cv.update({ where: { maCV: maCV }, data: { tenCV: 'Changed source CV' } });

    const detail = await request(app.getHttpServer()).get(`/api/v1/applications/me/${maPhieu}`)
      .set(auth(studentToken)).expect(200);
    expect(detail.body.banChupCV.title).toBe('Original CV');
    await request(app.getHttpServer()).get(`/api/v1/applications/me/${maPhieu}`)
      .set(auth(otherStudentToken)).expect(404);
    await request(app.getHttpServer()).get(`/api/v1/employer/applications/${maPhieu}`)
      .set(auth(otherHrToken)).expect(403);

    await request(app.getHttpServer()).patch(`/api/v1/employer/applications/${maPhieu}/viewed`)
      .set(auth(hrToken)).expect(200);
    await request(app.getHttpServer()).post(`/api/v1/employer/applications/${maPhieu}/interviews`)
      .set(auth(hrToken)).send({ thoiGian: '2020-01-01T10:00:00+07:00', hinhThuc: 'ONLINE', diaDiemHoacLienKet: 'https://example.test/room' }).expect(409);
    expect(await prisma.interview.count({ where: { maPhieu } })).toBe(0);

    const invited = await request(app.getHttpServer()).post(`/api/v1/employer/applications/${maPhieu}/interviews`)
      .set(auth(hrToken)).send({ thoiGian: '2035-06-10T10:00:00+07:00', hinhThuc: 'ONLINE', diaDiemHoacLienKet: 'https://example.test/room' }).expect(201);
    const maPhongVan = invited.body.maPhongVan as string;
    await request(app.getHttpServer()).post(`/api/v1/interviews/${maPhongVan}/confirm`).set(auth(otherStudentToken)).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${maPhongVan}/confirm`).set(auth(studentToken)).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${maPhongVan}/change-request`)
      .set(auth(studentToken)).send({ thoiDiemDeXuatDoiLich: '2035-06-11T10:00:00+07:00', loiNhan: 'Need another day' }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/interviews/${maPhongVan}/change-request`)
      .set(auth(studentToken)).send({ thoiDiemDeXuatDoiLich: '2035-06-12T10:00:00+07:00' }).expect(409);
    await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${maPhongVan}/change-request`)
      .set(auth(hrToken)).send({ ketQua: 'APPROVED' }).expect(200);

    await prisma.interview.update({ where: { maPhongVan: maPhongVan }, data: { thoiGian: new Date('2026-01-01T00:00:00.000Z') } });
    await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${maPhongVan}/result`)
      .set(auth(hrToken)).send({ ketQua: 'ACCEPTED' }).expect(200);
    await request(app.getHttpServer()).patch(`/api/v1/employer/interviews/${maPhongVan}/result`)
      .set(auth(hrToken)).send({ ketQua: 'REJECTED', lyDo: 'duplicate' }).expect(409);

    const stored = await prisma.application.findUniqueOrThrow({ where: { maPhieu: maPhieu }, include: { statusHistory: true } });
    expect(stored.trangThai).toBe('ACCEPTED');
    expect(stored.statusHistory.map((item) => item.trangThaiSau)).toEqual(['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', 'ACCEPTED']);
    await waitFor(async () => await prisma.jobCloseSuggestion.count({ where: { maTin: primaryJobId } }) === 1);
    await waitFor(async () => await prisma.notification.count({
      where: { maNguoiNhan: { in: [ids.student, ids.hr] } },
    }) >= 5);
    expect(await prisma.jobCloseSuggestion.count({ where: { maTin: primaryJobId } })).toBe(1);
    expect((await prisma.jobPosting.findUniqueOrThrow({ where: { maTin: primaryJobId } })).trangThai).toBe(JobStatus.OPEN);
    expect(await prisma.notification.count({ where: { maNguoiNhan: ids.otherHr } })).toBe(0);
    expect(await prisma.notification.count({ where: { maNguoiNhan: { in: [ids.student, ids.hr] } } })).toBeGreaterThanOrEqual(5);
    expect(await prisma.m04EventOutbox.count({ where: { maNguoiThucHien: { in: [ids.student, ids.hr] }, thoiDiemPhatHanh: null } })).toBe(0);

    await request(app.getHttpServer()).post(`/api/v1/jobs/${primaryJobId}/apply`)
      .set(auth(studentToken)).send({ maCV }).expect(409);
  });

  it('rejects every ineligible production job/company without persistence side effects', async () => {
    const studentToken = await login(`${tag}-student-2@example.test`);
    for (const maTin of ineligibleJobIds) {
      await request(app.getHttpServer()).post(`/api/v1/jobs/${maTin}/apply`)
        .set(auth(studentToken)).send({ maCV: otherCvId }).expect(409);
    }
    expect(await prisma.application.count({ where: {
      maTaiKhoanSinhVien: ids.otherStudent, maTin: { in: ineligibleJobIds },
    } })).toBe(0);
    expect(await prisma.applicationStatusHistory.count({ where: {
      application: { maTaiKhoanSinhVien: ids.otherStudent, maTin: { in: ineligibleJobIds } },
    } })).toBe(0);
  });

  it('holds the five-active-application quota under concurrent HTTP requests', async () => {
    const studentToken = await login(`${tag}-student@example.test`);
    const quotaJobs = danhSachMaTin.slice(1, 7);
    for (const maTin of quotaJobs.slice(0, 4)) {
      await request(app.getHttpServer()).post(`/api/v1/jobs/${maTin}/apply`).set(auth(studentToken)).send({ maCV }).expect(201);
    }
    const responses = await Promise.all(quotaJobs.slice(4).map((maTin) =>
      request(app.getHttpServer()).post(`/api/v1/jobs/${maTin}/apply`).set(auth(studentToken)).send({ maCV }),
    ));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.application.count({ where: {
      maTaiKhoanSinhVien: ids.student, trangThai: { in: ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED'] },
    } })).toBe(5);
  });

  it.each([
    [UserStatus.SUSPENDED, 'ACCOUNT_SUSPENDED'],
    [UserStatus.LOCKED, 'ACCOUNT_LOCKED'],
  ])('blocks %s accounts on the production M03, M04 and M05 routes', async (status, code) => {
    const studentToken = await login(`${tag}-student-2@example.test`);
    await prisma.user.update({ where: { maTaiKhoan: ids.otherStudent }, data: { trangThai: status } });
    try {
      const http = request(app.getHttpServer());
      const results = await Promise.all([
        http.get('/api/v1/student/saved-jobs').set(auth(studentToken)).expect(403),
        http.post(`/api/v1/jobs/${primaryJobId}/apply`)
          .set(auth(studentToken)).send({ maCV: otherCvId }).expect(403),
        http.get('/api/v1/notifications').set(auth(studentToken)).expect(403),
      ]);
      expect(results.map((result) => result.body.code)).toEqual([code, code, code]);
    } finally {
      await prisma.user.update({
        where: { maTaiKhoan: ids.otherStudent }, data: { trangThai: UserStatus.ACTIVE },
      });
    }
  });
});
