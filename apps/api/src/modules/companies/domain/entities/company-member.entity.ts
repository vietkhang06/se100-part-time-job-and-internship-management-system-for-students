import {
  CompanyMemberDto,
  CompanyMemberRole,
  CompanyMemberStatus,
} from '@campusjob/contracts';

export interface CompanyMemberProps {
  maThanhVien: string;
  maDoanhNghiep: string;
  maTaiKhoan: string;
  vaiTro: CompanyMemberRole;
  trangThai: CompanyMemberStatus;
  thoiDiemThamGia?: Date;
  thoiDiemTao?: Date;
  thoiDiemCapNhat?: Date;
}

export class CompanyMemberEntity {
  private readonly _maThanhVien: string;
  private readonly _maDoanhNghiep: string;
  private readonly _maTaiKhoan: string;
  private _vaiTro: CompanyMemberRole;
  private _trangThai: CompanyMemberStatus;
  private readonly _thoiDiemThamGia: Date;
  private readonly _thoiDiemTao: Date;
  private _thoiDiemCapNhat: Date;

  constructor(props: CompanyMemberProps) {
    this._maThanhVien = props.maThanhVien;
    this._maDoanhNghiep = props.maDoanhNghiep;
    this._maTaiKhoan = props.maTaiKhoan;
    this._vaiTro = props.vaiTro;
    this._trangThai = props.trangThai;
    this._thoiDiemThamGia = props.thoiDiemThamGia ?? new Date();
    this._thoiDiemTao = props.thoiDiemTao ?? new Date();
    this._thoiDiemCapNhat = props.thoiDiemCapNhat ?? new Date();
  }

  get maThanhVien(): string {
    return this._maThanhVien;
  }

  get maDoanhNghiep(): string {
    return this._maDoanhNghiep;
  }

  get maTaiKhoan(): string {
    return this._maTaiKhoan;
  }

  get vaiTro(): CompanyMemberRole {
    return this._vaiTro;
  }

  get trangThai(): CompanyMemberStatus {
    return this._trangThai;
  }

  get thoiDiemThamGia(): Date {
    return this._thoiDiemThamGia;
  }

  get thoiDiemTao(): Date {
    return this._thoiDiemTao;
  }

  get thoiDiemCapNhat(): Date {
    return this._thoiDiemCapNhat;
  }

  isActive(): boolean {
    return this._trangThai === CompanyMemberStatus.ACTIVE;
  }

  hasManagementPermission(): boolean {
    return (
      this.isActive() &&
      (this._vaiTro === CompanyMemberRole.OWNER ||
        this._vaiTro === CompanyMemberRole.ADMIN ||
        this._vaiTro === CompanyMemberRole.HR_MANAGER)
    );
  }

  toDto(): CompanyMemberDto {
    return {
      maThanhVien: this._maThanhVien,
      maDoanhNghiep: this._maDoanhNghiep,
      maTaiKhoan: this._maTaiKhoan,
      vaiTro: this._vaiTro,
      trangThai: this._trangThai,
      thoiDiemThamGia: this._thoiDiemThamGia.toISOString(),
      thoiDiemTao: this._thoiDiemTao.toISOString(),
      thoiDiemCapNhat: this._thoiDiemCapNhat.toISOString(),
    };
  }
}
