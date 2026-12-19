import { CompanyMemberRole, CompanyMemberStatus, JobStatus, JobType } from '@campusjob/contracts';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import { CompanyMemberEntity } from '../../domain/entities/company-member.entity';
import { IJobPostingRepository } from '../../domain/repositories/job-posting.repository.interface';
import { ICompanyMemberRepository } from '../../domain/repositories/company-member.repository.interface';
import { JobReportTargetResolver } from './job-report-target.resolver';

describe('JobReportTargetResolver (M03 / C-17 / C-08)', () => {
  let jobRepo: jest.Mocked<IJobPostingRepository>;
  let memberRepo: jest.Mocked<ICompanyMemberRepository>;
  let resolver: JobReportTargetResolver;

  const mockJob = new JobPostingEntity({
    id: 'job-1',
    companyId: 'comp-1',
    branchId: 'branch-1',
    title: 'Thực tập sinh Lập trình Web Fullstack',
    description: 'Mô tả công việc chi tiết',
    industry: 'CNTT',
    type: JobType.INTERNSHIP,
    skills: ['TypeScript', 'NestJS'],
    quantity: 3,
    deadline: new Date(Date.now() + 86400000),
    status: JobStatus.OPEN,
  });

  const mockOwnerMember = {
    member: new CompanyMemberEntity({
      id: 'mem-1',
      companyId: 'comp-1',
      userId: 'user-employer-1',
      role: CompanyMemberRole.OWNER,
      status: CompanyMemberStatus.ACTIVE,
    }),
    user: {
      email: 'recruiter@abc.com',
      fullName: 'Phạm Nhà Tuyển Dụng',
    },
  };

  beforeEach(() => {
    jobRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findByCompanyId: jest.fn(),
      update: jest.fn(),
      countByBranchId: jest.fn(),
      searchPublic: jest.fn(),
      findPublicById: jest.fn(),
      recordPublicView: jest.fn(),
      closeExpiredJobs: jest.fn(),
      findExpiringJobs: jest.fn(),
      getAdminJobMetrics: jest.fn(),
      getSingleJobMetrics: jest.fn(),
    };
    memberRepo = {
      findByCompanyAndUser: jest.fn(),
      findActiveByUserId: jest.fn(),
      findAllByUserId: jest.fn(),
      findActiveMembersByCompanyId: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };
    resolver = new JobReportTargetResolver(jobRepo, memberRepo);
  });

  it('trả về null khi tin tuyển dụng không tồn tại (tiêu chí 1: target không tồn tại bị từ chối)', async () => {
    jobRepo.findById.mockResolvedValue(null);

    const result = await resolver.resolve('non-existent-job');

    expect(result).toBeNull();
    expect(jobRepo.findById).toHaveBeenCalledWith('non-existent-job');
    expect(memberRepo.findActiveMembersByCompanyId).not.toHaveBeenCalled();
  });

  it('trả về thông tin tin tuyển dụng hợp lệ kèm chủ sở hữu doanh nghiệp sở hữu tin', async () => {
    jobRepo.findById.mockResolvedValue(mockJob);
    memberRepo.findActiveMembersByCompanyId.mockResolvedValue([mockOwnerMember]);

    const result = await resolver.resolve('job-1');

    expect(result).toEqual({
      ownerUserId: 'user-employer-1',
      label: 'Thực tập sinh Lập trình Web Fullstack',
    });
    expect(memberRepo.findActiveMembersByCompanyId).toHaveBeenCalledWith('comp-1');
  });

  it('trả về ownerUserId = null nếu công ty sở hữu tin chưa có thành viên nào', async () => {
    jobRepo.findById.mockResolvedValue(mockJob);
    memberRepo.findActiveMembersByCompanyId.mockResolvedValue([]);

    const result = await resolver.resolve('job-1');

    expect(result).toEqual({
      ownerUserId: null,
      label: 'Thực tập sinh Lập trình Web Fullstack',
    });
  });

  it('trả về null khi tin tuyển dụng đang ở trạng thái PENDING_APPROVAL (chưa từng công khai)', async () => {
    const pendingJob = new JobPostingEntity({
      ...mockJob,
      status: JobStatus.PENDING_APPROVAL,
    });
    jobRepo.findById.mockResolvedValue(pendingJob);

    const result = await resolver.resolve('job-pending');

    expect(result).toBeNull();
    expect(memberRepo.findActiveMembersByCompanyId).not.toHaveBeenCalled();
  });

  it('vẫn phân giải được tin tuyển dụng đã đóng (CLOSED) để bảo toàn quyền báo cáo tin từng công khai', async () => {
    const closedJob = new JobPostingEntity({
      ...mockJob,
      status: JobStatus.CLOSED,
    });
    jobRepo.findById.mockResolvedValue(closedJob);
    memberRepo.findActiveMembersByCompanyId.mockResolvedValue([mockOwnerMember]);

    const result = await resolver.resolve('job-closed');

    expect(result).toEqual({
      ownerUserId: 'user-employer-1',
      label: 'Thực tập sinh Lập trình Web Fullstack',
    });
  });
});
