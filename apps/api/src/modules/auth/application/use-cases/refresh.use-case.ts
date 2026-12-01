import {
  Injectable,
  Inject,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserStatus, AuthUserDto, AuthErrorCode } from '@campusjob/contracts';
import {
  USER_REPOSITORY_TOKEN,
  IUserRepository,
} from '../../../users/domain/repositories/user.repository.interface';
import {
  AUTH_SESSION_REPOSITORY_TOKEN,
  IAuthSessionRepository,
} from '../../domain/repositories/auth-session.repository.interface';
import { TokenUtils } from '../../infrastructure/security/token.utils';

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}

@Injectable()
export class RefreshUseCase {
  private readonly logger = new Logger(RefreshUseCase.name);
  private readonly refreshTtlDays: number;

  constructor(
    @Inject(AUTH_SESSION_REPOSITORY_TOKEN)
    private readonly authSessionRepository: IAuthSessionRepository,
    @Inject(USER_REPOSITORY_TOKEN)
    private readonly userRepository: IUserRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.refreshTtlDays = Number(
      this.configService.get<number>('REFRESH_TOKEN_TTL_DAYS', 30),
    );
  }

  async execute(
    refreshToken?: string,
    trinhDuyet?: string,
    diaChiIP?: string,
  ): Promise<RefreshResult> {
    if (!refreshToken) {
      throw new UnauthorizedException({
        message: 'Không tìm thấy refresh token.',
        code: AuthErrorCode.REFRESH_TOKEN_MISSING,
      });
    }

    const maBamToken = TokenUtils.hashToken(refreshToken);
    const session = await this.authSessionRepository.findByTokenHash(maBamToken);

    if (!session) {
      throw new UnauthorizedException({
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        code: AuthErrorCode.REFRESH_TOKEN_INVALID,
      });
    }

    // Reuse detection: If session was already revoked, revoke the entire token family!
    if (session.isRevoked()) {
      this.logger.warn(
        `Refresh token reuse detected for family ${session.nhomToken}! Revoking all sessions.`,
      );
      await this.authSessionRepository.revokeFamily(session.nhomToken);
      throw new UnauthorizedException({
        message:
          'Phát hiện hành vi sử dụng lại token đã thu hồi. Tất cả phiên đăng nhập liên quan đã bị hủy.',
        code: AuthErrorCode.REFRESH_TOKEN_REUSED,
      });
    }

    if (session.isExpired()) {
      throw new UnauthorizedException({
        message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        code: AuthErrorCode.REFRESH_TOKEN_EXPIRED,
      });
    }

    // Check user and account status before rotating session
    const user = await this.userRepository.findById(session.maTaiKhoan);
    if (!user) {
      throw new UnauthorizedException({
        message: 'Tài khoản không tồn tại.',
        code: AuthErrorCode.UNAUTHORIZED,
      });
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

    if (user.trangThai === UserStatus.PENDING_VERIFICATION) {
      throw new ForbiddenException({
        message:
          'Tài khoản chưa được xác minh email. Vui lòng kiểm tra email để kích hoạt hoặc yêu cầu gửi lại mã.',
        code: AuthErrorCode.ACCOUNT_PENDING_VERIFICATION,
      });
    }

    // Rotate token
    const newRefreshToken = TokenUtils.generateRandomToken(40);
    const newTokenHash = TokenUtils.hashToken(newRefreshToken);
    const thoiDiemHetHan = new Date(
      Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000,
    );

    const newSession = await this.authSessionRepository.rotateSession(
      session.maPhien,
      {
        maTaiKhoan: session.maTaiKhoan,
        phienBanToken: user.phienBanToken,
        maBamToken: newTokenHash,
        nhomToken: session.nhomToken,
        trinhDuyet: trinhDuyet ?? null,
        diaChiIP: diaChiIP ?? null,
        thoiDiemHetHan,
      },
    );

    const accessToken = this.jwtService.sign({
      sub: user.maTaiKhoan,
      email: user.email,
      vaiTro: user.vaiTro,
      sessionId: newSession.maPhien,
      ...(user.phienBanToken ? { phienBanToken: user.phienBanToken } : {}),
    });

    this.logger.log(`Session refreshed successfully for user: ${user.maTaiKhoan}`);

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: {
        maTaiKhoan: user.maTaiKhoan,
        email: user.email,
        hoTen: user.hoTen,
        vaiTro: user.vaiTro,
        trangThai: user.trangThai,
        daXacMinhEmail: user.isVerified(),
      },
    };
  }
}
