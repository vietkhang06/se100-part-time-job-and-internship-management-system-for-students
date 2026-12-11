import { GetJobRecommendationsUseCase } from './get-job-recommendations.use-case';

describe('GetJobRecommendationsUseCase (error propagation & missing input handling)', () => {
  it('propagates source read failures instead of returning false empty success', async () => {
    const useCase = new GetJobRecommendationsUseCase(
      { findByUserId: jest.fn().mockRejectedValue(new Error('DB connection lost')) } as any,
      { findDefaultByStudentProfileId: jest.fn() } as any,
      { listEligiblePublicJobs: jest.fn() } as any,
    );

    await expect(useCase.execute('user-1', 10)).rejects.toThrow('DB connection lost');

    const useCaseJobFail = new GetJobRecommendationsUseCase(
      { findByUserId: jest.fn().mockResolvedValue(null) } as any,
      { findDefaultByStudentProfileId: jest.fn() } as any,
      { listEligiblePublicJobs: jest.fn().mockRejectedValue(new Error('Job query failed')) } as any,
    );

    await expect(useCaseJobFail.execute('user-1', 10)).rejects.toThrow('Job query failed');
  });

  it('returns RECENT fallback when student profile or default CV is missing', async () => {
    const useCase = new GetJobRecommendationsUseCase(
      { findByUserId: jest.fn().mockResolvedValue(null) } as any,
      { findDefaultByStudentProfileId: jest.fn() } as any,
      { listEligiblePublicJobs: jest.fn().mockResolvedValue({ jobs: [], totalEligible: 0 }) } as any,
    );

    const res = await useCase.execute('user-1', 10);
    expect(res.mode).toBe('RECENT');
    expect(res.items).toEqual([]);
  });
});
