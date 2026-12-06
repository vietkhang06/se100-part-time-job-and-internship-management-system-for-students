import { PrismaM04Repository } from './prisma-m04.repository';

describe('M04 historical application display context', () => {
  const prisma = {
    application: { findMany: jest.fn(), findUnique: jest.fn() },
    interview: { findMany: jest.fn() },
    jobPosting: { findMany: jest.fn() },
  };
  const repository = new PrismaM04Repository(prisma as never);
  const row = (id: string, jobId: string) => ({ id, jobId, studentId: 'student-a',
    cvId: 'cv-a', cvSnapshot: { title: 'Same CV' }, status: 'SUBMITTED',
    coverLetter: null, rejectionReason: null, createdAt: new Date() });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.jobPosting.findMany.mockResolvedValue([
      { id: 'job-a', title: 'Java Intern', company: { name: 'Company A' } },
      { id: 'job-b', title: 'Python Intern', company: { name: 'Company B' } },
    ]);
  });

  it('batches only the jobs from the owned applications and projects public display fields', async () => {
    prisma.application.findMany.mockResolvedValue([row('a', 'job-a'), row('b', 'job-b'), row('c', 'job-a')]);
    const result = await repository.listStudentApplications('student-a');
    expect(prisma.application.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { studentId: 'student-a' } }));
    expect(prisma.jobPosting.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.jobPosting.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['job-a', 'job-b'] } },
      select: { id: true, title: true, company: { select: { name: true } } },
    });
    expect(result.map(({ jobTitle, companyName }) => [jobTitle, companyName])).toEqual([
      ['Java Intern', 'Company A'], ['Python Intern', 'Company B'], ['Java Intern', 'Company A'],
    ]);
  });

  it('keeps orphaned historical applications readable and does not filter closed jobs', async () => {
    prisma.application.findUnique.mockResolvedValue(row('a', 'removed-job'));
    prisma.jobPosting.findMany.mockResolvedValue([]);
    expect(await repository.getApplication('a')).toEqual(expect.objectContaining({
      id: 'a', jobTitle: null, companyName: null, cvSnapshot: { title: 'Same CV' },
    }));
  });

  it('does not query jobs for an empty application list or an unknown application', async () => {
    prisma.application.findMany.mockResolvedValue([]);
    prisma.application.findUnique.mockResolvedValue(null);
    expect(await repository.listStudentApplications('student-a')).toEqual([]);
    expect(await repository.getApplication('absent')).toBeNull();
    expect(prisma.jobPosting.findMany).not.toHaveBeenCalled();
  });

  it.each(['listStudentInterviewViews', 'listJobInterviewViews'] as const)('includes matching job context in %s', async (method) => {
    prisma.interview.findMany.mockResolvedValue([
      { id: 'interview-a', application: row('a', 'job-a'), changeRequest: null },
      { id: 'interview-b', application: row('b', 'job-b'), changeRequest: null },
    ]);
    const result = await repository[method]('scope');
    expect(result.map(({ application }) => application.jobTitle)).toEqual(['Java Intern', 'Python Intern']);
    expect(prisma.jobPosting.findMany).toHaveBeenCalledTimes(1);
  });
});
