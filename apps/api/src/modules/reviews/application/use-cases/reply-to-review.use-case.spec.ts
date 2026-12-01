import { ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ReviewVisibility } from '@campusjob/contracts';
import { ReplyToReviewUseCase } from './reply-to-review.use-case';
import { ReviewSourcesRegistry } from '../ports/review-sources.port';
import { ReviewEntity } from '../../domain/entities/review.entity';
import { IReviewRepository } from '../../domain/repositories/review.repository.interface';

const make = (over: Partial<ConstructorParameters<typeof ReviewEntity>[0]> = {}) =>
  new ReviewEntity({
    maDanhGia: 'r1', maPhieu: 'a1', maTaiKhoanSinhVien: 'stu1', maDoanhNghiep: 'c1', soSao: 4, noiDung: null,
    cheDoHienThi: ReviewVisibility.VISIBLE, thoiDiemTao: new Date(), phanHoiDoanhNghiep: null, ...over,
  });

describe('ReplyToReviewUseCase', () => {
  let repo: jest.Mocked<IReviewRepository>;
  let sources: ReviewSourcesRegistry;
  let companies: { findByEmployer: jest.Mock; findByJob: jest.Mock };
  let useCase: ReplyToReviewUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn(), findById: jest.fn().mockResolvedValue(make()), listByStudent: jest.fn(),
      listVisibleByCompany: jest.fn(), summarizeVisibleByCompany: jest.fn(),
      createReply: jest.fn().mockResolvedValue({ created: true }), setVisibility: jest.fn(),
    };
    sources = new ReviewSourcesRegistry();
    companies = {
      findByEmployer: jest.fn().mockResolvedValue({ maDoanhNghiep: 'c1', tenDoanhNghiep: 'ACME', maChuSoHuu: 'emp1' }),
      findByJob: jest.fn(),
    };
    sources.registerCompanyDirectory(companies);
    useCase = new ReplyToReviewUseCase(repo, sources);
  });

  it('lets the owning employer reply once and trims the content', async () => {
    repo.findById
      .mockResolvedValueOnce(make())
      .mockResolvedValueOnce(make({ phanHoiDoanhNghiep: { maNhaTuyenDung: 'emp1', noiDung: 'Cảm ơn', thoiDiemTao: new Date() } }));

    const dto = await useCase.execute('emp1', 'r1', '  Cảm ơn  ');

    expect(repo.createReply).toHaveBeenCalledWith({ maDanhGia: 'r1', maNhaTuyenDung: 'emp1', noiDung: 'Cảm ơn' });
    expect(dto.phanHoiDoanhNghiep?.noiDung).toBe('Cảm ơn');
  });

  it('returns 409 when the review already has a reply', async () => {
    repo.findById.mockResolvedValue(make({ phanHoiDoanhNghiep: { maNhaTuyenDung: 'emp1', noiDung: 'x', thoiDiemTao: new Date() } }));
    await expect(useCase.execute('emp1', 'r1', 'again')).rejects.toBeInstanceOf(ConflictException);
    expect(repo.createReply).not.toHaveBeenCalled();
  });

  it('returns 409 when two replies race and the unique constraint rejects the second', async () => {
    repo.createReply.mockResolvedValue({ created: false });
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(ConflictException);
  });

  it('hides reviews of other companies behind 404', async () => {
    companies.findByEmployer.mockResolvedValue({ maDoanhNghiep: 'other', tenDoanhNghiep: 'X', maChuSoHuu: 'emp2' });
    await expect(useCase.execute('emp2', 'r1', 'hi')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('treats hidden reviews as not found', async () => {
    repo.findById.mockResolvedValue(make({ cheDoHienThi: ReviewVisibility.HIDDEN }));
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 404 for unknown review and 503 when the company directory is missing', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(NotFoundException);
    useCase = new ReplyToReviewUseCase(repo, new ReviewSourcesRegistry());
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
