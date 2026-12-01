import {
  SavedJobDto,
  SavedJobItemDto,
} from '@campusjob/contracts';
import { JobPostingEntity } from './job-posting.entity';

export interface SavedJobEntityProps {
  maTinDaLuu: string;
  maTaiKhoanSinhVien: string;
  maTin: string;
  thoiDiemLuu?: Date;
  job?: JobPostingEntity | null;
}

export class SavedJobEntity {
  private readonly _maTinDaLuu: string;
  private readonly _maTaiKhoanSinhVien: string;
  private readonly _maTin: string;
  private readonly _thoiDiemLuu: Date;
  private readonly _job?: JobPostingEntity | null;

  constructor(props: SavedJobEntityProps) {
    this._maTinDaLuu = props.maTinDaLuu;
    this._maTaiKhoanSinhVien = props.maTaiKhoanSinhVien;
    this._maTin = props.maTin;
    this._thoiDiemLuu = props.thoiDiemLuu ?? new Date();
    this._job = props.job;
  }

  get maTinDaLuu(): string {
    return this._maTinDaLuu;
  }

  get maTaiKhoanSinhVien(): string {
    return this._maTaiKhoanSinhVien;
  }

  get maTin(): string {
    return this._maTin;
  }

  get thoiDiemLuu(): Date {
    return this._thoiDiemLuu;
  }

  get job(): JobPostingEntity | null | undefined {
    return this._job;
  }

  toDto(): SavedJobDto {
    return {
      maTinDaLuu: this._maTinDaLuu,
      maTaiKhoanSinhVien: this._maTaiKhoanSinhVien,
      maTin: this._maTin,
      thoiDiemLuu: this._thoiDiemLuu.toISOString(),
      job: this._job ? this._job.toDto() : null,
    };
  }

  toItemDto(options: {
    isAvailable: boolean;
    tenDoanhNghiep: string;
    duongDanLogoDoanhNghiep?: string | null;
    thanhPhoChiNhanh: string;
    tenChiNhanh: string;
  }): SavedJobItemDto {
    return {
      maTinDaLuu: this._maTinDaLuu,
      maTaiKhoanSinhVien: this._maTaiKhoanSinhVien,
      maTin: this._maTin,
      thoiDiemLuu: this._thoiDiemLuu.toISOString(),
      isAvailable: options.isAvailable,
      job: this._job
        ? {
            maTinDaLuu: this._job.maTin,
            title: this._job.tieuDe,
            maDoanhNghiep: this._job.maDoanhNghiep,
            tenDoanhNghiep: options.tenDoanhNghiep,
            duongDanLogoDoanhNghiep: options.duongDanLogoDoanhNghiep,
            maChiNhanh: this._job.maChiNhanh,
            thanhPhoChiNhanh: options.thanhPhoChiNhanh,
            tenChiNhanh: options.tenChiNhanh,
            type: this._job.loaiCongViec,
            industry: this._job.nganhNghe,
            mucLuongHienThi: this._job.mucLuongHienThi,
            luongToiThieu: this._job.luongToiThieu,
            luongToiDa: this._job.luongToiDa,
            luongThoaThuan: this._job.luongThoaThuan,
            lichLamViec: this._job.lichLamViec,
            quyenLoi: this._job.quyenLoi,
            hanNop: this._job.hanNop.toISOString(),
            status: this._job.trangThai,
          }
        : null,
    };
  }
}
