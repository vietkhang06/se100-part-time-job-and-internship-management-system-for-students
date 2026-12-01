import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompanyErrorCode,
  CompanyVerificationDto,
  FileAssetStatus,
} from '@campusjob/contracts';
import {
  ICompanyMemberRepository,
  COMPANY_MEMBER_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-member.repository.interface';
import {
  ICompanyVerificationRepository,
  COMPANY_VERIFICATION_REPOSITORY_TOKEN,
} from '../../domain/repositories/company-verification.repository.interface';

@Injectable()
export class GetCompanyVerificationHistoryUseCase {
  constructor(
    @Inject(COMPANY_MEMBER_REPOSITORY_TOKEN)
    private readonly memberRepo: ICompanyMemberRepository,
    @Inject(COMPANY_VERIFICATION_REPOSITORY_TOKEN)
    private readonly verificationRepo: ICompanyVerificationRepository,
  ) {}

  async execute(
    maTaiKhoan: string,
    isAdmin = false,
    maDoanhNghiep?: string,
  ): Promise<{ data: CompanyVerificationDto[] }> {
    let resolvedCompanyId = maDoanhNghiep;

    if (!isAdmin) {
      const membership = await this.memberRepo.findActiveByUserId(maTaiKhoan);
      if (!membership) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Tài khoản chưa được liên kết với doanh nghiệp nào.',
          error: 'Not Found',
          code: CompanyErrorCode.EMPLOYER_HAS_NO_COMPANY,
        });
      }
      resolvedCompanyId = membership.maDoanhNghiep;
    }

    if (!resolvedCompanyId) {
      throw new NotFoundException({
        statusCode: 404,
        message: 'Không tìm thấy thông tin doanh nghiệp.',
        error: 'Not Found',
        code: CompanyErrorCode.COMPANY_NOT_FOUND,
      });
    }

    const records = await this.verificationRepo.findAllByCompanyId(
      resolvedCompanyId,
    );

    return {
      data: records.map((r) => ({
        maHoSoXacThuc: r.maHoSoXacThuc,
        maDoanhNghiep: r.maDoanhNghiep,
        maNguoiDuyet: r.maNguoiDuyet,
        trangThai: r.trangThai,
        lyDoTuChoi: r.lyDoTuChoi,
        thoiDiemGuiDuyet: r.thoiDiemGuiDuyet.toISOString(),
        thoiDiemDuyet: r.thoiDiemDuyet ? r.thoiDiemDuyet.toISOString() : null,
        thoiDiemTao: r.thoiDiemTao.toISOString(),
        thoiDiemCapNhat: r.thoiDiemCapNhat.toISOString(),
        documents: r.documents.map((d) => ({
          maTaiLieu: d.maTaiLieu,
          maHoSoXacThuc: d.maHoSoXacThuc,
          maTep: d.maTep,
          loaiTaiLieu: d.loaiTaiLieu,
          thoiDiemTao: d.thoiDiemTao.toISOString(),
          fileAsset: d.fileAsset
            ? {
                maTep: d.fileAsset.maTep,
                maChuSoHuu: '', // sanitize
                tenGoc: d.fileAsset.tenGoc,
                loaiMime: d.fileAsset.loaiMime,
                kichThuocByte: d.fileAsset.kichThuocByte,
                maBamSha256: '', // sanitize
                khoaLuuTru: '', // sanitize: never expose storage keys
                trangThai: FileAssetStatus.PERMANENT,
                thoiDiemTaiLen: d.fileAsset.thoiDiemTaiLen.toISOString(),
                thoiDiemCapNhat: d.fileAsset.thoiDiemTaiLen.toISOString(),
              }
            : null,
        })),
      })),
    };
  }
}
