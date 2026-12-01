import {
  ViolationReason,
  ViolationReportStatus,
  ViolationTargetType,
} from '@campusjob/contracts';

export interface ViolationEvidenceProps {
  maMinhChung: string;
  loaiMinhChung: 'URL' | 'FILE';
  duongDanThamChieu: string | null;
  ghiChu: string | null;
}

export interface ViolationReportProps {
  maBaoCao: string;
  maNguoiBaoCao: string;
  loaiDoiTuong: ViolationTargetType;
  maDoiTuong: string;
  tenDoiTuong: string | null;
  loaiViPham: ViolationReason;
  noiDung: string;
  trangThai: ViolationReportStatus;
  minhChung: ViolationEvidenceProps[];
  thoiDiemKiemDuyet: Date | null;
  thoiDiemXuLy: Date | null;
  thoiDiemGui: Date;
}

export class ViolationReportEntity {
  readonly maBaoCao: string;
  readonly maNguoiBaoCao: string;
  readonly loaiDoiTuong: ViolationTargetType;
  readonly maDoiTuong: string;
  readonly tenDoiTuong: string | null;
  readonly loaiViPham: ViolationReason;
  readonly noiDung: string;
  readonly trangThai: ViolationReportStatus;
  readonly minhChung: ViolationEvidenceProps[];
  readonly thoiDiemKiemDuyet: Date | null;
  readonly thoiDiemXuLy: Date | null;
  readonly thoiDiemGui: Date;

  constructor(props: ViolationReportProps) {
    this.maBaoCao = props.maBaoCao;
    this.maNguoiBaoCao = props.maNguoiBaoCao;
    this.loaiDoiTuong = props.loaiDoiTuong;
    this.maDoiTuong = props.maDoiTuong;
    this.tenDoiTuong = props.tenDoiTuong;
    this.loaiViPham = props.loaiViPham;
    this.noiDung = props.noiDung;
    this.trangThai = props.trangThai;
    this.minhChung = props.minhChung;
    this.thoiDiemKiemDuyet = props.thoiDiemKiemDuyet;
    this.thoiDiemXuLy = props.thoiDiemXuLy;
    this.thoiDiemGui = props.thoiDiemGui;
  }

  /** Báo cáo chưa có bằng chứng đính kèm: vẫn được tiếp nhận nhưng được gắn cờ cho người thẩm tra. */
  hasEvidence(): boolean {
    return this.minhChung.length > 0;
  }
}
