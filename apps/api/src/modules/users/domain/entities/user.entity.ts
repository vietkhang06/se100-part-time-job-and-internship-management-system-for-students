import { UserRole, UserStatus } from '@campusjob/contracts';

export class UserEntity {
  constructor(
    public readonly maTaiKhoan: string,
    public readonly email: string,
    public readonly matKhauBam: string,
    public readonly hoTen: string,
    public readonly vaiTro: UserRole,
    public readonly trangThai: UserStatus,
    public readonly soDienThoai?: string | null,
    public readonly thoiDiemXacMinhEmail?: Date | null,
    public readonly thoiDiemTao?: Date,
    public readonly thoiDiemCapNhat?: Date,
    public readonly phienBanToken = 0,
  ) {}

  isActive(): boolean {
    return this.trangThai === UserStatus.ACTIVE;
  }

  isVerified(): boolean {
    return this.thoiDiemXacMinhEmail !== null && this.thoiDiemXacMinhEmail !== undefined;
  }
}
