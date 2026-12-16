import { PrismaService } from '../../../../shared/database/prisma.service';
import { PrismaStudentRecommendationProfileSource } from './prisma-student-recommendation-profile.source';

describe('PrismaStudentRecommendationProfileSource', () => {
  const findUnique = jest.fn();
  const source = new PrismaStudentRecommendationProfileSource({
    studentProfile: { findUnique },
  } as unknown as PrismaService);

  it('selects only the profile major and the default CV skills scoped to the user', async () => {
    findUnique.mockResolvedValueOnce({ major: null, cvs: [{ skills: ['C++'] }] });
    await expect(source.findByUserId('user-a')).resolves.toEqual({ major: null, skills: ['C++'] });
    expect(findUnique).toHaveBeenCalledWith({
      where: { userId: 'user-a' },
      select: {
        major: true,
        cvs: { where: { isDefault: true }, select: { skills: true }, take: 1 },
      },
    });
  });

  it('distinguishes missing profile, missing default CV and storage errors', async () => {
    findUnique.mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ major: 'IT', cvs: [] })
      .mockRejectedValueOnce(new Error('offline'));
    await expect(source.findByUserId('a')).resolves.toBeNull();
    await expect(source.findByUserId('b')).resolves.toEqual({ major: 'IT', skills: [] });
    await expect(source.findByUserId('c')).rejects.toThrow('offline');
  });
});
