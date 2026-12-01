import { ReviewVisibility } from '@campusjob/contracts';
import { ListCompanyReviewsUseCase } from './list-company-reviews.use-case';
import { ReviewEntity } from '../../domain/entities/review.entity';
import { IReviewRepository } from '../../domain/repositories/review.repository.interface';

const make = (id: string) =>
  new ReviewEntity({
    maDanhGia: id, maPhieu: 'a' + id, maTaiKhoanSinhVien: 'secret-student', maDoanhNghiep: 'c1', soSao: 5, noiDung: 'ok',
    cheDoHienThi: ReviewVisibility.VISIBLE, thoiDiemTao: new Date(), phanHoiDoanhNghiep: null,
  });

describe('ListCompanyReviewsUseCase', () => {
  it('returns anonymous public data with a rounded average and pagination', async () => {
    const repo: jest.Mocked<IReviewRepository> = {
      create: jest.fn(), findById: jest.fn(), listByStudent: jest.fn(),
      listVisibleByCompany: jest.fn().mockResolvedValue({ items: [make('1')], total: 3 }),
      summarizeVisibleByCompany: jest.fn().mockResolvedValue({
        averageRating: 4.3333, totalReviews: 3, distribution: { '1': 0, '2': 0, '3': 1, '4': 0, '5': 2 },
      }),
      createReply: jest.fn(), setVisibility: jest.fn(),
    };
    const result = await new ListCompanyReviewsUseCase(repo).execute('c1', 1, 2);

    expect(result.tomTat.averageRating).toBe(4.3);
    expect(result.meta.totalPages).toBe(2);
    expect(result.meta.hasNextPage).toBe(true);
    expect(JSON.stringify(result)).not.toContain('secret-student');
    expect(JSON.stringify(result)).not.toContain('maTaiKhoanSinhVien');
  });

  it('reports a null average when there are no reviews', async () => {
    const repo: jest.Mocked<IReviewRepository> = {
      create: jest.fn(), findById: jest.fn(), listByStudent: jest.fn(),
      listVisibleByCompany: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      summarizeVisibleByCompany: jest.fn().mockResolvedValue({
        averageRating: null, totalReviews: 0, distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      }),
      createReply: jest.fn(), setVisibility: jest.fn(),
    };
    const result = await new ListCompanyReviewsUseCase(repo).execute('c1', 1, 10);
    expect(result.tomTat.averageRating).toBeNull();
    expect(result.meta.totalPages).toBe(1);
  });
});
