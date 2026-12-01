export class EmailVerificationTokenEntity {
  constructor(
    public readonly maToken: string,
    public readonly maTaiKhoan: string,
    public readonly maBamToken: string,
    public readonly thoiDiemHetHan: Date,
    public readonly thoiDiemSuDung?: Date | null,
    public readonly thoiDiemTao?: Date,
  ) {}

  isExpired(): boolean {
    return new Date() > this.thoiDiemHetHan;
  }

  isUsed(): boolean {
    return this.thoiDiemSuDung !== null && this.thoiDiemSuDung !== undefined;
  }

  isValid(): boolean {
    return !this.isExpired() && !this.isUsed();
  }
}
