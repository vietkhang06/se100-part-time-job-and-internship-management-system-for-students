import { JobStatus, JobType, JobPostingDto, PublicJobPostingDto } from '@campusjob/contracts';

export interface JobPostingProps {
  maTin: string;
  maDoanhNghiep: string;
  maChiNhanh: string;
  tieuDe: string;
  moTa: string;
  nganhNghe: string;
  loaiCongViec: JobType;
  kyNangYeuCau: string[];
  soLuongTuyen: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan?: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop: Date;
  trangThai?: JobStatus;
  soLuotXem?: number;
  lyDoTuChoi?: string | null;
  thoiDiemTuChoi?: Date | null;
  biAnKiemDuyet?: boolean;
  thoiDiemTao?: Date;
  thoiDiemCapNhat?: Date;
}

export class JobPostingEntity {
  readonly maTin: string;
  readonly maDoanhNghiep: string;
  readonly maChiNhanh: string;
  readonly tieuDe: string;
  readonly moTa: string;
  readonly nganhNghe: string;
  readonly loaiCongViec: JobType;
  readonly kyNangYeuCau: string[];
  readonly soLuongTuyen: number;
  readonly mucLuongHienThi: string | null;
  readonly luongToiThieu: number | null;
  readonly luongToiDa: number | null;
  readonly luongThoaThuan: boolean;
  readonly lichLamViec: string | null;
  readonly quyenLoi: string | null;
  readonly hanNop: Date;
  readonly trangThai: JobStatus;
  readonly soLuotXem: number;
  readonly lyDoTuChoi: string | null;
  readonly thoiDiemTuChoi: Date | null;
  readonly biAnKiemDuyet: boolean;
  readonly thoiDiemTao: Date;
  readonly thoiDiemCapNhat: Date;

  constructor(props: JobPostingProps) {
    this.maTin = props.maTin;
    this.maDoanhNghiep = props.maDoanhNghiep;
    this.maChiNhanh = props.maChiNhanh;
    this.tieuDe = props.tieuDe;
    this.moTa = props.moTa;
    this.nganhNghe = props.nganhNghe;
    this.loaiCongViec = props.loaiCongViec;
    this.kyNangYeuCau = props.kyNangYeuCau ?? [];
    this.soLuongTuyen = props.soLuongTuyen;
    this.mucLuongHienThi = props.mucLuongHienThi ?? null;
    this.luongToiThieu = props.luongToiThieu ?? null;
    this.luongToiDa = props.luongToiDa ?? null;
    this.luongThoaThuan = props.luongThoaThuan ?? false;
    this.lichLamViec = props.lichLamViec ?? null;
    this.quyenLoi = props.quyenLoi ?? null;
    this.hanNop = props.hanNop;
    this.trangThai = props.trangThai ?? JobStatus.PENDING_APPROVAL;
    this.soLuotXem = props.soLuotXem ?? 0;
    this.lyDoTuChoi = props.lyDoTuChoi ?? null;
    this.thoiDiemTuChoi = props.thoiDiemTuChoi ?? null;
    this.biAnKiemDuyet = props.biAnKiemDuyet ?? false;
    this.thoiDiemTao = props.thoiDiemTao ?? new Date();
    this.thoiDiemCapNhat = props.thoiDiemCapNhat ?? new Date();
  }

  isExpired(now: Date = new Date()): boolean {
    return this.hanNop.getTime() < now.getTime();
  }

  canTransitionTo(nextStatus: JobStatus, isCompanyActive: boolean, now: Date = new Date()): { allowed: boolean; lyDo?: string } {
    if (this.trangThai === nextStatus) {
      return { allowed: true }; // Idempotent
    }

    switch (this.trangThai) {
      case JobStatus.PENDING_APPROVAL:
        if (nextStatus === JobStatus.OPEN) {
          if (this.isExpired(now)) {
            return { allowed: false, lyDo: 'Tin tuyển dụng đã hết hạn, không thể duyệt mở.' };
          }
          if (!isCompanyActive) {
            return { allowed: false, lyDo: 'Doanh nghiệp chưa được xác thực hoặc không ở trạng thái hoạt động.' };
          }
          return { allowed: true };
        }
        if (nextStatus === JobStatus.CLOSED) {
          return { allowed: true };
        }
        return { allowed: false, lyDo: `Không thể chuyển trạng thái từ ${this.trangThai} sang ${nextStatus}.` };

      case JobStatus.OPEN:
        if (nextStatus === JobStatus.PAUSED) {
          return { allowed: true };
        }
        if (nextStatus === JobStatus.CLOSED) {
          return { allowed: true };
        }
        return { allowed: false, lyDo: `Không thể chuyển trạng thái từ ${this.trangThai} sang ${nextStatus}.` };

      case JobStatus.PAUSED:
        if (nextStatus === JobStatus.OPEN) {
          if (this.isExpired(now)) {
            return { allowed: false, lyDo: 'Tin tuyển dụng đã hết hạn, không thể mở lại.' };
          }
          if (!isCompanyActive) {
            return { allowed: false, lyDo: 'Doanh nghiệp chưa được xác thực hoặc không ở trạng thái hoạt động.' };
          }
          return { allowed: true };
        }
        if (nextStatus === JobStatus.CLOSED) {
          return { allowed: true };
        }
        return { allowed: false, lyDo: `Không thể chuyển trạng thái từ ${this.trangThai} sang ${nextStatus}.` };

      case JobStatus.CLOSED:
        return { allowed: false, lyDo: 'Tin tuyển dụng đã đóng, không thể chuyển sang trạng thái khác.' };

      default:
        return { allowed: false, lyDo: `Trạng thái hiện tại không hợp lệ: ${this.trangThai}.` };
    }
  }

  toDto(extras?: { soLuotLuu?: number }): JobPostingDto {
    return {
      maTin: this.maTin,
      maDoanhNghiep: this.maDoanhNghiep,
      maChiNhanh: this.maChiNhanh,
      tieuDe: this.tieuDe,
      moTa: this.moTa,
      nganhNghe: this.nganhNghe,
      loaiCongViec: this.loaiCongViec,
      kyNangYeuCau: this.kyNangYeuCau,
      soLuongTuyen: this.soLuongTuyen,
      mucLuongHienThi: this.mucLuongHienThi,
      luongToiThieu: this.luongToiThieu,
      luongToiDa: this.luongToiDa,
      luongThoaThuan: this.luongThoaThuan,
      lichLamViec: this.lichLamViec,
      quyenLoi: this.quyenLoi,
      hanNop: this.hanNop.toISOString(),
      trangThai: this.trangThai,
      soLuotXem: this.soLuotXem,
      soLuotLuu: extras?.soLuotLuu,
      lyDoTuChoi: this.lyDoTuChoi,
      thoiDiemTuChoi: this.thoiDiemTuChoi ? this.thoiDiemTuChoi.toISOString() : null,
      biAnKiemDuyet: this.biAnKiemDuyet,
      thoiDiemTao: this.thoiDiemTao.toISOString(),
      thoiDiemCapNhat: this.thoiDiemCapNhat.toISOString(),
    };
  }
  toPublicDto(extras?: { tenDoanhNghiep?: string; duongDanLogoDoanhNghiep?: string | null; thanhPhoChiNhanh?: string; tenChiNhanh?: string }): PublicJobPostingDto {
    return {
      maTin: this.maTin,
      maDoanhNghiep: this.maDoanhNghiep,
      maChiNhanh: this.maChiNhanh,
      tieuDe: this.tieuDe,
      moTa: this.moTa,
      nganhNghe: this.nganhNghe,
      loaiCongViec: this.loaiCongViec,
      kyNangYeuCau: this.kyNangYeuCau,
      soLuongTuyen: this.soLuongTuyen,
      mucLuongHienThi: this.mucLuongHienThi,
      luongToiThieu: this.luongToiThieu,
      luongToiDa: this.luongToiDa,
      luongThoaThuan: this.luongThoaThuan,
      lichLamViec: this.lichLamViec,
      quyenLoi: this.quyenLoi,
      hanNop: this.hanNop.toISOString(),
      trangThai: this.trangThai,
      thoiDiemTao: this.thoiDiemTao.toISOString(),
      thoiDiemCapNhat: this.thoiDiemCapNhat.toISOString(),
      tenDoanhNghiep: extras?.tenDoanhNghiep,
      duongDanLogoDoanhNghiep: extras?.duongDanLogoDoanhNghiep,
      thanhPhoChiNhanh: extras?.thanhPhoChiNhanh,
      tenChiNhanh: extras?.tenChiNhanh,
    };
  }
}
