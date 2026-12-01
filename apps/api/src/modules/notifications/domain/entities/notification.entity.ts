import { NotificationEmailStatus } from '@campusjob/contracts';

export interface NotificationProps {
  maThongBao: string;
  maNguoiNhan: string;
  loaiSuKien: string;
  tieuDe: string;
  noiDung: string;
  duLieu: Record<string, unknown> | null;
  khoaChongTrung: string | null;
  thoiDiemDoc: Date | null;
  trangThaiEmail: NotificationEmailStatus;
  soLanGuiEmail: number;
  loiGuiEmailGanNhat: string | null;
  thoiDiemGuiEmail: Date | null;
  thoiDiemThuLaiEmail: Date | null;
  thoiDiemTao: Date;
}

export class NotificationEntity {
  readonly maThongBao: string;
  readonly maNguoiNhan: string;
  readonly loaiSuKien: string;
  readonly tieuDe: string;
  readonly noiDung: string;
  readonly duLieu: Record<string, unknown> | null;
  readonly khoaChongTrung: string | null;
  readonly thoiDiemDoc: Date | null;
  readonly trangThaiEmail: NotificationEmailStatus;
  readonly soLanGuiEmail: number;
  readonly loiGuiEmailGanNhat: string | null;
  readonly thoiDiemGuiEmail: Date | null;
  readonly thoiDiemThuLaiEmail: Date | null;
  readonly thoiDiemTao: Date;

  constructor(props: NotificationProps) {
    this.maThongBao = props.maThongBao;
    this.maNguoiNhan = props.maNguoiNhan;
    this.loaiSuKien = props.loaiSuKien;
    this.tieuDe = props.tieuDe;
    this.noiDung = props.noiDung;
    this.duLieu = props.duLieu;
    this.khoaChongTrung = props.khoaChongTrung;
    this.thoiDiemDoc = props.thoiDiemDoc;
    this.trangThaiEmail = props.trangThaiEmail;
    this.soLanGuiEmail = props.soLanGuiEmail;
    this.loiGuiEmailGanNhat = props.loiGuiEmailGanNhat;
    this.thoiDiemGuiEmail = props.thoiDiemGuiEmail;
    this.thoiDiemThuLaiEmail = props.thoiDiemThuLaiEmail;
    this.thoiDiemTao = props.thoiDiemTao;
  }

  daDoc(): boolean {
    return this.thoiDiemDoc !== null;
  }

  /** Email còn cần gửi (lần đầu hoặc gửi lại). */
  needsEmailDispatch(): boolean {
    return (
      this.trangThaiEmail === NotificationEmailStatus.PENDING ||
      this.trangThaiEmail === NotificationEmailStatus.FAILED
    );
  }
}
