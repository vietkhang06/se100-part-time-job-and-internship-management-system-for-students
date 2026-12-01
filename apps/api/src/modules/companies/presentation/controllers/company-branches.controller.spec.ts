import { Test, TestingModule } from '@nestjs/testing';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
} from '@campusjob/contracts';
import { CompanyBranchesController } from './company-branches.controller';
import { CreateBranchUseCase } from '../../application/use-cases/create-branch.use-case';
import { ListBranchesUseCase } from '../../application/use-cases/list-branches.use-case';
import { GetBranchDetailUseCase } from '../../application/use-cases/get-branch-detail.use-case';
import { UpdateBranchUseCase } from '../../application/use-cases/update-branch.use-case';
import { DeleteBranchUseCase } from '../../application/use-cases/delete-branch.use-case';
import { InMemoryCompanyBranchRepository } from '../../infrastructure/persistence/in-memory-company-branch.repository';
import { InMemoryCompanyMemberRepository } from '../../infrastructure/persistence/in-memory-company-member.repository';
import { COMPANY_BRANCH_REPOSITORY_TOKEN } from '../../domain/repositories/company-branch.repository.interface';
import { COMPANY_MEMBER_REPOSITORY_TOKEN } from '../../domain/repositories/company-member.repository.interface';

describe('CompanyBranchesController', () => {
  let controller: CompanyBranchesController;
  let branchRepo: InMemoryCompanyBranchRepository;
  let memberRepo: InMemoryCompanyMemberRepository;

  const employerUserId = 'user-emp-branch-1';
  const maDoanhNghiep = 'company-branch-test-1';
  let maChiNhanh: string;

  beforeEach(async () => {
    branchRepo = new InMemoryCompanyBranchRepository();
    memberRepo = new InMemoryCompanyMemberRepository();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CompanyBranchesController],
      providers: [
        CreateBranchUseCase,
        ListBranchesUseCase,
        GetBranchDetailUseCase,
        UpdateBranchUseCase,
        DeleteBranchUseCase,
        {
          provide: COMPANY_BRANCH_REPOSITORY_TOKEN,
          useValue: branchRepo,
        },
        {
          provide: COMPANY_MEMBER_REPOSITORY_TOKEN,
          useValue: memberRepo,
        },
      ],
    }).compile();

    controller = module.get<CompanyBranchesController>(
      CompanyBranchesController,
    );

    // Seed membership
    await memberRepo.create({
      maDoanhNghiep,
      maTaiKhoan: employerUserId,
      vaiTro: CompanyMemberRole.OWNER,
      trangThai: CompanyMemberStatus.ACTIVE,
    });

    // Seed initial branch
    const branch = await branchRepo.create({
      maDoanhNghiep,
      tenChiNhanh: 'Headquarter Branch',
      diaChi: '100 Main Street',
      thanhPho: 'Ha Noi',
      viDo: 21.0285,
      kinhDo: 105.8542,
      laTruSoChinh: true,
    });
    maChiNhanh = branch.maChiNhanh;
  });

  it('should list branches for employer', async () => {
    const res = await controller.list(employerUserId);
    expect(res.data.length).toBe(1);
    expect(res.data[0].tenChiNhanh).toBe('Headquarter Branch');
    expect(res.data[0].viDo).toBe(21.0285);
  });

  it('should get branch detail by ID', async () => {
    const res = await controller.getDetail(employerUserId, maChiNhanh);
    expect(res.branch.maChiNhanh).toBe(maChiNhanh);
    expect(res.branch.kinhDo).toBe(105.8542);
  });

  it('should create new branch with coordinates', async () => {
    const res = await controller.create(employerUserId, {
      tenChiNhanh: 'Da Nang Branch',
      diaChi: '50 Bach Dang',
      thanhPho: 'Da Nang',
      viDo: 16.0544,
      kinhDo: 108.2022,
    });
    expect(res.branch).toBeDefined();
    expect(res.branch.tenChiNhanh).toBe('Da Nang Branch');
    expect(res.branch.viDo).toBe(16.0544);
    expect(res.branch.kinhDo).toBe(108.2022);
  });

  it('should update existing branch', async () => {
    const res = await controller.update(employerUserId, maChiNhanh, {
      tenChiNhanh: 'HQ Branch Updated',
    });
    expect(res.branch.tenChiNhanh).toBe('HQ Branch Updated');
  });

  it('should delete branch', async () => {
    const res = await controller.delete(employerUserId, maChiNhanh);
    expect(res.deletedBranchId).toBe(maChiNhanh);
  });
});
