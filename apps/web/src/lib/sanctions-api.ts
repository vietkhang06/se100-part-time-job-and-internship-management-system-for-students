import type {
  PaginatedResponse,
  SanctionDetailDto,
  SanctionDto,
  ViolationReportDetailDto,
} from '@campusjob/contracts';
import { buildQuery, request } from '@/lib/m05-request';

export interface ApplySanctionBody {
  maBaoCao: string;
  loaiCheTai: string;
  lyDo: string;
  soNgayApDung?: number;
}

/** UC59 — báo cáo đã có căn cứ, chờ Quản trị viên phán quyết. */
export function listReportsAwaitingVerdict(page: number, limit = 10) {
  return request<PaginatedResponse<ViolationReportDetailDto>>(`/sanctions/reports${buildQuery({ page, limit })}`);
}

/** UC59/UC60/UC56 — áp chế tài. */
export function applySanction(noiDung: ApplySanctionBody) {
  return request<SanctionDetailDto>('/sanctions', { method: 'POST', body: JSON.stringify(noiDung) });
}

/** UC59 — phán quyết không xử phạt, đóng báo cáo. */
export function closeReportWithoutSanction(maBaoCao: string, lyDo: string) {
  return request<{ maBaoCao: string }>(`/sanctions/reports/${encodeURIComponent(maBaoCao)}/close`, {
    method: 'POST',
    body: JSON.stringify({ lyDo: lyDo }),
  });
}

export function listSanctions(params: { trangThai?: string; loaiCheTai?: string; maDoiTuong?: string; page: number; limit?: number }) {
  return request<PaginatedResponse<SanctionDto>>(
    `/sanctions${buildQuery({ trangThai: params.trangThai, loaiCheTai: params.loaiCheTai, maDoiTuong: params.maDoiTuong, page: params.page, limit: params.limit ?? 10 })}`,
  );
}

export function getSanction(id: string) {
  return request<SanctionDetailDto>(`/sanctions/${encodeURIComponent(id)}`);
}

/** UC57 — gỡ chế tài. */
export function liftSanction(id: string, lyDo: string) {
  return request<SanctionDetailDto>(`/sanctions/${encodeURIComponent(id)}/lift`, {
    method: 'POST',
    body: JSON.stringify({ lyDo: lyDo }),
  });
}

/** Sinh viên xem chế tài áp lên tài khoản của mình. */
export function listMySanctions(page: number, limit = 10) {
  return request<PaginatedResponse<SanctionDto>>(`/sanctions/mine${buildQuery({ page, limit })}`);
}
