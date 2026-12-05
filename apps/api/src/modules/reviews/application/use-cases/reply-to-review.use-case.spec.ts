import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ReviewVisibility } from '@campusjob/contracts';
import { ReplyToReviewUseCase } from './reply-to-review.use-case';
import { ReviewSourcesRegistry } from '../ports/review-sources.port';
import { ReviewEntity } from '../../domain/entities/review.entity';
import { IReviewRepository } from '../../domain/repositories/review.repository.interface';

const make = (over: Partial<ConstructorParameters<typeof ReviewEntity>[0]> = {}) =>
  new ReviewEntity({
    id: 'r1', applicationId: 'a1', studentId: 'stu1', companyId: 'c1', rating: 4, comment: null,
    visibility: ReviewVisibility.VISIBLE, createdAt: new Date(), reply: null, ...over,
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
      findByEmployer: jest.fn().mockResolvedValue({ companyId: 'c1', companyName: 'ACME', ownerUserId: 'emp1' }),
      findByJob: jest.fn(),
    };
    sources.registerCompanyDirectory(companies);
    useCase = new ReplyToReviewUseCase(repo, sources);
  });

  it('lets the owning employer reply once and trims the content', async () => {
    repo.findById
      .mockResolvedValueOnce(make())
      .mockResolvedValueOnce(make({ reply: { employerId: 'emp1', content: 'Cảm ơn', createdAt: new Date() } }));

    const dto = await useCase.execute('emp1', 'r1', '  Cảm ơn  ');

    expect(repo.createReply).toHaveBeenCalledWith({ reviewId: 'r1', employerId: 'emp1', content: 'Cảm ơn' });
    expect(dto.reply?.content).toBe('Cảm ơn');
  });

  it('returns 409 when the review already has a reply', async () => {
    repo.findById.mockResolvedValue(make({ reply: { employerId: 'emp1', content: 'x', createdAt: new Date() } }));
    await expect(useCase.execute('emp1', 'r1', 'again')).rejects.toBeInstanceOf(ConflictException);
    expect(repo.createReply).not.toHaveBeenCalled();
  });

  it('returns 409 when two replies race and the unique constraint rejects the second', async () => {
    repo.createReply.mockResolvedValue({ created: false });
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(ConflictException);
  });

  it('hides reviews of other companies behind 404', async () => {
    companies.findByEmployer.mockResolvedValue({ companyId: 'other', companyName: 'X', ownerUserId: 'emp2' });
    await expect(useCase.execute('emp2', 'r1', 'hi')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('treats hidden reviews as not found', async () => {
    repo.findById.mockResolvedValue(make({ visibility: ReviewVisibility.HIDDEN }));
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 404 for unknown review and 503 when the company directory is missing', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(NotFoundException);
    useCase = new ReplyToReviewUseCase(repo, new ReviewSourcesRegistry());
    await expect(useCase.execute('emp1', 'r1', 'hi')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects whitespace-only reply content with 400', async () => {
    await expect(useCase.execute('emp1', 'r1', '   ')).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.createReply).not.toHaveBeenCalled();
  });

  it('allows only one reply when two requests race concurrently via Promise.allSettled', async () => {
    let storedReply: { employerId: string; content: string; createdAt: Date } | null = null;

    repo.findById.mockImplementation(async () => make({ reply: storedReply }));
    repo.createReply.mockImplementation(async ({ employerId, content }) => {
      // Simulate DB unique constraint on reviewId: first writer wins, second gets P2002 -> created: false.
      if (storedReply !== null) {
        return { created: false };
      }
      storedReply = { employerId, content, createdAt: new Date() };
      return { created: true };
    });

    const results = await Promise.allSettled([
      useCase.execute('emp1', 'r1', 'Response A'),
      useCase.execute('emp1', 'r1', 'Response B'),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
    expect(storedReply).not.toBeNull();
    expect(['Response A', 'Response B']).toContain(storedReply!.content);
  });
});
