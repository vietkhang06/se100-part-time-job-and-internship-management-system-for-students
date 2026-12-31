export type NavIconName =
  | 'LayoutDashboard'
  | 'Bookmark'
  | 'UserRound'
  | 'FileText'
  | 'History'
  | 'CalendarDays'
  | 'Star'
  | 'Flag'
  | 'ShieldAlert'
  | 'Bell'
  | 'Building2'
  | 'MapPin'
  | 'Briefcase'
  | 'Users'
  | 'CalendarClock'
  | 'MessageSquare'
  | 'ShieldCheck'
  | 'ClipboardList'
  | 'ChartNoAxesColumn'
  | 'Gavel';

export interface NavItem {
  title: string;
  href: string;
  icon?: NavIconName;
  group?: string;
}

export const CANDIDATE_NAV_ITEMS: NavItem[] = [
  { title: 'Tổng quan', href: '/candidate', icon: 'LayoutDashboard', group: 'Tổng quan' },
  { title: 'Việc làm đã lưu', href: '/candidate/saved-jobs', icon: 'Bookmark', group: 'Tổng quan' },
  { title: 'Hồ sơ cá nhân', href: '/candidate/profile', icon: 'UserRound', group: 'Hồ sơ & CV' },
  { title: 'Quản lý CV', href: '/candidate/cvs', icon: 'FileText', group: 'Hồ sơ & CV' },
  { title: 'Lịch sử ứng tuyển', href: '/candidate/applications', icon: 'History', group: 'Ứng tuyển & Phỏng vấn' },
  { title: 'Lịch phỏng vấn', href: '/candidate/interviews', icon: 'CalendarDays', group: 'Ứng tuyển & Phỏng vấn' },
  { title: 'Đánh giá của tôi', href: '/candidate/reviews', icon: 'Star', group: 'Hỗ trợ & Cài đặt' },
  { title: 'Gửi báo cáo vi phạm', href: '/candidate/reports', icon: 'Flag', group: 'Hỗ trợ & Cài đặt' },
  { title: 'Chế tài tài khoản', href: '/candidate/sanctions', icon: 'ShieldAlert', group: 'Hỗ trợ & Cài đặt' },
  { title: 'Cài đặt thông báo', href: '/candidate/settings', icon: 'Bell', group: 'Hỗ trợ & Cài đặt' },
];

export const EMPLOYER_NAV_ITEMS: NavItem[] = [
  { title: 'Bảng điều khiển', href: '/employer', icon: 'LayoutDashboard', group: 'Tổng quan' },
  { title: 'Hồ sơ công ty', href: '/employer/company', icon: 'Building2', group: 'Doanh nghiệp & Tuyển dụng' },
  { title: 'Chi nhánh', href: '/employer/branches', icon: 'MapPin', group: 'Doanh nghiệp & Tuyển dụng' },
  { title: 'Tin tuyển dụng', href: '/employer/jobs', icon: 'Briefcase', group: 'Doanh nghiệp & Tuyển dụng' },
  { title: 'Hồ sơ ứng tuyển', href: '/employer/applications', icon: 'Users', group: 'Ứng viên & Phỏng vấn' },
  { title: 'Lịch trình', href: '/employer/interviews', icon: 'CalendarClock', group: 'Ứng viên & Phỏng vấn' },
  { title: 'Trải nghiệm tuyển dụng', href: '/employer/reviews', icon: 'MessageSquare', group: 'Hỗ trợ & Phản hồi' },
  { title: 'Báo cáo vi phạm', href: '/employer/reports', icon: 'Flag', group: 'Hỗ trợ & Phản hồi' },
];

export const MODERATOR_NAV_ITEMS: NavItem[] = [
  { title: 'Tổng quan', href: '/moderator', icon: 'LayoutDashboard', group: 'Không gian kiểm duyệt' },
  { title: 'Hàng chờ chung', href: '/moderator/moderation', icon: 'ShieldCheck', group: 'Hàng chờ' },
  { title: 'Tin tuyển dụng', href: '/moderator/moderation?targetType=JOB', icon: 'Briefcase', group: 'Hàng chờ' },
  { title: 'Báo cáo vi phạm', href: '/moderator/moderation?targetType=REPORT', icon: 'Flag', group: 'Hàng chờ' },
  { title: 'Đánh giá', href: '/moderator/moderation?targetType=REVIEW', icon: 'Star', group: 'Hàng chờ' },
  { title: 'Đã duyệt', href: '/moderator/moderation?status=APPROVED', icon: 'ClipboardList', group: 'Theo dõi' },
];

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { title: 'Tổng quan hệ thống', href: '/admin', icon: 'LayoutDashboard', group: 'Tổng quan' },
  { title: 'Quản lý người dùng', href: '/admin/users', icon: 'Users', group: 'Quản trị tài khoản & Công ty' },
  { title: 'Quản lý doanh nghiệp', href: '/admin/companies', icon: 'Building2', group: 'Quản trị tài khoản & Công ty' },
  { title: 'Báo cáo vi phạm', href: '/admin/reports', icon: 'Flag', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Nhật ký hoạt động', href: '/admin/audit', icon: 'ClipboardList', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Kiểm duyệt tin tuyển dụng', href: '/admin/jobs/moderation', icon: 'Briefcase', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Thống kê & Phân tích', href: '/admin/analytics', icon: 'ChartNoAxesColumn', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Chỉ số tin tuyển dụng', href: '/admin/jobs/metrics', icon: 'Briefcase', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Xử lý vi phạm', href: '/admin/sanctions', icon: 'Gavel', group: 'Kiểm duyệt & Phân tích' },
];

export const PUBLIC_NAV_ITEMS: NavItem[] = [
  { title: 'Tìm việc làm', href: '/jobs' },
  { title: 'Doanh nghiệp', href: '/companies' },
];
