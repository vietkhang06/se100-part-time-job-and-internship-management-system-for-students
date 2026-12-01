import { EmailVerificationTokenEntity } from '../entities/email-verification-token.entity';

export const EMAIL_VERIFICATION_TOKEN_REPOSITORY_TOKEN = Symbol(
  'EMAIL_VERIFICATION_TOKEN_REPOSITORY_TOKEN',
);

export interface IEmailVerificationTokenRepository {
  create(data: {
    maTaiKhoan: string;
    maBamToken: string;
    thoiDiemHetHan: Date;
  }): Promise<EmailVerificationTokenEntity>;

  findByTokenHash(maBamToken: string): Promise<EmailVerificationTokenEntity | null>;

  findLatestByUserId(maTaiKhoan: string): Promise<EmailVerificationTokenEntity | null>;

  invalidatePendingTokensForUser(maTaiKhoan: string): Promise<void>;

  consumeTokenAndVerifyUser(maBamToken: string, maTaiKhoan: string): Promise<boolean>;
}
