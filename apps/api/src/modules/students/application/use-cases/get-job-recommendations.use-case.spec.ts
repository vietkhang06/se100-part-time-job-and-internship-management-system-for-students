import { GetJobRecommendationsUseCase } from './get-job-recommendations.use-case';

describe('GetJobRecommendationsUseCase (error propagation & missing input handling)', () => {
  it('propagates source read failures instead of returning false empty success', async () => {
    const useCase = new GetJobRecommendationsUseCase(
      { findByUserId: jest.fn().mockRejectedValue(new Error('DB connection lost')) },
      { listEligiblePublicJobs: jest.fn() },
    );

    await expect(useCase.execute('user-1', 10)).rejects.toThrow('DB connection lost');

    const useCaseJobFail = new GetJobRecommendationsUseCase(
      { findByUserId: jest.fn().mockResolvedValue(null) },
      { listEligiblePublicJobs: jest.fn().mockRejectedValue(new Error('Job query failed')) },
    );

    await expect(useCaseJobFail.execute('user-1', 10)).rejects.toThrow('Job query failed');
  });

  it.each([null, { major: 'React', skills: [] }])('returns RECENT without CV skills (%j)', async profile => {
    const useCase = new GetJobRecommendationsUseCase(
      { findByUserId: jest.fn().mockResolvedValue(profile) },
      { listEligiblePublicJobs: jest.fn().mockResolvedValue({ jobs: [], totalEligible: 0 }) },
    );

    const res = await useCase.execute('user-1', 10);
    expect(res.mode).toBe('RECENT');
    expect(res.items).toEqual([]);
  });
});
