export class AuthSessionEntity {
  constructor(
    public readonly maPhien: string,
    public readonly maTaiKhoan: string,
    public readonly maBamToken: string,
    public readonly nhomToken: string,
    public readonly thoiDiemHetHan: Date,
    public readonly thoiDiemThuHoi?: Date | null,
    public readonly trinhDuyet?: string | null,
    public readonly diaChiIP?: string | null,
    public readonly thoiDiemTao?: Date,
  ) {}

  isRevoked(): boolean {
    return this.thoiDiemThuHoi !== null && this.thoiDiemThuHoi !== undefined;
  }

  isExpired(): boolean {
    return this.thoiDiemHetHan <= new Date();
  }

  isValid(): boolean {
    return !this.isRevoked() && !this.isExpired();
  }
}
