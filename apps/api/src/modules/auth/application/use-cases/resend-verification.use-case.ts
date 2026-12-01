import {
  Injectable,
  Inject,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  ResendVerificationResponseDto,
  UserStatus,
  AuthErrorCode,
} from '@campusjob/contracts';
import {
  USER_REPOSITORY_TOKEN,
  IUserRepository,
} from '../../../users/domain/repositories/user.repository.interface';
import {
  EMAIL_VERIFICATION_TOKEN_REPOSITORY_TOKEN,
  IEmailVerificationTokenRepository,
} from '../../domain/repositories/email-verification-token.repository.interface';
import {
  MAIL_SERVICE_TOKEN,
  IMailService,
} from '../../../../shared/mail/mail.service.interface';
import { ResendVerificationDto } from '../dto/resend-verification.dto';
import { TokenUtils } from '../../infrastructure/security/token.utils';
import { VERIFICATION_TOKEN_TTL_MS } from './register.use-case';

export const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

@Injectable()
export class ResendVerificationUseCase {
  private readonly logger = new Logger(ResendVerificationUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY_TOKEN)
    private readonly userRepository: IUserRepository,
    @Inject(EMAIL_VERIFICATION_TOKEN_REPOSITORY_TOKEN)
    private readonly tokenRepository: IEmailVerificationTokenRepository,
    @Inject(MAIL_SERVICE_TOKEN)
    private readonly mailService: IMailService,
  ) {}

  async execute(dto: ResendVerificationDto): Promise<ResendVerificationResponseDto> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);

    // To prevent user enumeration while adhering to business rules:
    if (!user) {
      return {
        message: 'If your account is registered, a new verification email has been sent.',
      };
    }

    if (user.trangThai === UserStatus.SUSPENDED) {
      throw new ForbiddenException({
        message: 'Tài khoản đã bị đình chỉ hoạt động.',
        code: AuthErrorCode.ACCOUNT_SUSPENDED,
      });
    }

    if (user.trangThai === UserStatus.LOCKED) {
      throw new ForbiddenException({
        message: 'Tài khoản đang bị khóa tạm thời. Vui lòng liên hệ quản trị viên.',
        code: AuthErrorCode.ACCOUNT_LOCKED,
      });
    }

    if (user.isVerified()) {
      throw new BadRequestException('This account has already been verified.');
    }

    // Check cooldown from latest token
    const latestToken = await this.tokenRepository.findLatestByUserId(user.maTaiKhoan);
    if (latestToken && latestToken.thoiDiemTao) {
      const elapsed = Date.now() - latestToken.thoiDiemTao.getTime();
      if (elapsed < RESEND_COOLDOWN_MS) {
        const remainingSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        throw new HttpException(
          `Please wait ${remainingSec} seconds before requesting another verification email`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // Invalidate prior pending tokens
    await this.tokenRepository.invalidatePendingTokensForUser(user.maTaiKhoan);

    // Generate new token
    const rawToken = TokenUtils.generateRandomToken(32);
    const maBamToken = TokenUtils.hashToken(rawToken);
    const thoiDiemHetHan = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await this.tokenRepository.create({
      maTaiKhoan: user.maTaiKhoan,
      maBamToken,
      thoiDiemHetHan,
    });

    // Dispatch email
    await this.mailService.sendVerificationEmail(user.email, rawToken);

    this.logger.log(`Resent verification email for user ${user.maTaiKhoan}`);

    return {
      message: 'A new verification email has been sent. Please check your inbox.',
    };
  }
}
