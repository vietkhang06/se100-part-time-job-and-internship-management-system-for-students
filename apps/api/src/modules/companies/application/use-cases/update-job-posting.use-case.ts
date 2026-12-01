import {
  Inject,
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import {
  CompanyErrorCode,
  JobErrorCode,
  JobPostingResponseDto,
  JobStatus,
} from '@campusjob/contracts';
import {
  IJobPostingRepository,
  JOB_POSTING_REPOSITORY_TOKEN,
} from '../../domain/repositories/job-posting.repository.interface';
import {
  ICompanyMemberRepository,
  COMPANY_MEMBER_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-member.repository.interface';
import {
  ICompanyBranchRepository,
  COMPANY_BRANCH_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-branch.repository.interface';
import { UpdateJobPostingDto } from '../dto/update-job-posting.dto';

@Injectable()
export class UpdateJobPostingUseCase {
  constructor(
    @Inject(JOB_POSTING_REPOSITORY_TOKEN)
    private readonly jobRepo: IJobPostingRepository,
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
    @Inject(COMPANY_BRANCH_REPOSITORY_TOKEN)
    private readonly branchRepo: ICompanyBranchRepository,
  ) {}

  async execute(
    maTaiKhoan: string,
    maTin: string,
    dto: UpdateJobPostingDto,
  ): Promise<JobPostingResponseDto> {
    const membership = await this.memberRepo.findActiveByUserId(maTaiKhoan);
    if (!membership) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Tài khoản chưa được liên kết với doanh nghiệp nào.',
        error: 'Not Found',
        code: CompanyErrorCode.EMPLOYER_HAS_NO_COMPANY,
      });
    }

    if (!membership.hasManagementPermission()) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          'Chỉ chủ sở hữu hoặc quản trị viên doanh nghiệp mới có quyền chỉnh sửa tin tuyển dụng.',
        error: 'Forbidden',
        code: CompanyErrorCode.FORBIDDEN,
      });
    }

    const job = await this.jobRepo.findById(maTin);
    if (!job) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy tin tuyển dụng.',
        error: 'Not Found',
        code: JobErrorCode.JOB_NOT_FOUND,
      });
    }

    // Kiểm tra quyền sở hữu đối với tin tuyển dụng (Tenant Isolation)
    if (job.maDoanhNghiep !== membership.maDoanhNghiep) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Bạn không có quyền chỉnh sửa tin tuyển dụng của doanh nghiệp khác.',
        error: 'Forbidden',
        code: JobErrorCode.JOB_NOT_OWNED,
      });
    }

    if (job.trangThai === JobStatus.CLOSED) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Tin tuyển dụng đã đóng không thể chỉnh sửa thông tin.',
        error: 'Bad Request',
        code: JobErrorCode.JOB_INVALID_STATE_TRANSITION,
      });
    }

    // Nếu đổi chi nhánh, kiểm tra chi nhánh mới có thuộc doanh nghiệp không
    if (dto.maChiNhanh && dto.maChiNhanh !== job.maChiNhanh) {
      const branch = await this.branchRepo.findById(dto.maChiNhanh);
      if (!branch || branch.maDoanhNghiep !== membership.maDoanhNghiep) {
        throw new ForbiddenException({
          statusCode: 403,
          message:
            'Chi nhánh được chọn không tồn tại hoặc không thuộc doanh nghiệp của bạn.',
          error: 'Forbidden',
          code: JobErrorCode.JOB_BRANCH_NOT_OWNED,
        });
      }
    }

    let parsedDeadline: Date | undefined;
    if (dto.hanNop) {
      parsedDeadline = new Date(dto.hanNop);
      if (isNaN(parsedDeadline.getTime())) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Hạn nộp hồ sơ không hợp lệ.',
          error: 'Bad Request',
          code: JobErrorCode.VALIDATION_ERROR,
        });
      }
      if (parsedDeadline.getTime() <= Date.now()) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'Hạn nộp hồ sơ phải là một thời điểm trong tương lai.',
          error: 'Bad Request',
          code: JobErrorCode.VALIDATION_ERROR,
        });
      }
    }

    const newSalaryMin = dto.luongToiThieu !== undefined ? dto.luongToiThieu : job.luongToiThieu;
    const newSalaryMax = dto.luongToiDa !== undefined ? dto.luongToiDa : job.luongToiDa;
    if (
      newSalaryMin !== null &&
      newSalaryMax !== null &&
      newSalaryMin !== undefined &&
      newSalaryMax !== undefined &&
      newSalaryMin > newSalaryMax
    ) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Mức lương tối thiểu không được lớn hơn mức lương tối đa.',
        error: 'Bad Request',
        code: JobErrorCode.VALIDATION_ERROR,
      });
    }

    const updated = await this.jobRepo.update(maTin, {
      maChiNhanh: dto.maChiNhanh,
      tieuDe: dto.tieuDe?.trim(),
      moTa: dto.moTa?.trim(),
      nganhNghe: dto.nganhNghe?.trim(),
      loaiCongViec: dto.loaiCongViec,
      kyNangYeuCau: dto.kyNangYeuCau,
      soLuongTuyen: dto.soLuongTuyen,
      mucLuongHienThi: dto.mucLuongHienThi !== undefined ? dto.mucLuongHienThi?.trim() ?? null : undefined,
      luongToiThieu: dto.luongToiThieu,
      luongToiDa: dto.luongToiDa,
      luongThoaThuan: dto.luongThoaThuan,
      lichLamViec: dto.lichLamViec !== undefined ? dto.lichLamViec?.trim() ?? null : undefined,
      quyenLoi: dto.quyenLoi !== undefined ? dto.quyenLoi?.trim() ?? null : undefined,
      hanNop: parsedDeadline,
    });

    return { job: updated.toDto() };
  }
}
