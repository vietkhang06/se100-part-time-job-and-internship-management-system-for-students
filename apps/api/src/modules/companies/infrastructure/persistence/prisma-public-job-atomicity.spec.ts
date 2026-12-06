import { CompanyVerificationStatus, JobStatus, JobType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { PrismaJobPostingRepository } from './prisma-job-posting.repository';
import { PrismaSavedJobRepository } from './prisma-saved-job.repository';

describe('Public job persistence atomicity (W-M03-01)', () => {
  let row: any;
  let tx: any;
  let prisma: any;
  let jobs: PrismaJobPostingRepository;
  let saves: PrismaSavedJobRepository;
  let events: string[];

  beforeEach(() => {
    events = [];
    row = {
      id: 'job-1', companyId: 'company-1', branchId: 'branch-1',
      title: 'Public job', description: 'Description', industry: 'IT',
      type: JobType.PART_TIME, skills: [], quantity: 1,
      status: JobStatus.OPEN, hiddenByModeration: false, viewCount: 2,
      deadline: new Date(Date.now() + 86_400_000),
      createdAt: new Date(), updatedAt: new Date(),
      company: { name: 'Company', logoUrl: null, verificationStatus: CompanyVerificationStatus.VERIFIED },
      branch: { city: 'HCM', branchName: 'Main' },
    };
    tx = {
      $queryRaw: jest.fn().mockImplementation(async () => { events.push('lock'); return [{ id: 'job-1' }]; }),
      jobPosting: {
        findUnique: jest.fn().mockImplementation(async () => { events.push('eligibility'); return row; }),
        update: jest.fn().mockResolvedValue({}),
      },
      jobViewLog: {
        create: jest.fn().mockResolvedValue({ id: 'view-1' }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      savedJob: {
        upsert: jest.fn().mockImplementation(async () => {
          events.push('save');
          return { id: 'saved-1', studentId: 'student-1', jobId: 'job-1', createdAt: new Date() };
        }),
      },
    };
    prisma = { $transaction: jest.fn().mockImplementation(async (action) => {
      events.push('begin');
      const result = await action(tx);
      events.push('commit');
      return result;
    }) };
    jobs = new PrismaJobPostingRepository(prisma as PrismaService);
    saves = new PrismaSavedJobRepository(prisma as PrismaService);
  });

  afterEach(() => jest.useRealTimers());

  it('saves idempotently after locking the company and job in the same transaction', async () => {
    expect((await saves.save('student-1', 'job-1'))?.id).toBe('saved-1');
    expect((await saves.save('student-1', 'job-1'))?.id).toBe('saved-1');
    expect(events.slice(0, 6)).toEqual(['begin', 'lock', 'lock', 'eligibility', 'save', 'commit']);
    expect(tx.savedJob.upsert).toHaveBeenCalledWith({
      where: { studentId_jobId: { studentId: 'student-1', jobId: 'job-1' } },
      create: { studentId: 'student-1', jobId: 'job-1' }, update: {},
    });
    const queries = tx.$queryRaw.mock.calls.map((call: any[]) => call[0].join('?'));
    expect(queries[0]).toContain('FOR SHARE OF c');
    expect(queries[1]).toContain('FOR UPDATE');
  });

  const transitions: Array<[string, (job: any) => void]> = [
    ['paused', (job) => { job.status = JobStatus.PAUSED; }],
    ['closed', (job) => { job.status = JobStatus.CLOSED; }],
    ['hidden', (job) => { job.hiddenByModeration = true; }],
    ['company unverified', (job) => { job.company.verificationStatus = CompanyVerificationStatus.PENDING_REVIEW; }],
    ['expired', (job) => { job.deadline = new Date(Date.now() - 1); }],
  ];

  it('rejects public job read and save when an active CompanySuspension exists even if VERIFIED', async () => {
    tx.companySuspension = {
      findFirst: jest.fn().mockResolvedValue({ sanctionId: 'sanction-active-1' }),
    };
    await expect(jobs.findPublicById('job-1', 'anon:viewer')).resolves.toBeNull();
    await expect(saves.save('student-1', 'job-1')).resolves.toBeNull();
    expect(tx.jobViewLog.createMany).not.toHaveBeenCalled();
    expect(tx.savedJob.upsert).not.toHaveBeenCalled();
  });

  it.each(transitions)('rejects a save when the job becomes %s while waiting for locks', async (_name, transition) => {
    tx.$queryRaw.mockImplementationOnce(async () => { transition(row); return []; });
    await expect(saves.save('student-1', 'job-1')).resolves.toBeNull();
    expect(tx.savedJob.upsert).not.toHaveBeenCalled();
  });

  it.each(transitions)('returns no detail or view when the job becomes %s before locking', async (_name, transition) => {
    tx.$queryRaw.mockImplementationOnce(async () => { transition(row); return []; });
    await expect(jobs.findPublicById('job-1', 'anon:viewer')).resolves.toBeNull();
    expect(tx.jobViewLog.createMany).not.toHaveBeenCalled();
    expect(tx.jobViewLog.create).not.toHaveBeenCalled();
  });

  it('evaluates the deadline after both locks are acquired', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-05T10:00:00Z'));
    row.deadline = new Date('2026-12-05T10:00:01Z');
    tx.$queryRaw.mockImplementationOnce(async () => {
      jest.setSystemTime(new Date('2026-12-05T10:00:02Z'));
      return [];
    });
    await expect(saves.save('student-1', 'job-1')).resolves.toBeNull();
    expect(tx.savedJob.upsert).not.toHaveBeenCalled();
  });

  it('reads the final detail and logs/increments one view in a single transaction', async () => {
    const result = await jobs.findPublicById('job-1', 'anon:viewer');
    expect(result?.job.viewCount).toBe(3);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.jobViewLog.createMany).toHaveBeenCalledWith({
      data: { jobId: 'job-1', viewerKey: 'anon:viewer', viewDate: expect.any(String) },
      skipDuplicates: true,
    });
    expect(tx.jobPosting.update).toHaveBeenCalledWith({
      where: { id: 'job-1' }, data: { viewCount: { increment: 1 } },
    });
  });

  it('returns public detail without incrementing a duplicate view', async () => {
    tx.jobViewLog.createMany.mockResolvedValue({ count: 0 });
    expect((await jobs.findPublicById('job-1', 'anon:viewer'))?.job.id).toBe('job-1');
    expect(tx.jobPosting.update).not.toHaveBeenCalled();
  });

  it('checks visibility even when no view is counted', async () => {
    row.hiddenByModeration = true;
    await expect(jobs.findPublicById('job-1')).resolves.toBeNull();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.jobViewLog.createMany).not.toHaveBeenCalled();
  });

  it('returns true after a new standalone view log and atomic increment', async () => {
    await expect(jobs.recordPublicView('job-1', 'anon:viewer')).resolves.toBe(true);
    expect(tx.jobViewLog.create).toHaveBeenCalledTimes(1);
    expect(tx.jobPosting.update).toHaveBeenCalledWith({
      where: { id: 'job-1' }, data: { viewCount: { increment: 1 } },
    });
  });

  it('returns false only for a P2002 duplicate view', async () => {
    tx.jobViewLog.create.mockRejectedValue({ code: 'P2002' });
    await expect(jobs.recordPublicView('job-1', 'anon:viewer')).resolves.toBe(false);
    expect(tx.jobPosting.update).not.toHaveBeenCalled();
  });

  it.each(['P2003', 'P2025', 'P2034', undefined])('rethrows unexpected view error %s', async (code) => {
    const error = Object.assign(new Error('database failure'), { code });
    tx.jobViewLog.create.mockRejectedValue(error);
    await expect(jobs.recordPublicView('job-1', 'anon:viewer')).rejects.toBe(error);
    expect(tx.jobPosting.update).not.toHaveBeenCalled();
  });

  it('rethrows an increment failure so the transaction rolls back the log', async () => {
    const error = new Error('increment failed');
    tx.jobPosting.update.mockRejectedValue(error);
    await expect(jobs.recordPublicView('job-1', 'anon:viewer')).rejects.toBe(error);
    expect(events).not.toContain('commit');
  });

  it('rejects a standalone view after a transition instead of treating it as a duplicate', async () => {
    row.status = JobStatus.PAUSED;
    await expect(jobs.recordPublicView('job-1', 'anon:viewer')).rejects.toThrow('not publicly available');
    expect(tx.jobViewLog.create).not.toHaveBeenCalled();
  });

  it('propagates unexpected detail and save persistence failures', async () => {
    const error = new Error('storage unavailable');
    tx.jobViewLog.createMany.mockRejectedValue(error);
    await expect(jobs.findPublicById('job-1', 'anon:viewer')).rejects.toBe(error);
    tx.savedJob.upsert.mockRejectedValue(error);
    await expect(saves.save('student-1', 'job-1')).rejects.toBe(error);
  });
});
