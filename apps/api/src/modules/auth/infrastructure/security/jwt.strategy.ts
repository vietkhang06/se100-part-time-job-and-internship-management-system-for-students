import { Injectable, UnauthorizedException, ForbiddenException, Inject } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UserStatus, AuthErrorCode, AuthContext } from '@campusjob/contracts';
import {
  USER_REPOSITORY_TOKEN,
  IUserRepository,
} from '../../../users/domain/repositories/user.repository.interface';

import { getAccessTokenSecret } from '../config/access-token-secret';

export interface JwtPayload {
  sub: string;
  email: string;
  vaiTro: string;
  sessionId?: string;
  phienBanToken?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @Inject(USER_REPOSITORY_TOKEN)
    private readonly userRepository: IUserRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getAccessTokenSecret(configService),
    });
  }

  async validate(duLieu: JwtPayload): Promise<AuthContext> {
    const user = await this.userRepository.findById(duLieu.sub);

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

    if ((duLieu.phienBanToken ?? 0) !== user.phienBanToken) {
      throw new UnauthorizedException({
        message: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.',
        code: AuthErrorCode.UNAUTHORIZED,
      });
    }

    return {
      maTaiKhoan: user.maTaiKhoan,
      email: user.email,
      hoTen: user.hoTen,
      vaiTro: user.vaiTro,
      trangThai: user.trangThai,
      soDienThoai: user.soDienThoai,
      daXacMinhEmail: user.isVerified(),
      sessionId: duLieu.sessionId,
    };
  }
}
