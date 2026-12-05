export const ANALYTICS_REPORTS = {
  'RPT-01': { title: 'Tin tuyển dụng theo tháng, ngành và loại', columns: { month: 'Tháng', industry: 'Ngành', jobType: 'Loại công việc', jobCount: 'Số tin' } },
  'RPT-02': { title: 'Doanh nghiệp và tin đang chờ duyệt', columns: { entityType: 'Đối tượng', entityId: 'Mã', nameOrTitle: 'Tên / tiêu đề', status: 'Trạng thái', submittedAt: 'Thời điểm gửi duyệt' } },
  'RPT-03': { title: 'Chế tài và lịch sử trạng thái tài khoản', columns: { source: 'Nguồn', eventId: 'Mã sự kiện', sanctionId: 'Mã chế tài', targetType: 'Loại đối tượng', targetId: 'Mã đối tượng', userId: 'Mã tài khoản', role: 'Vai trò hiện tại', sanctionType: 'Loại chế tài', status: 'Trạng thái hiện tại', action: 'Hành động', actorId: 'Người thực hiện', fromStatus: 'Trạng thái trước', toStatus: 'Trạng thái sau', reasonStatus: 'Ghi nhận lý do', occurredAt: 'Thời điểm sự kiện', startsAt: 'Bắt đầu', endsAt: 'Kết thúc' } },
  'RPT-04': { title: 'Top 10 doanh nghiệp theo ứng tuyển và lượt xem', columns: { rank: 'Hạng', companyId: 'Mã doanh nghiệp', companyName: 'Doanh nghiệp', industry: 'Lĩnh vực doanh nghiệp', applicationCount: 'Lượt ứng tuyển', viewCount: 'Lượt xem' } },
  'RPT-05': { title: 'Trúng tuyển theo ngành', columns: { industry: 'Ngành', acceptedCount: 'Lượt trúng tuyển' } },
  'RPT-06': { title: 'Funnel tuyển dụng', columns: { viewCount: 'Lượt xem', applicationCount: 'Hồ sơ nộp', interviewedApplicationCount: 'Hồ sơ có lời mời phỏng vấn', hiredCount: 'Hồ sơ trúng tuyển' } },
  'RPT-07': { title: 'Xu hướng đánh giá doanh nghiệp', columns: { month: 'Tháng', companyId: 'Mã doanh nghiệp', companyName: 'Doanh nghiệp', reviewCount: 'Số đánh giá', averageRating: 'Điểm trung bình' } },
  'RPT-08': { title: 'Sinh viên tích cực', columns: {} },
} as const;

export type AnalyticsReportId = keyof typeof ANALYTICS_REPORTS;
export interface AnalyticsFilters {
  fromDate?: string;
  toDate?: string;
  industry?: string;
  jobType?: 'PART_TIME' | 'INTERNSHIP' | 'FULL_TIME';
  companyId?: string;
  page?: number;
  limit?: number;
}
export type AnalyticsRow = Record<string, string | number | null>;
export interface AnalyticsReport {
  reportId: AnalyticsReportId;
  title: string;
  status: 'AVAILABLE' | 'ZERO' | 'UNAVAILABLE' | 'ERROR';
  generatedAt: string;
  filters: AnalyticsFilters & { fromDate: string; toDate: string; timezone: 'Asia/Ho_Chi_Minh' };
  data: { items: AnalyticsRow[]; total: number; summary: Record<string, number | null> } | null;
  unavailableReason: 'METRIC_UNAPPROVED' | null;
  error: { code: string; message: string } | null;
}
