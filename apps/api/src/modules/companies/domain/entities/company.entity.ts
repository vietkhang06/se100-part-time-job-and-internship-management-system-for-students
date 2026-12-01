import { CompanyDto, CompanyVerificationStatus, PublicCompanyDto } from '@campusjob/contracts';

export interface CompanyProps {
  maDoanhNghiep: string;
  tenDoanhNghiep: string;
  tenPhapLy?: string | null;
  tenNguoiDaiDien?: string | null;
  maSoThue: string;
  trangWeb?: string | null;
  linhVuc?: string | null;
  quyMoNhanSu?: string | null;
  moTa?: string | null;
  duongDanLogo?: string | null;
  emailLienHe?: string | null;
  dienThoaiLienHe?: string | null;
  diaChi?: string | null;
  trangThaiXacThuc: CompanyVerificationStatus;
  thoiDiemTao?: Date;
  thoiDiemCapNhat?: Date;
}

export class CompanyEntity {
  private readonly _maDoanhNghiep: string;
  private _tenDoanhNghiep: string;
  private _tenPhapLy: string | null;
  private _tenNguoiDaiDien: string | null;
  private readonly _maSoThue: string;
  private _trangWeb: string | null;
  private _linhVuc: string | null;
  private _quyMoNhanSu: string | null;
  private _moTa: string | null;
  private _duongDanLogo: string | null;
  private _emailLienHe: string | null;
  private _dienThoaiLienHe: string | null;
  private _diaChi: string | null;
  private _trangThaiXacThuc: CompanyVerificationStatus;
  private readonly _thoiDiemTao: Date;
  private _thoiDiemCapNhat: Date;

  constructor(props: CompanyProps) {
    this._maDoanhNghiep = props.maDoanhNghiep;
    this._tenDoanhNghiep = props.tenDoanhNghiep;
    this._tenPhapLy = props.tenPhapLy ?? null;
    this._tenNguoiDaiDien = props.tenNguoiDaiDien ?? null;
    this._maSoThue = props.maSoThue;
    this._trangWeb = props.trangWeb ?? null;
    this._linhVuc = props.linhVuc ?? null;
    this._quyMoNhanSu = props.quyMoNhanSu ?? null;
    this._moTa = props.moTa ?? null;
    this._duongDanLogo = props.duongDanLogo ?? null;
    this._emailLienHe = props.emailLienHe ?? null;
    this._dienThoaiLienHe = props.dienThoaiLienHe ?? null;
    this._diaChi = props.diaChi ?? null;
    this._trangThaiXacThuc = props.trangThaiXacThuc;
    this._thoiDiemTao = props.thoiDiemTao ?? new Date();
    this._thoiDiemCapNhat = props.thoiDiemCapNhat ?? new Date();
  }

  get maDoanhNghiep(): string {
    return this._maDoanhNghiep;
  }

  get tenDoanhNghiep(): string {
    return this._tenDoanhNghiep;
  }

  get tenPhapLy(): string | null {
    return this._tenPhapLy;
  }

  get tenNguoiDaiDien(): string | null {
    return this._tenNguoiDaiDien;
  }

  get maSoThue(): string {
    return this._maSoThue;
  }

  get trangWeb(): string | null {
    return this._trangWeb;
  }

  get linhVuc(): string | null {
    return this._linhVuc;
  }

  get quyMoNhanSu(): string | null {
    return this._quyMoNhanSu;
  }

  get moTa(): string | null {
    return this._moTa;
  }

  get duongDanLogo(): string | null {
    return this._duongDanLogo;
  }

  get emailLienHe(): string | null {
    return this._emailLienHe;
  }

  get dienThoaiLienHe(): string | null {
    return this._dienThoaiLienHe;
  }

  get diaChi(): string | null {
    return this._diaChi;
  }

  get trangThaiXacThuc(): CompanyVerificationStatus {
    return this._trangThaiXacThuc;
  }

  get thoiDiemTao(): Date {
    return this._thoiDiemTao;
  }

  get thoiDiemCapNhat(): Date {
    return this._thoiDiemCapNhat;
  }

  /**
   * Acceptance Criterion: "hồ sơ chưa duyệt không được đăng tin công khai"
   */
  canPublishJob(): boolean {
    return this._trangThaiXacThuc === CompanyVerificationStatus.VERIFIED;
  }

  updateProfile(data: {
    tenDoanhNghiep?: string;
    tenPhapLy?: string | null;
    tenNguoiDaiDien?: string | null;
    trangWeb?: string | null;
    linhVuc?: string | null;
    quyMoNhanSu?: string | null;
    moTa?: string | null;
    duongDanLogo?: string | null;
    emailLienHe?: string | null;
    dienThoaiLienHe?: string | null;
    diaChi?: string | null;
  }): void {
    if (data.tenDoanhNghiep !== undefined) this._tenDoanhNghiep = data.tenDoanhNghiep;
    if (data.tenPhapLy !== undefined) this._tenPhapLy = data.tenPhapLy;
    if (data.tenNguoiDaiDien !== undefined) this._tenNguoiDaiDien = data.tenNguoiDaiDien;
    if (data.trangWeb !== undefined) this._trangWeb = data.trangWeb;
    if (data.linhVuc !== undefined) this._linhVuc = data.linhVuc;
    if (data.quyMoNhanSu !== undefined) this._quyMoNhanSu = data.quyMoNhanSu;
    if (data.moTa !== undefined) this._moTa = data.moTa;
    if (data.duongDanLogo !== undefined) this._duongDanLogo = data.duongDanLogo;
    if (data.emailLienHe !== undefined) this._emailLienHe = data.emailLienHe;
    if (data.dienThoaiLienHe !== undefined) this._dienThoaiLienHe = data.dienThoaiLienHe;
    if (data.diaChi !== undefined) this._diaChi = data.diaChi;

    this._thoiDiemCapNhat = new Date();
  }

  canTransitionTo(trangThaiMoi: CompanyVerificationStatus): boolean {
    if (this._trangThaiXacThuc === trangThaiMoi) {
      return false;
    }

    switch (this._trangThaiXacThuc) {
      case CompanyVerificationStatus.UNVERIFIED:
        return (
          trangThaiMoi === CompanyVerificationStatus.PENDING_REVIEW ||
          trangThaiMoi === CompanyVerificationStatus.VERIFIED ||
          trangThaiMoi === CompanyVerificationStatus.REJECTED
        );
      case CompanyVerificationStatus.PENDING_REVIEW:
        return (
          trangThaiMoi === CompanyVerificationStatus.VERIFIED ||
          trangThaiMoi === CompanyVerificationStatus.REJECTED
        );
      case CompanyVerificationStatus.REJECTED:
        return (
          trangThaiMoi === CompanyVerificationStatus.PENDING_REVIEW ||
          trangThaiMoi === CompanyVerificationStatus.VERIFIED
        );
      case CompanyVerificationStatus.VERIFIED:
        return trangThaiMoi === CompanyVerificationStatus.REJECTED;
      default:
        return false;
    }
  }

  setVerificationStatus(trangThaiMoi: CompanyVerificationStatus): void {
    this._trangThaiXacThuc = trangThaiMoi;
    this._thoiDiemCapNhat = new Date();
  }

  toDto(): CompanyDto {
    return {
      maDoanhNghiep: this._maDoanhNghiep,
      tenDoanhNghiep: this._tenDoanhNghiep,
      tenPhapLy: this._tenPhapLy,
      tenNguoiDaiDien: this._tenNguoiDaiDien,
      maSoThue: this._maSoThue,
      trangWeb: this._trangWeb,
      linhVuc: this._linhVuc,
      quyMoNhanSu: this._quyMoNhanSu,
      moTa: this._moTa,
      duongDanLogo: this._duongDanLogo,
      emailLienHe: this._emailLienHe,
      dienThoaiLienHe: this._dienThoaiLienHe,
      diaChi: this._diaChi,
      trangThaiXacThuc: this._trangThaiXacThuc,
      thoiDiemTao: this._thoiDiemTao.toISOString(),
      thoiDiemCapNhat: this._thoiDiemCapNhat.toISOString(),
    };
  }
  toPublicDto(): PublicCompanyDto {
    return {
      maDoanhNghiep: this._maDoanhNghiep,
      tenDoanhNghiep: this._tenDoanhNghiep,
      tenPhapLy: this._tenPhapLy,
      tenNguoiDaiDien: this._tenNguoiDaiDien,
      trangWeb: this._trangWeb,
      linhVuc: this._linhVuc,
      quyMoNhanSu: this._quyMoNhanSu,
      moTa: this._moTa,
      duongDanLogo: this._duongDanLogo,
      diaChi: this._diaChi,
      thoiDiemTao: this._thoiDiemTao.toISOString(),
      thoiDiemCapNhat: this._thoiDiemCapNhat.toISOString(),
    };
  }
}
