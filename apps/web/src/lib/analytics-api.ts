import { AnalyticsFilters, AnalyticsReport, AnalyticsReportId } from '@campusjob/contracts';
import { apiClient, getAccessToken, refreshSession } from './api-client';
import { buildQuery } from './m05-request';

export const getAnalyticsReport = (id: AnalyticsReportId, filters: AnalyticsFilters) =>
  apiClient<AnalyticsReport>(`/admin/analytics/reports/${id}${buildQuery({ ...filters })}`);

export async function exportAnalyticsReport(id: AnalyticsReportId, filters: AnalyticsFilters) {
  const url = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8090/api/v1'}/admin/analytics/reports/${id}/export${buildQuery({ ...filters })}`;
  const fetchCsv = () => fetch(url, { credentials: 'include', headers: { Authorization: `Bearer ${getAccessToken() ?? ''}` } });
  let response = await fetchCsv();
  if (response.status === 401) { await refreshSession(); response = await fetchCsv(); }
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/csv')) {
    throw new Error('Không thể xuất báo cáo. Vui lòng tải lại dữ liệu và thử lại.');
  }
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? `campusjob_${id}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
