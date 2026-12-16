import {
  Controller,
  Get,
  Header,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  StreamableFile,
  Res,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import {
  StudentProfileResponseDto,
  RequestCampusVerificationResponseDto,
  ConfirmCampusVerificationResponseDto,
  StudentProfileErrorCode,
  UserRole,
  CvSnapshotDto,
  JobRecommendationsResponseDto,
} from '@campusjob/contracts';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { Roles } from '../../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../../shared/decorators/current-user.decorator';
import { UpdateStudentProfileDto } from '../../application/dto/update-student-profile.dto';
import { RequestCampusVerificationDto } from '../../application/dto/request-campus-verification.dto';
import { ConfirmCampusVerificationDto } from '../../application/dto/confirm-campus-verification.dto';
import {
  AVATAR_MAX_FILE_SIZE_BYTES,
  hasUnsafeFilenameChars,
} from '../../application/dto/student-profile-validation.constants';
import { GetStudentProfileUseCase } from '../../application/use-cases/get-student-profile.use-case';
import { UpdateStudentProfileUseCase } from '../../application/use-cases/update-student-profile.use-case';
import { GetCvSnapshotUseCase } from '../../application/use-cases/get-cv-snapshot.use-case';
import { RequestCampusVerificationUseCase } from '../../application/use-cases/request-campus-verification.use-case';
import { ConfirmCampusVerificationUseCase } from '../../application/use-cases/confirm-campus-verification.use-case';
import { UploadStudentAvatarUseCase } from '../../application/use-cases/upload-student-avatar.use-case';
import { GetStudentAvatarUseCase } from '../../application/use-cases/get-student-avatar.use-case';
import { DeleteStudentAvatarUseCase } from '../../application/use-cases/delete-student-avatar.use-case';
import { UploadFileInput } from '../../application/use-cases/upload-cv-file.use-case';
import { GetJobRecommendationsUseCase } from '../../application/use-cases/get-job-recommendations.use-case';
import { GetJobRecommendationsQueryDto } from '../../application/dto/get-job-recommendations-query.dto';

export const AVATAR_FILE_UPLOAD_LIMITS = {
  // Busboy signals the limit at equality. Accept files of exactly 2 MiB.
  fileSize: AVATAR_MAX_FILE_SIZE_BYTES + 1,
  files: 1,
};

export const avatarFileFilter = (
  _req: Request,
  file: { originalname?: string; mimetype?: string },
  callback: (error: Error | null, acceptFile: boolean) => void,
) => {
  if (!file) {
    return callback(
      new BadRequestException({
        statusCode: 400,
        message: 'Vui lòng chọn tệp ảnh đại diện để tải lên.',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      }),
      false,
    );
  }
  const rawName = file.originalname || '';
  if (hasUnsafeFilenameChars(rawName)) {
    return callback(
      new BadRequestException({
        statusCode: 400,
        message:
          'Tên tệp không hợp lệ hoặc chứa ký tự đường dẫn bị cấm (path traversal).',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      }),
      false,
    );
  }
  const ext = rawName.trim().toLowerCase();
  const mime = (file.mimetype || '').trim().toLowerCase();

  const isAllowedExt =
    ext.endsWith('.png') ||
    ext.endsWith('.jpg') ||
    ext.endsWith('.jpeg') ||
    ext.endsWith('.webp');
  const isAllowedMime = [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'application/octet-stream',
  ].includes(mime);

  if (!isAllowedExt || !isAllowedMime) {
    return callback(
      new BadRequestException({
        statusCode: 400,
        message:
          'Định dạng ảnh đại diện không được hỗ trợ. Chỉ chấp nhận tệp PNG, JPEG hoặc WEBP.',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      }),
      false,
    );
  }

  return callback(null, true);
};

/**
 * StudentsController
 *
 * Quản lý hồ sơ sinh viên (UC11–UC12), ảnh đại diện, xác thực email trường (COND-M02-01 / FR-06)
 * và trích xuất Snapshot CV cho hồ sơ ứng tuyển (Contract C-03 / UC37–UC38).
 */
@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@Controller('students')
export class StudentsController {
  constructor(
    private readonly getProfileUseCase: GetStudentProfileUseCase,
    private readonly updateProfileUseCase: UpdateStudentProfileUseCase,
    private readonly getCvSnapshotUseCase: GetCvSnapshotUseCase,
    private readonly requestCampusVerificationUseCase: RequestCampusVerificationUseCase,
    private readonly confirmCampusVerificationUseCase: ConfirmCampusVerificationUseCase,
    private readonly uploadAvatarUseCase: UploadStudentAvatarUseCase,
    private readonly getAvatarUseCase: GetStudentAvatarUseCase,
    private readonly deleteAvatarUseCase: DeleteStudentAvatarUseCase,
    private readonly getJobRecommendationsUseCase: GetJobRecommendationsUseCase,
  ) {}

  /**
   * FIN-AI-01 / UC15 – Nhận gợi ý việc làm cho sinh viên đang đăng nhập
   * GET /api/v1/students/job-recommendations
   */
  @Get('job-recommendations')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'UC15 – Gợi ý việc làm phù hợp cho sinh viên' })
  @ApiResponse({ status: 200, description: 'Danh sách gợi ý việc làm (PERSONALIZED hoặc RECENT)' })
  @ApiResponse({ status: 400, description: 'Tham số limit không hợp lệ' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  async getJobRecommendations(
    @CurrentUser('id') userId: string,
    @Query() query: GetJobRecommendationsQueryDto,
  ): Promise<JobRecommendationsResponseDto> {
    return this.getJobRecommendationsUseCase.execute(userId, query.limit);
  }

  /**
   * UC11 – Xem hồ sơ cá nhân
   * GET /api/v1/students/profile
   */
  @Get('profile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'UC11 – Lấy hồ sơ sinh viên đang đăng nhập' })
  @ApiResponse({ status: 200, description: 'Hồ sơ sinh viên' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  async getProfile(
    @CurrentUser('id') userId: string,
  ): Promise<StudentProfileResponseDto> {
    return this.getProfileUseCase.execute(userId);
  }

  /**
   * UC12 – Cập nhật hồ sơ cá nhân
   * PATCH /api/v1/students/profile
   */
  @Patch('profile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'UC12 – Cập nhật hồ sơ sinh viên' })
  @ApiResponse({ status: 200, description: 'Hồ sơ đã cập nhật thành công' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateStudentProfileDto,
  ): Promise<StudentProfileResponseDto> {
    return this.updateProfileUseCase.execute(userId, dto);
  }

  /**
   * R-M02-02 – Tải lên hoặc thay thế ảnh đại diện sinh viên (PNG/JPEG/WEBP <= 2MB)
   * POST /api/v1/students/profile/avatar
   */
  @Post('profile/avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      preservePath: true,
      limits: AVATAR_FILE_UPLOAD_LIMITS,
      fileFilter: avatarFileFilter,
    }),
  )
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Tải lên hoặc thay thế ảnh đại diện sinh viên (PNG/JPEG/WEBP <= 2MB)',
  })
  @ApiResponse({ status: 200, description: 'Cập nhật ảnh đại diện thành công' })
  @ApiResponse({ status: 400, description: 'Ảnh không hợp lệ hoặc vượt quá 2MB' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  async uploadProfileAvatar(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: UploadFileInput,
  ): Promise<StudentProfileResponseDto> {
    if (!file) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Vui lòng chọn tệp ảnh đại diện để tải lên.',
        error: 'Bad Request',
        code: StudentProfileErrorCode.AVATAR_INVALID_FILE,
      });
    }
    return this.uploadAvatarUseCase.execute(userId, file);
  }

  /**
   * R-M02-02 – Đọc ảnh đại diện của sinh viên đang đăng nhập (không lộ storageKey)
   * GET /api/v1/students/profile/avatar
   */
  @Get('profile/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Tải dữ liệu ảnh đại diện của sinh viên đang đăng nhập',
  })
  @ApiResponse({ status: 200, description: 'Luồng nhị phân của ảnh đại diện' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  @ApiResponse({ status: 404, description: 'Sinh viên chưa cập nhật ảnh đại diện' })
  async getProfileAvatar(
    @CurrentUser('id') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const fileResult = await this.getAvatarUseCase.execute(userId);
    res.set({
      'Content-Type': fileResult.mimeType,
      'Content-Length': fileResult.sizeBytes.toString(),
      'Content-Disposition': `inline; filename="${encodeURIComponent(fileResult.fileName)}"`,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(fileResult.buffer);
  }

  /**
   * R-M02-02 – Xóa ảnh đại diện khỏi hồ sơ sinh viên
   * DELETE /api/v1/students/profile/avatar
   */
  @Delete('profile/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xóa ảnh đại diện khỏi hồ sơ sinh viên' })
  @ApiResponse({ status: 200, description: 'Xóa ảnh đại diện thành công' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  async deleteProfileAvatar(
    @CurrentUser('id') userId: string,
  ): Promise<StudentProfileResponseDto> {
    return this.deleteAvatarUseCase.execute(userId);
  }

  /**
   * COND-M02-01 / FR-06 – Gửi hoặc gửi lại mã OTP xác thực email trường
   * POST /api/v1/students/campus-verification/request
   */
  @Post('campus-verification/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'COND-M02-01 – Gửi mã OTP xác thực email trường đại học',
  })
  @ApiResponse({ status: 200, description: 'Mã OTP đã được gửi qua email' })
  @ApiResponse({
    status: 400,
    description: 'Domain email trường không hợp lệ hoặc đã được xác thực',
  })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  @ApiResponse({
    status: 409,
    description: 'Email trường đã được liên kết với tài khoản sinh viên khác',
  })
  @ApiResponse({
    status: 429,
    description: 'Yêu cầu gửi OTP quá nhanh hoặc vượt quá giới hạn trong giờ',
  })
  async requestCampusVerification(
    @CurrentUser('id') userId: string,
    @Body() dto: RequestCampusVerificationDto,
  ): Promise<RequestCampusVerificationResponseDto> {
    return this.requestCampusVerificationUseCase.execute(userId, dto);
  }

  /**
   * COND-M02-01 / FR-06 – Xác nhận mã OTP xác thực email trường
   * POST /api/v1/students/campus-verification/confirm
   */
  @Post('campus-verification/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'COND-M02-01 – Xác nhận mã OTP để kích hoạt trạng thái xác thực trường',
  })
  @ApiResponse({ status: 200, description: 'Xác thực email trường thành công' })
  @ApiResponse({
    status: 400,
    description: 'Mã OTP không đúng, đã hết hạn hoặc đã được sử dụng',
  })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không phải vai trò STUDENT' })
  @ApiResponse({
    status: 409,
    description: 'Email trường đã được liên kết với tài khoản sinh viên khác',
  })
  @ApiResponse({
    status: 429,
    description: 'Nhập sai mã OTP vượt quá số lần cho phép',
  })
  async confirmCampusVerification(
    @CurrentUser('id') userId: string,
    @Body() dto: ConfirmCampusVerificationDto,
  ): Promise<ConfirmCampusVerificationResponseDto> {
    return this.confirmCampusVerificationUseCase.execute(userId, dto);
  }

  /**
   * Contract C-03 / UC37–UC38 – Lấy bản chụp snapshot CV của sinh viên
   * GET /api/v1/students/cvs/:id/snapshot
   */
  @Get('cvs/:id/snapshot')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Contract C-03 / UC37–UC38 – Lấy bản chụp snapshot CV bất biến phục vụ nộp hồ sơ',
  })
  @ApiParam({
    name: 'id',
    description: 'ID của CV cần trích xuất snapshot thuộc quyền sở hữu của sinh viên',
  })
  @ApiResponse({ status: 200, description: 'Bản chụp Snapshot CV bất biến' })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy CV hoặc không thuộc quyền sở hữu (Anti-IDOR)',
  })
  async getCvSnapshot(
    @CurrentUser('id') userId: string,
    @Param('id') cvId: string,
  ): Promise<CvSnapshotDto> {
    return this.getCvSnapshotUseCase.getOwnedSnapshot(userId, cvId);
  }
}

