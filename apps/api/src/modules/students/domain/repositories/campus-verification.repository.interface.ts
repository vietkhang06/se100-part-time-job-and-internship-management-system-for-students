import { CampusEmailVerificationTokenEntity } from '../entities/campus-email-verification-token.entity';

export const CAMPUS_VERIFICATION_REPOSITORY_TOKEN = Symbol(
  'CAMPUS_VERIFICATION_REPOSITORY_TOKEN',
);

export type ConsumeCampusOtpResult =
  | 'VERIFIED'
  | 'TOKEN_INVALID_OR_CONSUMED'
  | 'EMAIL_ALREADY_IN_USE';

export interface ICampusVerificationRepository {
  findLatestByProfileId(
    maHoSo: string,
  ): Promise<CampusEmailVerificationTokenEntity | null>;

  findLatestByProfileAndEmail(
    maHoSo: string,
    emailTruong: string,
  ): Promise<CampusEmailVerificationTokenEntity | null>;

  countRequestsSince(
    maHoSo: string,
    since: Date,
  ): Promise<number>;

  createOtpAndInvalidatePending(data: {
    maHoSo: string;
    emailTruong: string;
    maBamOTP: string;
    thoiDiemHetHan: Date;
    soLanThuToiDa: number;
  }): Promise<CampusEmailVerificationTokenEntity>;

  deleteTokenById(tokenId: string): Promise<void>;

  incrementFailedAttempts(
    tokenId: string,
  ): Promise<CampusEmailVerificationTokenEntity | null>;

  consumeOtpAndVerifyProfile(params: {
    tokenId: string;
    maHoSo: string;
    maTaiKhoan: string;
    emailTruong: string;
    now: Date;
    soLanThuToiDa: number;
  }): Promise<ConsumeCampusOtpResult>;
}

