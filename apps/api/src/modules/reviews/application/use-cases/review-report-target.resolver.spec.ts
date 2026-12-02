import { ReviewVisibility } from '@campusjob/contracts';
import { ReviewEntity } from '../../domain/entities/review.entity';
import { IReviewRepository } from '../../domain/repositories/review.repository.interface';
import { ReviewReportTargetResolver } from './review-report-target.resolver';

describe('ReviewReportTargetResolver (M05-03 / C-17 / C-18)', () => {
  let reviewRepo: jest.Mocked<IReviewRepository>;
  let resolver: ReviewReportTargetResolver;

  const mockReview = new ReviewEntity({
    id: 'rev-1',
    applicationId: 'app-1',
    companyId: 'comp-1',
    studentId: 'student-author-1',
    rating: 5,
    comment: 'Môi trường thực tập tuyệt vời. Được hướng dẫn nhiệt tình.',
    visibility: ReviewVisibility.VISIBLE,
    reply: null,
    createdAt: new Date(),
  });

  beforeEach(() => {
    reviewRepo = {
      findById: jest.fn(),
      create: jest.fn(),
      listByStudent: jest.fn(),
      listVisibleByCompany: jest.fn(),
      summarizeVisibleByCompany: jest.fn(),
      createReply: jest.fn(),
      setVisibility: jest.fn(),
    };
    resolver = new ReviewReportTargetResolver(reviewRepo);
  });

  it('trả về null khi đánh giá không tồn tại (tiêu chí 1: target không tồn tại bị từ chối)', async () => {
    reviewRepo.findById.mockResolvedValue(null);

    const result = await resolver.resolve('non-existent-review');

    expect(result).toBeNull();
    expect(reviewRepo.findById).toHaveBeenCalledWith('non-existent-review');
  });

  it('trả về thông tin đánh giá với ownerUserId là sinh viên đã viết và nhãn an toàn', async () => {
    reviewRepo.findById.mockResolvedValue(mockReview);

    const result = await resolver.resolve('rev-1');

    expect(result).toEqual({
      ownerUserId: 'student-author-1',
      label: 'Đánh giá 5 sao',
    });
  });
});
