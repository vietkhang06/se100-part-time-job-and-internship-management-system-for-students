import type {
  ModerationDecisionDto,
  ModerationItemDetailDto,
  ModerationItemDto,
  PaginatedResponse,
} from '@campusjob/contracts';
import { apiClient, ApiClientError, refreshSession } from '@/lib/api-client';
import type { ModerationDecisionValue } from '@/lib/moderation-labels';

export interface ListModerationQueueParams {
  trangThai: string;
  loaiDoiTuong?: string;
  chiPhanCongChoToi?: boolean;
  page: number;
  limit?: number;
}

export interface DecideModerationBody {
  ketQua: ModerationDecisionValue;
  lyDo?: string;
  hanhDongDeXuat?: string;
}

export interface DecideModerationResponse {
  item: ModerationItemDto;
  ketQua: ModerationDecisionDto;
}

/** Gọi API; nếu access token hết hạn (401) thì làm mới phiên một lần rồi gọi lại. */
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  try {
    return await apiClient<T>(endpoint, options);
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 401) {
      await refreshSession();
      return apiClient<T>(endpoint, options);
    }
    throw error;
  }
}

/** UC50 — hàng đợi kiểm duyệt. */
export function listModerationQueue(params: ListModerationQueueParams) {
  const query = new URLSearchParams({
    trangThai: params.trangThai,
    page: String(params.page),
    limit: String(params.limit ?? 10),
  });
  if (params.loaiDoiTuong) query.set('loaiDoiTuong', params.loaiDoiTuong);
  if (params.chiPhanCongChoToi) query.set('chiPhanCongChoToi', 'true');
  return request<PaginatedResponse<ModerationItemDto>>(`/moderation/queue?${query.toString()}`);
}

export function getModerationItem(id: string) {
  return request<ModerationItemDetailDto>(`/moderation/items/${encodeURIComponent(id)}`);
}

export function claimModerationItem(id: string) {
  return request<ModerationItemDto>(`/moderation/items/${encodeURIComponent(id)}/claim`, {
    method: 'POST',
  });
}

/** UC51 / UC52 / UC53 — ra quyết định kiểm duyệt. */
export function decideModerationItem(id: string, noiDung: DecideModerationBody) {
  return request<DecideModerationResponse>(`/moderation/items/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify(noiDung),
  });
}
