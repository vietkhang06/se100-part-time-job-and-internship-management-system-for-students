import { NotFoundException } from '@nestjs/common';
import {
  CompanyVerificationStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { SearchPublicCompaniesUseCase } from './search-public-companies.use-case';
import { GetPublicCompanyDetailUseCase } from './get-public-company-detail.use-case';
import { InMemoryCompanyRepository } from '../../infrastructure/persistence/in-memory-company.repository';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { CompanyBranchEntity } from '../../domain/entities/company-branch.entity';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';

describe('Public Companies Use Cases (UC15–UC16 / S5-M03-04)', () => {
  let searchUseCase: SearchPublicCompaniesUseCase;
  let getDetailUseCase: GetPublicCompanyDetailUseCase;
  let companyRepo: InMemoryCompanyRepository;

  const verifiedCompany1 = new CompanyEntity({
    maDoanhNghiep: 'comp-1',
    tenDoanhNghiep: 'FPT Software',
    maSoThue: '0101234567',
    linhVuc: 'Information Technology',
    moTa: 'Leading software exporter in Vietnam',
    trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
  });

  const verifiedCompany2 = new CompanyEntity({
    maDoanhNghiep: 'comp-2',
    tenDoanhNghiep: 'Vinamilk',
    maSoThue: '0301234567',
    linhVuc: 'FMCG',
    moTa: 'Leading dairy company',
    trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
  });

  const pendingCompany = new CompanyEntity({
    maDoanhNghiep: 'comp-3',
    tenDoanhNghiep: 'Startup Stealth',
    maSoThue: '0401234567',
    linhVuc: 'AI',
    moTa: 'Secret project',
    trangThaiXacThuc: CompanyVerificationStatus.PENDING_REVIEW,
  });

  const rejectedCompany = new CompanyEntity({
    maDoanhNghiep: 'comp-4',
    tenDoanhNghiep: 'Fake Business Corp',
    maSoThue: '0501234567',
    linhVuc: 'Finance',
    moTa: 'Fraudulent records',
    trangThaiXacThuc: CompanyVerificationStatus.REJECTED,
  });

  beforeEach(async () => {
    companyRepo = new InMemoryCompanyRepository();
    searchUseCase = new SearchPublicCompaniesUseCase(companyRepo);
    getDetailUseCase = new GetPublicCompanyDetailUseCase(companyRepo);

    await companyRepo.save(verifiedCompany1);
    await companyRepo.save(verifiedCompany2);
    await companyRepo.save(pendingCompany);
    await companyRepo.save(rejectedCompany);
  });

  describe('SearchPublicCompaniesUseCase (UC15)', () => {
    it('chỉ trả về các doanh nghiệp có verificationStatus === VERIFIED', async () => {
      const res = await searchUseCase.execute({});
      expect(res.total).toBe(2);
      expect(res.companies.map((c) => c.maDoanhNghiep)).toEqual(
        expect.arrayContaining(['comp-1', 'comp-2']),
      );
      expect(res.companies.some((c) => c.maDoanhNghiep === 'comp-3')).toBe(false);
      expect(res.companies.some((c) => c.maDoanhNghiep === 'comp-4')).toBe(false);
    });

    it('tìm kiếm theo từ khóa (keyword) trong tên, ngành hoặc mô tả', async () => {
      const resName = await searchUseCase.execute({ keyword: 'FPT' });
      expect(resName.total).toBe(1);
      expect(resName.companies[0].tenDoanhNghiep).toBe('FPT Software');

      const resDesc = await searchUseCase.execute({ keyword: 'dairy' });
      expect(resDesc.total).toBe(1);
      expect(resDesc.companies[0].tenDoanhNghiep).toBe('Vinamilk');
    });

    it('lọc theo ngành nghề (industry)', async () => {
      const res = await searchUseCase.execute({ linhVuc: 'Information Technology' });
      expect(res.total).toBe(1);
      expect(res.companies[0].tenDoanhNghiep).toBe('FPT Software');
    });

    it('DTO công khai tuyệt đối không để lộ mã số thuế (taxId) hoặc giấy tờ nội bộ', async () => {
      const res = await searchUseCase.execute({});
      for (const comp of res.companies) {
        expect((comp as any).maSoThue).toBeUndefined();
        expect((comp as any).documents).toBeUndefined();
      }
    });

    it('phân trang ổn định không lặp và không mất dòng', async () => {
      const page1 = await searchUseCase.execute({ page: 1, limit: 1 });
      expect(page1.companies.length).toBe(1);
      expect(page1.total).toBe(2);
      expect(page1.totalPages).toBe(2);

      const page2 = await searchUseCase.execute({ page: 2, limit: 1 });
      expect(page2.companies.length).toBe(1);

      expect(page1.companies[0].maDoanhNghiep).not.toBe(page2.companies[0].maDoanhNghiep);
    });
  });

  describe('GetPublicCompanyDetailUseCase (UC16)', () => {
    it('trả về chi tiết doanh nghiệp công khai kèm chi nhánh và các tin tuyển dụng đang mở', async () => {
      // Mock findPublicById trả về chi nhánh và tin
      jest.spyOn(companyRepo, 'findPublicById').mockResolvedValueOnce({
        company: verifiedCompany1,
        branches: [
          new CompanyBranchEntity({
            maChiNhanh: 'b-1',
            maDoanhNghiep: verifiedCompany1.maDoanhNghiep,
            tenChiNhanh: 'Headquarter',
            diaChi: 'Cau Giay',
            thanhPho: 'Hanoi',
            laTruSoChinh: true,
          }),
        ],
        activeJobs: [
          new JobPostingEntity({
            maTin: 'j-1',
            maDoanhNghiep: verifiedCompany1.maDoanhNghiep,
            maChiNhanh: 'b-1',
            tieuDe: 'Frontend Intern',
            moTa: 'Learn and work',
            nganhNghe: 'IT',
            loaiCongViec: JobType.INTERNSHIP,
            kyNangYeuCau: ['React'],
            soLuongTuyen: 3,
            hanNop: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
            trangThai: JobStatus.OPEN,
            soLuotXem: 10,
          }),
        ],
      });

      const res = await getDetailUseCase.execute('comp-1');

      expect(res.company.maDoanhNghiep).toBe('comp-1');
      expect(res.company.tenDoanhNghiep).toBe('FPT Software');
      expect(res.company.branches.length).toBe(1);
      expect(res.company.branches[0].tenChiNhanh).toBe('Headquarter');
      expect(res.company.activeJobs.length).toBe(1);
      expect(res.company.activeJobs[0].tieuDe).toBe('Frontend Intern');
      // Không để lộ taxId hay dữ liệu nhạy cảm
      expect((res.company as any).maSoThue).toBeUndefined();
      expect((res.company.activeJobs[0] as any).lyDoTuChoi).toBeUndefined();
      // Review summary để null do C-18 là DRAFT
      expect(res.company.reviewSummary).toBeNull();
    });

    it('trả về 404 NotFoundException khi doanh nghiệp không tồn tại', async () => {
      await expect(getDetailUseCase.execute('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về 404 NotFoundException khi doanh nghiệp chưa được duyệt (PENDING_REVIEW)', async () => {
      await expect(getDetailUseCase.execute('comp-3')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('trả về 404 NotFoundException khi doanh nghiệp bị từ chối (REJECTED)', async () => {
      await expect(getDetailUseCase.execute('comp-4')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
