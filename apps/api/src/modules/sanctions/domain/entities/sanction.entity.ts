import { SanctionStatus, SanctionTargetType, SanctionType } from '@campusjob/contracts';

export interface SanctionEventProps {
  maSuKien: string;
  hanhDong: 'APPLIED' | 'LIFTED' | 'EXPIRED';
  maNguoiThucHien: string;
  ghiChu: string | null;
  thoiDiemTao: Date;
}

export interface SanctionProps {
  maCheTai: string;
  maBaoCao: string;
  loaiDoiTuong: SanctionTargetType;
  maDoiTuong: string;
  loaiCheTai: SanctionType;
  /** Trạng thái lưu trong DB: chỉ ACTIVE hoặc LIFTED. */
  storedStatus: SanctionStatus.ACTIVE | SanctionStatus.LIFTED;
  lyDo: string;
  thoiGianApDung: Date;
  thoiDiemHetHan: Date | null;
  maNguoiQuyetDinh: string;
  thoiDiemThuHoi: Date | null;
  lyDoThuHoi: string | null;
  thoiDiemTao: Date;
}

export class SanctionEntity {
  readonly maCheTai: string;
  readonly maBaoCao: string;
  readonly loaiDoiTuong: SanctionTargetType;
  readonly maDoiTuong: string;
  readonly loaiCheTai: SanctionType;
  readonly storedStatus: SanctionStatus.ACTIVE | SanctionStatus.LIFTED;
  readonly lyDo: string;
  readonly thoiGianApDung: Date;
  readonly thoiDiemHetHan: Date | null;
  readonly maNguoiQuyetDinh: string;
  readonly thoiDiemThuHoi: Date | null;
  readonly lyDoThuHoi: string | null;
  readonly thoiDiemTao: Date;

  constructor(props: SanctionProps) {
    this.maCheTai = props.maCheTai;
    this.maBaoCao = props.maBaoCao;
    this.loaiDoiTuong = props.loaiDoiTuong;
    this.maDoiTuong = props.maDoiTuong;
    this.loaiCheTai = props.loaiCheTai;
    this.storedStatus = props.storedStatus;
    this.lyDo = props.lyDo;
    this.thoiGianApDung = props.thoiGianApDung;
    this.thoiDiemHetHan = props.thoiDiemHetHan;
    this.maNguoiQuyetDinh = props.maNguoiQuyetDinh;
    this.thoiDiemThuHoi = props.thoiDiemThuHoi;
    this.lyDoThuHoi = props.lyDoThuHoi;
    this.thoiDiemTao = props.thoiDiemTao;
  }

  /** Hết hạn tự động: ACTIVE nhưng đã quá endsAt thì coi là EXPIRED, không cần job chạy nền. */
  effectiveStatus(now: Date): SanctionStatus {
    if (this.storedStatus === SanctionStatus.LIFTED) return SanctionStatus.LIFTED;
    if (this.thoiDiemHetHan && this.thoiDiemHetHan.getTime() <= now.getTime()) return SanctionStatus.EXPIRED;
    return SanctionStatus.ACTIVE;
  }

  isActiveAt(now: Date): boolean {
    return this.effectiveStatus(now) === SanctionStatus.ACTIVE;
  }
}
