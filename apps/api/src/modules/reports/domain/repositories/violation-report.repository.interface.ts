import {
  ViolationReason,
  ViolationReportStatus,
  ViolationTargetType,
} from '@campusjob/contracts';
import { ViolationReportEntity } from '../entities/violation-report.entity';

export const VIOLATION_REPORT_REPOSITORY_TOKEN = Symbol('VIOLATION_REPORT_REPOSITORY_TOKEN');

export interface CreateReportData {
  maNguoiBaoCao: string;
  loaiDoiTuong: ViolationTargetType;
  maDoiTuong: string;
  tenDoiTuong: string | null;
  loaiViPham: ViolationReason;
  noiDung: string;
  khoaBaoCaoMo: string;
  minhChung: { duongDanThamChieu: string; ghiChu: string | null }[];
}

export interface IViolationReportRepository {
  /** duplicate=true khi người này đã có báo cáo còn mở về cùng đối tượng. */
  create(data: CreateReportData): Promise<{ report: ViolationReportEntity | null; duplicate: boolean }>;
  findById(id: string): Promise<ViolationReportEntity | null>;
  listByReporter(
    maNguoiBaoCao: string,
    page: number,
    limit: number,
  ): Promise<{ items: ViolationReportEntity[]; total: number }>;
  /** Danh sách theo trạng thái cho Quản trị viên (UC59), cũ nhất trước. */
  listByStatus(
    status: ViolationReportStatus,
    page: number,
    limit: number,
  ): Promise<{ items: ViolationReportEntity[]; total: number }>;
  markUnderReview(id: string): Promise<void>;
  /**
   * Phán quyết cuối (UC59): chỉ chuyển được từ SUBSTANTIATED sang RESOLVED. Trả false nếu báo cáo không
   * còn ở SUBSTANTIATED (đã xử lý rồi hoặc chưa có căn cứ).
   */
  markResolved(id: string, at: Date): Promise<boolean>;
  /** Id báo cáo đã kết luận có căn cứ (SUBSTANTIATED/RESOLVED) về đối tượng, moderatedAt >= since. */
  listViolationReportIds(loaiDoiTuong: ViolationTargetType, maDoiTuong: string, since: Date): Promise<string[]>;
  /** Idempotent: đặt trạng thái kết luận, đóng openKey. */
  applyModerationOutcome(
    id: string,
    status: ViolationReportStatus.SUBSTANTIATED | ViolationReportStatus.DISMISSED,
    at: Date,
  ): Promise<boolean>;
}
