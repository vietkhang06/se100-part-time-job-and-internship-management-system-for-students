export class CampusEmailVerificationTokenEntity {
  constructor(
    public readonly maToken: string,
    public readonly maHoSo: string,
    public readonly emailTruong: string,
    public readonly maBamOTP: string,
    public readonly soLanThu: number,
    public readonly soLanThuToiDa: number,
    public readonly thoiDiemHetHan: Date,
    public readonly thoiDiemSuDung: Date | null,
    public readonly thoiDiemTao: Date,
  ) {}

  isUsed(): boolean {
    return this.thoiDiemSuDung !== null;
  }

  isExpired(now: Date = new Date()): boolean {
    return this.thoiDiemHetHan.getTime() <= now.getTime();
  }

  hasReachedMaxAttempts(): boolean {
    return this.soLanThu >= this.soLanThuToiDa;
  }
}

