import { NotFoundException } from '@nestjs/common';
import {
  CompanyVerificationStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { SearchPublicJobsUseCase } from './search-public-jobs.use-case';
import { GetPublicJobDetailUseCase } from './get-public-job-detail.use-case';
import { InMemoryJobPostingRepository } from '../../infrastructure/persistence/in-memory-job-posting.repository';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { CompanyEntity } from '../../domain/entities/company.entity';

describe('Public Jobs Use Cases (UC22–UC23 / S5-M03-03)', () => {
  let searchUseCase: SearchPublicJobsUseCase;
  let getDetailUseCase: GetPublicJobDetailUseCase;
  let jobRepo: InMemoryJobPostingRepository;
  let companyRepo: InMemoryCompanyRepository;
  let memberRepo: InMemoryCompanyMemberRepository;

  const verifiedCompanyId = 'company-verified-1';
  const unverifiedCompanyId = 'company-unverified-2';
  const futureDeadline = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const pastDeadline = new Date(Date.now() - 24 * 60 * 60 * 1000);

  beforeEach(async () => {
    jobRepo = new InMemoryJobPostingRepository();
    companyRepo = new InMemoryCompanyRepository();
    memberRepo = new InMemoryCompanyMemberRepository();

    searchUseCase = new SearchPublicJobsUseCase(jobRepo);
    getDetailUseCase = new GetPublicJobDetailUseCase(jobRepo, memberRepo);

    // Seed verified company
    await companyRepo.save(
      new CompanyEntity({
        maDoanhNghiep: verifiedCompanyId,
        tenDoanhNghiep: 'Tech Innovators',
        maSoThue: '1112223334',
        trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
      }),
    );
  });

  describe('SearchPublicJobsUseCase (UC22 Filters & Visibility)', () => {
    beforeEach(async () => {
      // Job 1: IT, Full-time, 15m - 25m, Morning
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Senior Frontend Developer',
        moTa: 'React, Next.js and Tailwind CSS expertise needed',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.FULL_TIME,
        kyNangYeuCau: ['React', 'Next.js'],
        soLuongTuyen: 2,
        luongToiThieu: 15000000,
        luongToiDa: 25000000,
        lichLamViec: 'Morning shift 8AM - 12PM',
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      // Job 2: Marketing, Part-time, 5m - 10m, Evening
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Content Creator Intern',
        moTa: 'Create engaging marketing content for social media',
        nganhNghe: 'Marketing',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['Canva', 'Copywriting'],
        soLuongTuyen: 1,
        luongToiThieu: 5000000,
        luongToiDa: 10000000,
        lichLamViec: 'Evening shift 6PM - 10PM',
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      // Job 3: IT, Internship, Negotiable salary
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Backend Node.js Intern',
        moTa: 'Backend services with NestJS and PostgreSQL',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.INTERNSHIP,
        kyNangYeuCau: ['Node.js', 'PostgreSQL'],
        soLuongTuyen: 3,
        luongThoaThuan: true,
        lichLamViec: 'Flexible hours',
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
      });

      // NON-VISIBLE JOBS (must NEVER appear in public search):
      // A: PENDING_APPROVAL
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Draft Job',
        moTa: 'Pending review',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      // B: PAUSED
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Paused Hiring',
        moTa: 'Temporarily on hold',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.PAUSED,
      });

      // C: CLOSED
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Closed Position',
        moTa: 'Hiring completed',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.CLOSED,
      });

      // D: EXPIRED (deadline in the past)
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Expired Position',
        moTa: 'Past deadline',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: pastDeadline,
        trangThai: JobStatus.OPEN,
      });

      // E: Hidden by moderation
      await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Violating Post',
        moTa: 'Hidden post',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
        biAnKiemDuyet: true,
      });
    });

    it('visibility rule: chỉ trả về tin OPEN, chưa hết hạn, không bị kiểm duyệt ẩn', async () => {
      const res = await searchUseCase.execute({});
      expect(res.total).toBe(3);
      expect(res.jobs.every((j) => j.trangThai === JobStatus.OPEN)).toBe(true);
      expect(res.jobs.some((j) => j.tieuDe === 'Draft Job')).toBe(false);
      expect(res.jobs.some((j) => j.tieuDe === 'Paused Hiring')).toBe(false);
      expect(res.jobs.some((j) => j.tieuDe === 'Closed Position')).toBe(false);
      expect(res.jobs.some((j) => j.tieuDe === 'Expired Position')).toBe(false);
      expect(res.jobs.some((j) => j.tieuDe === 'Violating Post')).toBe(false);
    });

    it('bộ lọc từ khóa (keyword) khớp trong tiêu đề hoặc mô tả', async () => {
      const byTitle = await searchUseCase.execute({ keyword: 'Frontend' });
      expect(byTitle.total).toBe(1);
      expect(byTitle.jobs[0].tieuDe).toBe('Senior Frontend Developer');

      const byDesc = await searchUseCase.execute({ keyword: 'marketing content' });
      expect(byDesc.total).toBe(1);
      expect(byDesc.jobs[0].tieuDe).toBe('Content Creator Intern');
    });

    it('bộ lọc ngành nghề (industry)', async () => {
      const res = await searchUseCase.execute({ nganhNghe: 'Marketing' });
      expect(res.total).toBe(1);
      expect(res.jobs[0].tieuDe).toBe('Content Creator Intern');
    });

    it('bộ lọc loại hình (type)', async () => {
      const res = await searchUseCase.execute({ loaiCongViec: JobType.INTERNSHIP });
      expect(res.total).toBe(1);
      expect(res.jobs[0].tieuDe).toBe('Backend Node.js Intern');
    });

    it('bộ lọc mức lương (salaryMin / salaryMax) bao gồm cả tin thỏa thuận', async () => {
      const res = await searchUseCase.execute({ luongToiThieu: 20000000 });
      // Senior Frontend (15m-25m) và Backend Node.js (thỏa thuận)
      expect(res.total).toBe(2);
      expect(res.jobs.map((j) => j.tieuDe)).toEqual(
        expect.arrayContaining(['Senior Frontend Developer', 'Backend Node.js Intern']),
      );
    });

    it('bộ lọc lịch làm việc (schedule)', async () => {
      const res = await searchUseCase.execute({ lichLamViec: 'Morning' });
      expect(res.total).toBe(1);
      expect(res.jobs[0].tieuDe).toBe('Senior Frontend Developer');
    });

    it('kết hợp nhiều bộ lọc cùng lúc', async () => {
      const res = await searchUseCase.execute({
        keyword: 'NestJS',
        nganhNghe: 'Information Technology',
        loaiCongViec: JobType.INTERNSHIP,
      });
      expect(res.total).toBe(1);
      expect(res.jobs[0].tieuDe).toBe('Backend Node.js Intern');
    });

    it('phân trang ổn định: thứ tự sắp xếp theo createdAt desc, id desc không mất tin hay lặp trang', async () => {
      const page1 = await searchUseCase.execute({ page: 1, limit: 2 });
      expect(page1.jobs.length).toBe(2);
      expect(page1.total).toBe(3);
      expect(page1.totalPages).toBe(2);

      const page2 = await searchUseCase.execute({ page: 2, limit: 2 });
      expect(page2.jobs.length).toBe(1);

      // Đảm bảo không trùng lặp id giữa các trang
      const idsPage1 = page1.jobs.map((j) => j.maTin);
      const idsPage2 = page2.jobs.map((j) => j.maTin);
      expect(idsPage1).not.toContain(idsPage2[0]);
    });

    it('DTO công khai tuyệt đối không chứa trường nội bộ nhạy cảm', async () => {
      const res = await searchUseCase.execute({});
      for (const job of res.jobs) {
        expect((job as any).lyDoTuChoi).toBeUndefined();
        expect((job as any).thoiDiemTuChoi).toBeUndefined();
        expect((job as any).biAnKiemDuyet).toBeUndefined();
      }
    });
  });

  describe('GetPublicJobDetailUseCase (UC23 Detail & 404 Gates)', () => {
    it('trả về chi tiết tin tuyển dụng công khai khi thỏa mãn mọi điều kiện', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Public Valid Job',
        moTa: 'Details for everyone',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: ['CSS'],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
        lyDoTuChoi: 'Old reason that should not leak',
        biAnKiemDuyet: false,
      });

      const res = await getDetailUseCase.execute(job.maTin);
      expect(res.job.maTin).toBe(job.maTin);
      expect(res.job.tieuDe).toBe('Public Valid Job');
      // Không để lộ trường kiểm duyệt/từ chối
      expect((res.job as any).lyDoTuChoi).toBeUndefined();
      expect((res.job as any).thoiDiemTuChoi).toBeUndefined();
      expect((res.job as any).biAnKiemDuyet).toBeUndefined();
    });

    it('trả về 404 NotFoundException khi tin không tồn tại', async () => {
      await expect(getDetailUseCase.execute('non-existent-id')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về 404 NotFoundException khi tin ở trạng thái PENDING_APPROVAL', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Pending Job',
        moTa: 'Desc',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.PENDING_APPROVAL,
      });

      await expect(getDetailUseCase.execute(job.maTin)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về 404 NotFoundException khi tin bị tạm dừng PAUSED', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Paused Job',
        moTa: 'Desc',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.PAUSED,
      });

      await expect(getDetailUseCase.execute(job.maTin)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về 404 NotFoundException khi tin đã hết hạn', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Expired Job',
        moTa: 'Desc',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: pastDeadline,
        trangThai: JobStatus.OPEN,
      });

      await expect(getDetailUseCase.execute(job.maTin)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về 404 NotFoundException khi tin bị kiểm duyệt ẩn', async () => {
      const job = await jobRepo.create({
        maDoanhNghiep: verifiedCompanyId,
        maChiNhanh: 'branch-1',
        tieuDe: 'Hidden Job',
        moTa: 'Desc',
        nganhNghe: 'IT',
        loaiCongViec: JobType.PART_TIME,
        kyNangYeuCau: [],
        soLuongTuyen: 1,
        hanNop: futureDeadline,
        trangThai: JobStatus.OPEN,
        biAnKiemDuyet: true,
      });

      await expect(getDetailUseCase.execute(job.maTin)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
