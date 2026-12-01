import {
  Inject,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole, CvErrorCode } from '@campusjob/contracts';
import {
  ICvRepository,
  CV_REPOSITORY_TOKEN,
} from '../../domain/repositories/cv.repository.interface';
import {
  IStudentProfileRepository,
  STUDENT_PROFILE_REPOSITORY_TOKEN,
} from '../../domain/repositories/student-profile.repository.interface';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { PrismaService } from '../../../../shared/database/prisma.service';

export interface DownloadCvFileResult {
  buffer: Buffer;
  tenTep: string;
  loaiMime: string;
  kichThuocByte: number;
}

@Injectable()
export class DownloadCvFileUseCase {
  constructor(
    @Inject(CV_REPOSITORY_TOKEN)
    private readonly cvRepo: ICvRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY_TOKEN)
    private readonly profileRepo: IStudentProfileRepository,
    private readonly fileAssetService: FileAssetService,
    private readonly prisma: PrismaService,
  ) {}

  private extractSnapshotMeta(banChupCV: unknown): {
    maTep: string | null;
    tenCV: string | null;
  } {
    if (!banChupCV || typeof banChupCV !== 'object' || Array.isArray(banChupCV)) {
      return { maTep: null, tenCV: null };
    }
    const record = banChupCV as Record<string, unknown>;
    const maTep =
      typeof record.maTep === 'string' && record.maTep.trim().length > 0
        ? record.maTep.trim()
        : null;
    const title =
      typeof record.tenCV === 'string' && record.tenCV.trim().length > 0
        ? record.tenCV.trim()
        : null;
    return { maTep, tenCV: title };
  }

  async execute(
    maTaiKhoan: string,
    maCV: string,
    userRole: UserRole = UserRole.STUDENT,
  ): Promise<DownloadCvFileResult> {
    // 1. Quản trị viên (ADMIN) & Kiểm duyệt viên (MODERATOR) có quyền xem tệp kiểm tra nội dung
    if (userRole === UserRole.ADMIN || userRole === UserRole.MODERATOR) {
      const cv = await this.cvRepo.findById(maCV);
      let targetFileAssetId = cv?.maTep ?? null;
      let fallbackTitle = cv?.tenCV ?? 'cv';

      if (!targetFileAssetId && this.prisma.application?.findFirst) {
        const appWithCv = await this.prisma.application.findFirst({
          where: { maCV },
          orderBy: { ngayNop: 'desc' },
        });
        const snap = this.extractSnapshotMeta(appWithCv?.banChupCV);
        if (snap.maTep) {
          targetFileAssetId = snap.maTep;
          if (snap.tenCV) fallbackTitle = snap.tenCV;
        }
      }

      if (!targetFileAssetId) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy CV hoặc CV không có tệp tài liệu đính kèm.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      const file = await this.fileAssetService.getFile(targetFileAssetId);
      const tenTep =
        file.fileAsset.tenGoc ||
        `${fallbackTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

      return {
        buffer: file.buffer,
        tenTep,
        loaiMime: file.fileAsset.loaiMime,
        kichThuocByte: file.fileAsset.kichThuocByte,
      };
    }

    // 2. Nhà tuyển dụng (EMPLOYER - Contract C-04 & C-03):
    // Chỉ được phép tải nếu sinh viên đã nộp đơn ứng tuyển với CV này vào tin tuyển dụng thuộc công ty của Employer.
    // Ưu tiên lấy fileAssetId từ cvSnapshot bất biến để bảo toàn tham chiếu ngay cả khi sinh viên cập nhật/xóa CV gốc sau đó.
    if (userRole === UserRole.EMPLOYER) {
      const cv = await this.cvRepo.findById(maCV);

      const managedJobs = await this.prisma.jobPosting.findMany({
        where: {
          company: {
            members: {
              some: {
                maTaiKhoan,
                trangThai: 'ACTIVE',
              },
            },
          },
        },
        select: { maTin: true },
      });
      const managedJobIds = managedJobs.map((j) => j.maTin);

      const application =
        managedJobIds.length > 0
          ? await this.prisma.application.findFirst({
              where: {
                maCV,
                maTin: { in: managedJobIds },
              },
              orderBy: { ngayNop: 'desc' },
            })
          : null;

      const snap = this.extractSnapshotMeta(application?.banChupCV);
      const targetFileAssetId = snap.maTep ?? cv?.maTep ?? null;
      const fallbackTitle = snap.tenCV ?? cv?.tenCV ?? 'cv';

      if (!cv && !application) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy CV hoặc CV không có tệp tài liệu đính kèm.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      if (!application) {
        throw new ForbiddenException({
          statusCode: 403,
          message:
            'Bạn không có quyền truy cập tệp CV này do chưa có hồ sơ ứng tuyển liên quan.',
          error: 'Forbidden',
          code: 'FORBIDDEN',
        });
      }

      if (!targetFileAssetId) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy CV hoặc CV không có tệp tài liệu đính kèm.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      const file = await this.fileAssetService.getFile(targetFileAssetId);
      const tenTep =
        file.fileAsset.tenGoc ||
        `${fallbackTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

      return {
        buffer: file.buffer,
        tenTep,
        loaiMime: file.fileAsset.loaiMime,
        kichThuocByte: file.fileAsset.kichThuocByte,
      };
    }

    // 3. Sinh viên (STUDENT): Chỉ chủ sở hữu CV mới được phép tải tệp của mình (Anti-IDOR)
    if (userRole === UserRole.STUDENT) {
      const profile = await this.profileRepo.findByUserId(maTaiKhoan);
      if (!profile) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      const cv = await this.cvRepo.findById(maCV);
      if (cv && cv.maHoSo !== profile.maHoSo) {
        // Anti-IDOR: Không để lộ sự tồn tại của CV thuộc sở hữu sinh viên khác
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      let targetFileAssetId = cv?.maTep ?? null;
      let fallbackTitle = cv?.tenCV ?? 'cv';

      // Nếu CV gốc đã bị xóa sau khi đơn ứng tuyển kết thúc, cho phép sinh viên chính chủ tải lại từ snapshot đơn của mình
      if (!targetFileAssetId && !cv && this.prisma.application?.findFirst) {
        const ownApp = await this.prisma.application.findFirst({
          where: {
            maCV,
            maTaiKhoanSinhVien: { in: [maTaiKhoan, profile.maHoSo] },
          },
          orderBy: { ngayNop: 'desc' },
        });
        const snap = this.extractSnapshotMeta(ownApp?.banChupCV);
        if (snap.maTep) {
          targetFileAssetId = snap.maTep;
          if (snap.tenCV) fallbackTitle = snap.tenCV;
        }
      }

      if (!cv && !targetFileAssetId) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'Không tìm thấy CV hoặc bạn không có quyền truy cập.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      if (!targetFileAssetId) {
        throw new NotFoundException({
          statusCode: 404,
          message: 'CV này không có tệp tài liệu đính kèm để tải xuống.',
          error: 'Not Found',
          code: CvErrorCode.CV_NOT_FOUND,
        });
      }

      // fileAssetService.getFile kiểm tra quyền sở hữu với userId
      const file = await this.fileAssetService.getFile(targetFileAssetId, maTaiKhoan);
      const tenTep =
        file.fileAsset.tenGoc ||
        `${fallbackTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;

      return {
        buffer: file.buffer,
        tenTep,
        loaiMime: file.fileAsset.loaiMime,
        kichThuocByte: file.fileAsset.kichThuocByte,
      };
    }

    throw new ForbiddenException({
      statusCode: 403,
      message: 'Bạn không có quyền truy cập tệp CV này.',
      error: 'Forbidden',
    });
  }
}
