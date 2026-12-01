import { ReviewVisibility } from '@campusjob/contracts';

export interface ReviewReplyProps {
  maNhaTuyenDung: string;
  noiDung: string;
  thoiDiemTao: Date;
}

export interface ReviewProps {
  maDanhGia: string;
  maPhieu: string;
  maTaiKhoanSinhVien: string;
  maDoanhNghiep: string;
  soSao: number;
  noiDung: string | null;
  cheDoHienThi: ReviewVisibility;
  thoiDiemTao: Date;
  phanHoiDoanhNghiep: ReviewReplyProps | null;
}

export class ReviewEntity {
  readonly maDanhGia: string;
  readonly maPhieu: string;
  readonly maTaiKhoanSinhVien: string;
  readonly maDoanhNghiep: string;
  readonly soSao: number;
  readonly noiDung: string | null;
  readonly cheDoHienThi: ReviewVisibility;
  readonly thoiDiemTao: Date;
  readonly phanHoiDoanhNghiep: ReviewReplyProps | null;

  constructor(props: ReviewProps) {
    this.maDanhGia = props.maDanhGia;
    this.maPhieu = props.maPhieu;
    this.maTaiKhoanSinhVien = props.maTaiKhoanSinhVien;
    this.maDoanhNghiep = props.maDoanhNghiep;
    this.soSao = props.soSao;
    this.noiDung = props.noiDung;
    this.cheDoHienThi = props.cheDoHienThi;
    this.thoiDiemTao = props.thoiDiemTao;
    this.phanHoiDoanhNghiep = props.phanHoiDoanhNghiep;
  }

  isVisible(): boolean {
    return this.cheDoHienThi === ReviewVisibility.VISIBLE;
  }

  hasReply(): boolean {
    return this.phanHoiDoanhNghiep !== null;
  }
}
