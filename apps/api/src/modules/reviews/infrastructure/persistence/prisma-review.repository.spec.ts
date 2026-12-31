import { ReviewVisibility } from '@campusjob/contracts';
import { PrismaReviewRepository } from './prisma-review.repository';

interface StoredReview {
  id: string;
  applicationId: string;
  studentId: string;
  companyId: string;
  rating: number;
  jobClarityRating?: number | null;
  communicationRating?: number | null;
  termsTransparencyRating?: number | null;
  interviewExperienceRating?: number | null;
  comment: string | null;
  visibility: ReviewVisibility;
  createdAt: Date;
  reply: { employerId: string; content: string; createdAt: Date } | null;
}

function createStatefulPrismaMock() {
  const reviews: StoredReview[] = [];

  const prisma = {
    review: {
      groupBy: jest.fn(async ({ where }: { where: { companyId: string; visibility: ReviewVisibility } }) => {
        const filtered = reviews.filter(
          (r) => r.companyId === where.companyId && r.visibility === where.visibility,
        );
        const counts = new Map<number, number>();
        for (const r of filtered) {
          counts.set(r.rating, (counts.get(r.rating) ?? 0) + 1);
        }
        return Array.from(counts.entries()).map(([rating, count]) => ({
          rating,
          _count: { _all: count },
        }));
      }),
      aggregate: jest.fn(async ({ where }: { where: { companyId: string; visibility: ReviewVisibility } }) => {
        const filtered = reviews.filter((r) => r.companyId === where.companyId && r.visibility === where.visibility);
        const average = (field: 'jobClarityRating' | 'communicationRating' | 'termsTransparencyRating' | 'interviewExperienceRating') => {
          const values = filtered.map((review) => review[field]).filter((value): value is number => value != null);
          return { averageRating: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null, totalRatings: values.length };
        };
        return {
          _avg: { jobClarityRating: average('jobClarityRating').averageRating, communicationRating: average('communicationRating').averageRating,
            termsTransparencyRating: average('termsTransparencyRating').averageRating, interviewExperienceRating: average('interviewExperienceRating').averageRating },
          _count: { jobClarityRating: average('jobClarityRating').totalRatings, communicationRating: average('communicationRating').totalRatings,
            termsTransparencyRating: average('termsTransparencyRating').totalRatings, interviewExperienceRating: average('interviewExperienceRating').totalRatings },
        };
      }),
      findMany: jest.fn(async ({ where }: { where: { companyId: string; visibility: ReviewVisibility } }) => {
        return reviews.filter(
          (r) => r.companyId === where.companyId && r.visibility === where.visibility,
        );
      }),
      count: jest.fn(async ({ where }: { where: { companyId: string; visibility: ReviewVisibility } }) => {
        return reviews.filter(
          (r) => r.companyId === where.companyId && r.visibility === where.visibility,
        ).length;
      }),
      updateMany: jest.fn(
        async ({ where, data }: { where: { id: string }; data: { visibility: ReviewVisibility } }) => {
          const target = reviews.find((r) => r.id === where.id);
          if (!target) return { count: 0 };
          target.visibility = data.visibility;
          return { count: 1 };
        },
      ),
    },
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };

  return { prisma, reviews };
}

describe('PrismaReviewRepository — visibility & aggregation', () => {
  it('computes public average and count when only VISIBLE reviews exist', async () => {
    const { prisma, reviews } = createStatefulPrismaMock();
    reviews.push(
      {
        id: 'r1',
        applicationId: 'a1',
        studentId: 's1',
        companyId: 'c1',
        rating: 5,
        comment: 'Great',
        visibility: ReviewVisibility.VISIBLE,
        createdAt: new Date(),
        reply: null,
      },
      {
        id: 'r2',
        applicationId: 'a2',
        studentId: 's2',
        companyId: 'c1',
        rating: 3,
        comment: 'Okay',
        visibility: ReviewVisibility.VISIBLE,
        createdAt: new Date(),
        reply: null,
      },
    );

    const repo = new PrismaReviewRepository(prisma as never);
    const summary = await repo.summarizeVisibleByCompany('c1');
    const list = await repo.listVisibleByCompany('c1', 1, 10);

    expect(summary.totalReviews).toBe(2);
    expect(summary.averageRating).toBe(4);
    expect(summary.distribution).toEqual({ '1': 0, '2': 0, '3': 1, '4': 0, '5': 1 });
    expect(list.total).toBe(2);
  });

  it('excludes HIDDEN reviews from public average, count, and listing', async () => {
    const { prisma, reviews } = createStatefulPrismaMock();
    reviews.push(
      {
        id: 'r1',
        applicationId: 'a1',
        studentId: 's1',
        companyId: 'c1',
        rating: 5,
        comment: 'Great',
        visibility: ReviewVisibility.VISIBLE,
        createdAt: new Date(),
        reply: null,
      },
      {
        id: 'r2',
        applicationId: 'a2',
        studentId: 's2',
        companyId: 'c1',
        rating: 1,
        comment: 'Spam',
        visibility: ReviewVisibility.HIDDEN,
        createdAt: new Date(),
        reply: null,
      },
    );

    const repo = new PrismaReviewRepository(prisma as never);
    const summary = await repo.summarizeVisibleByCompany('c1');
    const list = await repo.listVisibleByCompany('c1', 1, 10);

    expect(summary.totalReviews).toBe(1);
    expect(summary.averageRating).toBe(5);
    expect(summary.distribution).toEqual({ '1': 0, '2': 0, '3': 0, '4': 0, '5': 1 });
    expect(list.total).toBe(1);
    expect(list.items.map((r) => r.id)).toEqual(['r1']);
  });

  it('returns null average and 0 count when all reviews are HIDDEN', async () => {
    const { prisma, reviews } = createStatefulPrismaMock();
    reviews.push({
      id: 'r1',
      applicationId: 'a1',
      studentId: 's1',
      companyId: 'c1',
      rating: 2,
      comment: 'Hidden',
      visibility: ReviewVisibility.HIDDEN,
      createdAt: new Date(),
      reply: null,
    });

    const repo = new PrismaReviewRepository(prisma as never);
    const summary = await repo.summarizeVisibleByCompany('c1');

    expect(summary.totalReviews).toBe(0);
    expect(summary.averageRating).toBeNull();
    expect(Number.isNaN(summary.averageRating)).toBe(false);
  });

  it('returns null average and 0 count without NaN when there are no reviews', async () => {
    const { prisma } = createStatefulPrismaMock();
    const repo = new PrismaReviewRepository(prisma as never);
    const summary = await repo.summarizeVisibleByCompany('c1');

    expect(summary.totalReviews).toBe(0);
    expect(summary.averageRating).toBeNull();
    expect(Number.isNaN(summary.averageRating)).toBe(false);
  });

  it('updates public aggregate when review transitions VISIBLE -> HIDDEN -> VISIBLE', async () => {
    const { prisma, reviews } = createStatefulPrismaMock();
    reviews.push(
      {
        id: 'r1',
        applicationId: 'a1',
        studentId: 's1',
        companyId: 'c1',
        rating: 5,
        comment: null,
        visibility: ReviewVisibility.VISIBLE,
        createdAt: new Date(),
        reply: null,
      },
      {
        id: 'r2',
        applicationId: 'a2',
        studentId: 's2',
        companyId: 'c1',
        rating: 1,
        comment: null,
        visibility: ReviewVisibility.VISIBLE,
        createdAt: new Date(),
        reply: null,
      },
    );

    const repo = new PrismaReviewRepository(prisma as never);

    expect((await repo.summarizeVisibleByCompany('c1')).averageRating).toBe(3);

    await repo.setVisibility('r2', ReviewVisibility.HIDDEN);
    const afterHide = await repo.summarizeVisibleByCompany('c1');
    expect(afterHide.totalReviews).toBe(1);
    expect(afterHide.averageRating).toBe(5);

    await repo.setVisibility('r2', ReviewVisibility.VISIBLE);
    const afterRestore = await repo.summarizeVisibleByCompany('c1');
    expect(afterRestore.totalReviews).toBe(2);
    expect(afterRestore.averageRating).toBe(3);
  });
});
