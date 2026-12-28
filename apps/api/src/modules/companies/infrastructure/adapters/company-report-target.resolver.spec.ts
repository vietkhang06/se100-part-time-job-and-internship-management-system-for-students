import { CompanyMemberRole, CompanyMemberStatus, CompanyVerificationStatus } from '@campusjob/contracts';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { CompanyMemberEntity } from '../../domain/entities/company-member.entity';
import { ICompanyRepository } from '../../domain/repositories/company.repository.interface';
import { ICompanyMemberRepository } from '../../domain/repositories/company-member.repository.interface';
import { CompanyReportTargetResolver } from './company-report-target.resolver';

describe('CompanyReportTargetResolver (M03 / C-17 / C-04)', () => {
  let companyRepo: jest.Mocked<ICompanyRepository>;
  let memberRepo: jest.Mocked<ICompanyMemberRepository>;
  let resolver: CompanyReportTargetResolver;

  const mockCompany = new CompanyEntity({
    id: 'comp-1',
    name: 'Công ty Cổ phần Công nghệ ABC',
    taxId: '0101234567',
    verificationStatus: CompanyVerificationStatus.VERIFIED,
  });

  const mockOwnerMember = {
    member: new CompanyMemberEntity({
      id: 'mem-1',
      companyId: 'comp-1',
      userId: 'user-owner-1',
      role: CompanyMemberRole.OWNER,
      status: CompanyMemberStatus.ACTIVE,
    }),
    user: {
      email: 'owner@abc.com',
      fullName: 'Nguyễn Văn Chủ',
    },
  };

  beforeEach(() => {
    companyRepo = {
      findById: jest.fn(),
      findByTaxId: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      searchPublic: jest.fn(),
      findPublicById: jest.fn(),
      isPublicLogoAsset: jest.fn(),
    };
    memberRepo = {
      findByCompanyAndUser: jest.fn(),
      findActiveByUserId: jest.fn(),
      findAllByUserId: jest.fn(),
      findActiveMembersByCompanyId: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };
    resolver = new CompanyReportTargetResolver(companyRepo, memberRepo);
  });

  it('trả về null khi doanh nghiệp không tồn tại (tiêu chí 1: target không tồn tại bị từ chối)', async () => {
    companyRepo.findById.mockResolvedValue(null);

    const result = await resolver.resolve('non-existent-comp');

    expect(result).toBeNull();
    expect(companyRepo.findById).toHaveBeenCalledWith('non-existent-comp');
    expect(memberRepo.findActiveMembersByCompanyId).not.toHaveBeenCalled();
  });

  it('trả về thông tin đối tượng hợp lệ với ownerUserId và tên an toàn', async () => {
    companyRepo.findById.mockResolvedValue(mockCompany);
    memberRepo.findActiveMembersByCompanyId.mockResolvedValue([mockOwnerMember]);

    const result = await resolver.resolve('comp-1');

    expect(result).toEqual({
      ownerUserId: 'user-owner-1',
      label: 'Công ty Cổ phần Công nghệ ABC',
    });
  });

  it('lấy fallback userId của thành viên đầu tiên nếu không có thành viên vai trò OWNER', async () => {
    const mockStaffMember = {
      member: new CompanyMemberEntity({
        id: 'mem-2',
        companyId: 'comp-1',
        userId: 'user-staff-2',
        role: CompanyMemberRole.HR_MANAGER,
        status: CompanyMemberStatus.ACTIVE,
      }),
      user: {
        email: 'hr@abc.com',
        fullName: 'Trần Thị Nhân Sự',
      },
    };

    companyRepo.findById.mockResolvedValue(mockCompany);
    memberRepo.findActiveMembersByCompanyId.mockResolvedValue([mockStaffMember]);

    const result = await resolver.resolve('comp-1');

    expect(result).toEqual({
      ownerUserId: 'user-staff-2',
      label: 'Công ty Cổ phần Công nghệ ABC',
    });
  });

  it('trả về ownerUserId = null nếu doanh nghiệp chưa có bất kỳ thành viên nào', async () => {
    companyRepo.findById.mockResolvedValue(mockCompany);
    memberRepo.findActiveMembersByCompanyId.mockResolvedValue([]);

    const result = await resolver.resolve('comp-1');

    expect(result).toEqual({
      ownerUserId: null,
      label: 'Công ty Cổ phần Công nghệ ABC',
    });
  });
});
