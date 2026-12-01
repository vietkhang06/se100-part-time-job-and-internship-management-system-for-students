import { PasswordResetTokenEntity } from '../entities/password-reset-token.entity';

export const PASSWORD_RESET_TOKEN_REPOSITORY_TOKEN = Symbol(
  'PASSWORD_RESET_TOKEN_REPOSITORY_TOKEN',
);

export interface IPasswordResetTokenRepository {
  create(data: {
    maTaiKhoan: string;
    maBamToken: string;
    thoiDiemHetHan: Date;
  }): Promise<PasswordResetTokenEntity>;

  findByTokenHash(maBamToken: string): Promise<PasswordResetTokenEntity | null>;

  findLatestByUserId(maTaiKhoan: string): Promise<PasswordResetTokenEntity | null>;

  invalidatePendingTokensForUser(maTaiKhoan: string): Promise<void>;

  resetPasswordAndRevokeSessions(
    maBamToken: string,
    maTaiKhoan: string,
    newPasswordHash: string,
  ): Promise<boolean>;
}
