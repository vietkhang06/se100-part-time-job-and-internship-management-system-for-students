import { PrismaService } from '../../../../shared/database/prisma.service';
import { PrismaAdminReportStudentProfileSource } from './prisma-admin-report-student-profile.source';

describe('UC55 report 08 M02 profile projection', () => {
  it('reads only approved fields and preserves ID order without exposing private data', async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'student-b',
        fullName: 'Student B',
        studentProfile: { university: 'UIT', major: 'Software Engineering' },
        email: 'must-not-escape@example.org',
      },
      {
        id: 'student-a',
        fullName: 'Student A',
        studentProfile: null,
        phone: 'must-not-escape',
      },
    ]);
    const prisma = Object.assign(Object.create(PrismaService.prototype) as PrismaService, {
      user: { findMany },
    });
    const source = new PrismaAdminReportStudentProfileSource(prisma);

    const result = await source.findByUserIds([
      'student-a', 'missing', 'student-b', 'student-a',
    ]);

    expect(findMany).toHaveBeenCalledWith({
      where: { id: { in: ['student-a', 'missing', 'student-b'] }, role: 'STUDENT' },
      select: {
        id: true,
        fullName: true,
        studentProfile: { select: { university: true, major: true } },
      },
    });
    expect(result).toEqual([
      { userId: 'student-a', fullName: 'Student A', university: null, major: null },
      { userId: 'student-b', fullName: 'Student B', university: 'UIT', major: 'Software Engineering' },
    ]);
    expect(Object.keys(result[0])).toEqual(['userId', 'fullName', 'university', 'major']);
  });

  it('returns an empty result without querying the database for an empty ID list', async () => {
    const findMany = jest.fn();
    const prisma = Object.assign(Object.create(PrismaService.prototype) as PrismaService, {
      user: { findMany },
    });
    const source = new PrismaAdminReportStudentProfileSource(prisma);

    await expect(source.findByUserIds([])).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
