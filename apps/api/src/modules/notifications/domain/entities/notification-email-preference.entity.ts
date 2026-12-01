import { NotificationEventType } from '@campusjob/contracts';

export interface NotificationEmailPreferenceProps {
  maTuyChon: string;
  maTaiKhoan: string;
  loaiSuKien: NotificationEventType | string;
  batEmail: boolean;
  thoiDiemTao: Date;
  thoiDiemCapNhat: Date;
}

export class NotificationEmailPreferenceEntity {
  readonly maTuyChon: string;
  readonly maTaiKhoan: string;
  readonly loaiSuKien: string;
  readonly batEmail: boolean;
  readonly thoiDiemTao: Date;
  readonly thoiDiemCapNhat: Date;

  constructor(props: NotificationEmailPreferenceProps) {
    this.maTuyChon = props.maTuyChon;
    this.maTaiKhoan = props.maTaiKhoan;
    this.loaiSuKien = props.loaiSuKien;
    this.batEmail = props.batEmail;
    this.thoiDiemTao = props.thoiDiemTao;
    this.thoiDiemCapNhat = props.thoiDiemCapNhat;
  }
}
