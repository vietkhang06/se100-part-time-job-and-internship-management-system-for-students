export interface NavItem {
  title: string;
  href: string;
  iconName?: string;
  group?: string;
}

export const CANDIDATE_NAV_ITEMS: NavItem[] = [
  { title: 'Tổng quan', href: '/candidate', group: 'Tổng quan' },
  { title: 'Việc làm đã lưu', href: '/candidate/saved-jobs', group: 'Tổng quan' },
  { title: 'Hồ sơ cá nhân', href: '/candidate/profile', group: 'Hồ sơ & CV' },
  { title: 'Quản lý CV', href: '/candidate/cvs', group: 'Hồ sơ & CV' },
  { title: 'Lịch sử ứng tuyển', href: '/candidate/applications', group: 'Ứng tuyển & Phỏng vấn' },
  { title: 'Lịch phỏng vấn', href: '/candidate/interviews', group: 'Ứng tuyển & Phỏng vấn' },
  { title: 'Đánh giá của tôi', href: '/candidate/reviews', group: 'Hỗ trợ & Cài đặt' },
  { title: 'Gửi báo cáo vi phạm', href: '/candidate/reports', group: 'Hỗ trợ & Cài đặt' },
  { title: 'Chế tài tài khoản', href: '/candidate/sanctions', group: 'Hỗ trợ & Cài đặt' },
  { title: 'Cài đặt thông báo', href: '/candidate/settings', group: 'Hỗ trợ & Cài đặt' },
];

export const EMPLOYER_NAV_ITEMS: NavItem[] = [
  { title: 'Bảng điều khiển', href: '/employer', group: 'Tổng quan' },
  { title: 'Hồ sơ công ty', href: '/employer/company', group: 'Doanh nghiệp & Tuyển dụng' },
  { title: 'Chi nhánh', href: '/employer/branches', group: 'Doanh nghiệp & Tuyển dụng' },
  { title: 'Tin tuyển dụng', href: '/employer/jobs', group: 'Doanh nghiệp & Tuyển dụng' },
  { title: 'Hồ sơ ứng tuyển', href: '/employer/applications', group: 'Ứng viên & Phỏng vấn' },
  { title: 'Lịch phỏng vấn', href: '/employer/interviews', group: 'Ứng viên & Phỏng vấn' },
  { title: 'Đánh giá doanh nghiệp', href: '/employer/reviews', group: 'Hỗ trợ & Phản hồi' },
  { title: 'Gửi báo cáo vi phạm', href: '/employer/reports', group: 'Hỗ trợ & Phản hồi' },
];

export const MODERATOR_NAV_ITEMS: NavItem[] = [
  { title: 'Trung tâm kiểm duyệt', href: '/moderator/moderation', group: 'Kiểm duyệt' },
];

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { title: 'Tổng quan hệ thống', href: '/admin', group: 'Tổng quan' },
  { title: 'Quản lý người dùng', href: '/admin/users', group: 'Quản trị tài khoản & Công ty' },
  { title: 'Quản lý doanh nghiệp', href: '/admin/companies', group: 'Quản trị tài khoản & Công ty' },
  { title: 'Báo cáo & Audit', href: '/admin/reports', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Thống kê & Phân tích', href: '/admin/analytics', group: 'Kiểm duyệt & Phân tích' },
  { title: 'Xử lý vi phạm', href: '/admin/sanctions', group: 'Kiểm duyệt & Phân tích' },
];

export const PUBLIC_NAV_ITEMS: NavItem[] = [
  { title: 'Tìm việc làm', href: '/jobs' },
  { title: 'Doanh nghiệp', href: '/companies' },
];
