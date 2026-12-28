import { OverviewGroupKey, OverviewGroupStatus, type AdminOverviewDto } from '@campusjob/contracts';
import { getAdminOverview } from './admin-overview-api';
import { request } from './m05-request';

jest.mock('./m05-request', () => ({
  request: jest.fn(),
}));

const mockedRequest = request as jest.MockedFunction<typeof request>;

describe('W-M05-04 — Admin Overview API & Source Isolation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls GET /admin/overview and preserves AVAILABLE and UNAVAILABLE groups independently', async () => {
    const fixture: AdminOverviewDto = {
      generatedAt: '2026-12-05T09:00:00.000Z',
      groups: [
        {
          key: OverviewGroupKey.USERS,
          label: 'Người dùng',
          status: OverviewGroupStatus.AVAILABLE,
          total: 0,
          activeTotal: 0,
          activeDefinition: 'Tài khoản ACTIVE',
          breakdownLabel: 'Theo vai trò',
          breakdown: [{ key: 'STUDENT', label: 'Sinh viên', count: 0 }],
          unavailableReason: null,
        },
        {
          key: OverviewGroupKey.COMPANIES,
          label: 'Doanh nghiệp',
          status: OverviewGroupStatus.UNAVAILABLE,
          total: null,
          activeTotal: null,
          activeDefinition: null,
          breakdownLabel: null,
          breakdown: [],
          unavailableReason: 'Không truy vấn được nguồn dữ liệu lúc này.',
        },
        {
          key: OverviewGroupKey.JOBS,
          label: 'Tin tuyển dụng',
          status: OverviewGroupStatus.AVAILABLE,
          total: 12,
          activeTotal: 8,
          activeDefinition: 'OPEN',
          breakdownLabel: 'Theo trạng thái',
          breakdown: [{ key: 'PUBLISHED', label: 'Đang hiển thị', count: 12 }],
          unavailableReason: null,
        },
        {
          key: OverviewGroupKey.APPLICATIONS,
          label: 'Hồ sơ ứng tuyển',
          status: OverviewGroupStatus.UNAVAILABLE,
          total: null,
          activeTotal: null,
          activeDefinition: null,
          breakdownLabel: null,
          breakdown: [],
          unavailableReason: 'Chưa có nguồn dữ liệu từ M04.',
        },
        {
          key: OverviewGroupKey.REPORTS,
          label: 'Báo cáo vi phạm',
          status: OverviewGroupStatus.AVAILABLE,
          total: 3,
          activeTotal: 2,
          activeDefinition: 'OPEN',
          breakdownLabel: 'Theo trạng thái',
          breakdown: [{ key: 'PENDING', label: 'Chờ xử lý', count: 3 }],
          unavailableReason: null,
        },
      ],
    };

    mockedRequest.mockResolvedValueOnce(fixture);

    const result = await getAdminOverview();

    expect(mockedRequest).toHaveBeenCalledWith('/admin/overview');
    expect(result.groups).toHaveLength(5);
    expect(result.groups[0].status).toBe(OverviewGroupStatus.AVAILABLE);
    expect(result.groups[0].total).toBe(0);
    expect(result.groups[1].status).toBe(OverviewGroupStatus.UNAVAILABLE);
    expect(result.groups[1].total).toBeNull();
    expect(result.groups[2].status).toBe(OverviewGroupStatus.AVAILABLE);
    expect(result.groups[2].total).toBe(12);
  });
});
