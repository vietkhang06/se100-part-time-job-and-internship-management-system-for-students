import { UserEntity } from '../entities/user.entity';
import { UserRole, UserStatus } from '@campusjob/contracts';

export const USER_REPOSITORY_TOKEN = Symbol('USER_REPOSITORY_TOKEN');

export interface CreateUserData {
  email: string;
  matKhauBam: string;
  hoTen: string;
  soDienThoai?: string | null;
  vaiTro: UserRole;
  trangThai: UserStatus;
  thoiDiemXacMinhEmail?: Date | null;
}

export interface IUserRepository {
  findById(id: string): Promise<UserEntity | null>;
  findByEmail(email: string): Promise<UserEntity | null>;
  create(user: CreateUserData): Promise<UserEntity>;
  createWithVerificationToken(
    user: CreateUserData,
    maBamToken: string,
    thoiDiemHetHan: Date,
  ): Promise<{ user: UserEntity; tokenId: string }>;
  updateStatus(id: string, status: UserEntity['trangThai']): Promise<UserEntity>;
  updatePassword(id: string, matKhauBam: string): Promise<UserEntity>;
  changePasswordAndRevokeSessions(maTaiKhoan: string, newPasswordHash: string): Promise<void>;
}
