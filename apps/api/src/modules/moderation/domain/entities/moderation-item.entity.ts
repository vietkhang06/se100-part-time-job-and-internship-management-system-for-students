import { ModerationDecisionType, ModerationStatus, ModerationTargetType } from '@campusjob/contracts';

export interface ModerationItemProps {
  maMucKiemDuyet: string;
  loaiDoiTuong: ModerationTargetType;
  maDoiTuong: string;
  vongDuyet: number;
  trangThai: ModerationStatus;
  tomTat: string | null;
  maNguoiGui: string | null;
  maNguoiPhuTrach: string | null;
  thoiDiemPhanCong: Date | null;
  thoiDiemXepHang: Date;
  thoiDiemQuyetDinh: Date | null;
}

export class ModerationItemEntity {
  readonly maMucKiemDuyet: string;
  readonly loaiDoiTuong: ModerationTargetType;
  readonly maDoiTuong: string;
  readonly vongDuyet: number;
  readonly trangThai: ModerationStatus;
  readonly tomTat: string | null;
  readonly maNguoiGui: string | null;
  readonly maNguoiPhuTrach: string | null;
  readonly thoiDiemPhanCong: Date | null;
  readonly thoiDiemXepHang: Date;
  readonly thoiDiemQuyetDinh: Date | null;

  constructor(props: ModerationItemProps) {
    this.maMucKiemDuyet = props.maMucKiemDuyet;
    this.loaiDoiTuong = props.loaiDoiTuong;
    this.maDoiTuong = props.maDoiTuong;
    this.vongDuyet = props.vongDuyet;
    this.trangThai = props.trangThai;
    this.tomTat = props.tomTat;
    this.maNguoiGui = props.maNguoiGui;
    this.maNguoiPhuTrach = props.maNguoiPhuTrach;
    this.thoiDiemPhanCong = props.thoiDiemPhanCong;
    this.thoiDiemXepHang = props.thoiDiemXepHang;
    this.thoiDiemQuyetDinh = props.thoiDiemQuyetDinh;
  }

  isPending(): boolean {
    return this.trangThai === ModerationStatus.PENDING;
  }
}

export interface ModerationDecisionProps {
  maLuotDuyet: string;
  maMucKiemDuyet: string;
  ketQua: ModerationDecisionType;
  lyDo: string | null;
  hanhDongDeXuat: string | null;
  maNguoiDuyet: string;
  thoiDiemDongBoDoiTuong: Date | null;
  loiDongBoDoiTuong: string | null;
  thoiDiem: Date;
}

export class ModerationDecisionEntity {
  readonly maLuotDuyet: string;
  readonly maMucKiemDuyet: string;
  readonly ketQua: ModerationDecisionType;
  readonly lyDo: string | null;
  readonly hanhDongDeXuat: string | null;
  readonly maNguoiDuyet: string;
  readonly thoiDiemDongBoDoiTuong: Date | null;
  readonly loiDongBoDoiTuong: string | null;
  readonly thoiDiem: Date;

  constructor(props: ModerationDecisionProps) {
    this.maLuotDuyet = props.maLuotDuyet;
    this.maMucKiemDuyet = props.maMucKiemDuyet;
    this.ketQua = props.ketQua;
    this.lyDo = props.lyDo;
    this.hanhDongDeXuat = props.hanhDongDeXuat;
    this.maNguoiDuyet = props.maNguoiDuyet;
    this.thoiDiemDongBoDoiTuong = props.thoiDiemDongBoDoiTuong;
    this.loiDongBoDoiTuong = props.loiDongBoDoiTuong;
    this.thoiDiem = props.thoiDiem;
  }

  isTargetSynced(): boolean {
    return this.thoiDiemDongBoDoiTuong !== null;
  }
}
