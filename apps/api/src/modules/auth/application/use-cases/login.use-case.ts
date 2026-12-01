import {
  Injectable,
  Inject,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import { UserStatus, AuthUserDto, AuthErrorCode } from '@campusjob/contracts';
import {
  USER_REPOSITORY_TOKEN,
  IUserRepository,
} from '../../../users/domain/repositories/user.repository.interface';
import {
  AUTH_SESSION_REPOSITORY_TOKEN,
  IAuthSessionRepository,
} from '../../domain/repositories/auth-session.repository.interface';
import { LoginDto } from '../dto/login.dto';
import { PasswordHasher } from '../../infrastructure/security/password-hasher';
import { TokenUtils } from '../../infrastructure/security/token.utils';

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}

@Injectable()
export class LoginUseCase {
  private readonly logger = new Logger(LoginUseCase.name);
  private readonly refreshTtlDays: number;

  constructor(
    @Inject(USER_REPOSITORY_TOKEN)
    private readonly userRepository: IUserRepository,
    @Inject(AUTH_SESSION_REPOSITORY_TOKEN)
    private readonly authSessionRepository: IAuthSessionRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.refreshTtlDays = Number(
      this.configService.get<number>('REFRESH_TOKEN_TTL_DAYS', 30),
    );
  }

  async execute(
    dto: LoginDto,
    trinhDuyet?: string,
    diaChiIP?: string,
  ): Promise<LoginResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.userRepository.findByEmail(normalizedEmail);
    if (!user || !user.matKhauBam) {
      throw new UnauthorizedException({
        message: 'Email hoặc mật khẩu không chính xác.',
        code: AuthErrorCode.INVALID_CREDENTIALS,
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

    const isMatch = await PasswordHasher.verify(user.matKhauBam, dto.password);
    if (!isMatch) {
      throw new UnauthorizedException({
        message: 'Email hoặc mật khẩu không chính xác.',
        code: AuthErrorCode.INVALID_CREDENTIALS,
      });
    }

    // Generate Refresh Token & Session
    const rawRefreshToken = TokenUtils.generateRandomToken(40);
    const maBamToken = TokenUtils.hashToken(rawRefreshToken);
    const nhomToken = uuidv4();
    const thoiDiemHetHan = new Date(
      Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000,
    );

    const session = await this.authSessionRepository.create({
      maTaiKhoan: user.maTaiKhoan,
      phienBanToken: user.phienBanToken,
      maBamToken,
      nhomToken,
      trinhDuyet: trinhDuyet ?? null,
      diaChiIP: diaChiIP ?? null,
      thoiDiemHetHan,
    });

    const accessToken = this.jwtService.sign({
      sub: user.maTaiKhoan,
      email: user.email,
      vaiTro: user.vaiTro,
      sessionId: session.maPhien,
      ...(user.phienBanToken ? { phienBanToken: user.phienBanToken } : {}),
    });

    this.logger.log(`User logged in successfully: ${user.maTaiKhoan} (${user.email})`);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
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
