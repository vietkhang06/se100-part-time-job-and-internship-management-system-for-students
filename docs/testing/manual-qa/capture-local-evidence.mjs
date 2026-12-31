import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const origin = process.env.QA_WEB_URL || 'http://localhost:13000';
const output = path.resolve('reports/manual-qa-2026-12-28');
const captures = path.join(output, 'screenshots');
const docs = path.join(output, 'sample-documents');
await mkdir(captures, { recursive: true });
await mkdir(docs, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];

async function snapshot(page, name, route) {
  let outcome = 'loaded';
  let heading = '';
  try {
    await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1200);
    heading = (await page.locator('main h1, main h2, main [role=heading]').first().textContent().catch(() => ''))?.trim() ?? '';
    const body = await page.locator('body').innerText();
    if (/Không thể tải dữ liệu|Không tải được dữ liệu|Đăng nhập thất bại/i.test(body)) outcome = 'loaded-with-error-state';
    await page.screenshot({ path: path.join(captures, `${name}.png`), fullPage: true });
  } catch (error) {
    outcome = `failed: ${error instanceof Error ? error.message : String(error)}`;
  }
  results.push({ name, route, outcome, heading });
}

async function login(role, email, password) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${origin}/login`, { waitUntil: 'domcontentloaded' });
  if (role === 'student') await page.screenshot({ path: path.join(captures, '00-login.png'), fullPage: true });
  await page.getByLabel('Email đăng nhập').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  try {
    await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
    results.push({ name: `${role}-login`, route: page.url(), outcome: 'passed' });
  } catch {
    const message = await page.locator('body').innerText();
    await page.screenshot({ path: path.join(captures, `${role}-login-error.png`), fullPage: true });
    results.push({ name: `${role}-login`, route: '/login', outcome: `failed: ${message.match(/Đăng nhập thất bại[^\n]*/)?.[0] ?? 'no redirect'}` });
    await page.close();
    return null;
  }
  return page;
}

try {
  const student = await login('student', 'student001@campusjob.example.test', 'CampusJob@123');
  if (student) {
    // Use a deterministic UI-only fixture so the screenshot shows the priority
    // ordering even when the local seed has no interviews for student001.
    await student.route('**/api/v1/interviews/me', (route) => {
      const now = Date.now();
      const rows = [
        { id: 'qa-change', title: 'Thực tập sinh Frontend Developer', company: 'NovaPay', scheduledAt: new Date(now + 3 * 86400000).toISOString(), confirmedAt: null, result: null, proposedAt: new Date(now + 2 * 86400000).toISOString(), decision: 'PENDING' },
        { id: 'qa-confirm', title: 'Nhân viên hỗ trợ khách hàng bán thời gian', company: 'Mầm Số Studio', scheduledAt: new Date(now + 86400000).toISOString(), confirmedAt: null, result: null, proposedAt: null, decision: null },
        { id: 'qa-upcoming', title: 'Thực tập sinh Java Backend', company: 'ByteBridge Software', scheduledAt: new Date(now + 5 * 86400000).toISOString(), confirmedAt: new Date(now - 86400000).toISOString(), result: null, proposedAt: null, decision: null },
        { id: 'qa-previous', title: 'Cộng tác viên kiểm thử phần mềm', company: 'CampusJob Demo', scheduledAt: new Date(now - 4 * 86400000).toISOString(), confirmedAt: new Date(now - 6 * 86400000).toISOString(), result: 'ACCEPTED', proposedAt: null, decision: null },
      ].map((row) => ({
        interview: { id: row.id, applicationId: `app-${row.id}`, scheduledAt: row.scheduledAt, mode: row.id === 'qa-confirm' ? 'ONSITE' : 'ONLINE', locationOrLink: row.id === 'qa-confirm' ? 'Văn phòng TP. Hồ Chí Minh' : 'https://meet.example.test/campusjob-demo', message: row.id === 'qa-confirm' ? 'Vui lòng đến trước 10 phút.' : null, confirmedAt: row.confirmedAt, result: row.result },
        application: { id: `app-${row.id}`, studentId: 'qa-student', jobId: `job-${row.id}`, jobTitle: row.title, companyName: row.company, status: row.result || 'INTERVIEW_SCHEDULED', cvSnapshot: { fullName: 'Nguyễn Minh An' } },
        changeRequest: row.proposedAt ? { id: 'qa-reschedule', interviewId: row.id, proposedAt: row.proposedAt, message: 'Em xin đổi lịch vì trùng lịch học.', decision: row.decision } : null,
      }));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
    });
    for (const [name, route] of [
      ['01-candidate-dashboard', '/candidate'],
      ['02-public-job-search', '/jobs'],
      ['03-candidate-profile-cv', '/candidate/profile'],
      ['04-candidate-applications', '/candidate/applications'],
      ['05-candidate-interviews', '/candidate/interviews'],
    ]) await snapshot(student, name, route);
    await student.close();
  }

  const employer = await login('employer', 'hr001@campusjob.example.test', 'CampusJob@123');
  if (employer) {
    for (const [name, route] of [
      ['06-employer-dashboard', '/employer'],
      ['07-employer-company', '/employer/company'],
      ['08-employer-branches', '/employer/branches'],
      ['09-employer-jobs', '/employer/jobs'],
      ['10-employer-applications', '/employer/applications'],
      ['11-employer-interviews', '/employer/interviews'],
      ['12-employer-analytics', '/employer/analytics'],
    ]) await snapshot(employer, name, route);
    await employer.close();
  }

  const admin = await login('admin', 'admin@campusjob.example.test', 'CampusJob@123');
  if (admin) {
    for (const [name, route] of [
      ['13-admin-dashboard', '/admin'],
      ['14-admin-users', '/admin/users'],
      ['15-admin-companies', '/admin/companies'],
      ['16-admin-reports', '/admin/reports'],
      ['17-admin-sanctions', '/admin/sanctions'],
      ['18-admin-analytics', '/admin/analytics'],
    ]) await snapshot(admin, name, route);
    await admin.close();
  }

  const moderator = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await moderator.route('**/api/v1/auth/refresh', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      accessToken: 'manual-qa-moderator-session',
      user: { id: 'manual-qa-moderator', email: 'moderator.demo@example.com', fullName: 'Kiểm duyệt viên Demo', role: 'MODERATOR' },
    }),
  }));
  await moderator.route('**/api/v1/moderation/queue*', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ data: [], meta: { page: 1, limit: 10, totalItems: 0, totalPages: 1, hasNextPage: false, hasPrevPage: false } }),
  }));
  await snapshot(moderator, '19-moderator-queue-empty-state', '/moderator/moderation');
  await moderator.close();

  const pdfPage = await browser.newPage();
  const samples = [
    {
      file: 'cv-sample.pdf', title: 'Hồ sơ ứng viên mẫu', body: '<h2>Nguyễn Minh An</h2><p>Email: student001@campusjob.example.test</p><p>Sinh viên Công nghệ thông tin, năm 3. Mục tiêu: thực tập phát triển phần mềm.</p><h3>Kỹ năng</h3><p>TypeScript · React · Node.js · PostgreSQL · Git</p><h3>Dự án học tập</h3><p>CampusJob Demo: xây dựng giao diện tìm việc, biểu mẫu ứng tuyển và API REST.</p><h3>Kinh nghiệm</h3><p>Thành viên CLB Công nghệ — hỗ trợ kiểm thử, ghi nhận lỗi và viết tài liệu.</p>' },
    {
      file: 'cover-letter-sample.pdf', title: 'Thư ứng tuyển mẫu', body: '<h2>Ứng tuyển: Frontend Developer Intern</h2><p>Kính gửi bộ phận tuyển dụng,</p><p>Tôi mong muốn ứng tuyển vị trí thực tập Frontend. Tôi có kinh nghiệm học tập với React và TypeScript, biết làm việc với REST API, Git và quy trình review mã nguồn.</p><p>Tôi sẵn sàng trao đổi thêm về dự án CampusJob Demo và lịch thực tập phù hợp với chương trình học.</p><p>Trân trọng,<br/>Nguyễn Minh An<br/>student001@campusjob.example.test</p>' },
    {
      file: 'company-verification-sample.pdf', title: 'Tài liệu xác minh doanh nghiệp mẫu', body: '<h2>ByteBridge Software — hồ sơ minh hoạ</h2><p>Mã hồ sơ giả lập: DEMO-COMPANY-001</p><p>Loại hình: Doanh nghiệp nhỏ · Lĩnh vực: Công nghệ thông tin</p><p>Địa chỉ minh hoạ: Tầng 8, Toà nhà Sông Đà, Quận 7, TP. Hồ Chí Minh</p><div class="notice">TÀI LIỆU GIẢ LẬP — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ</div><p>File này chỉ phục vụ kiểm tra giao diện upload, preview và trạng thái xác minh trong môi trường local.</p>' },
    {
      file: 'report-evidence-sample.pdf', title: 'Bằng chứng báo cáo mẫu', body: '<h2>Bằng chứng minh hoạ cho báo cáo vi phạm</h2><p>Đối tượng: Tin tuyển dụng DEMO-JOB-001</p><p>Loại vấn đề: Nội dung không khớp mô tả công việc đã công bố</p><p>Ngày ghi nhận: 28/12/2026 · Người lập: QA Demo</p><div class="notice">DỮ LIỆU GIẢ LẬP — KHÔNG DÙNG ĐỂ KẾT LUẬN VI PHẠM THẬT</div><p>Đính kèm này dùng để kiểm tra tải file, xem bằng chứng và luồng xử lý báo cáo.</p>' },
  ];
  for (const sample of samples) {
    await pdfPage.setContent(`<html lang="vi"><meta charset="utf-8"><style>body{font:16px Arial,sans-serif;color:#172033;margin:52px;line-height:1.6}h1{color:#245bea;font-size:24px}h2{font-size:20px;margin-top:28px}p{margin:12px 0}.notice{margin-top:34px;padding:14px;border:2px solid #d33;color:#a11;font-weight:bold;text-align:center}</style><h1>${sample.title}</h1>${sample.body}<hr><small>CampusJob local QA · Nội dung hư cấu để kiểm thử · Không có giá trị pháp lý</small></html>`);
    await pdfPage.pdf({ path: path.join(docs, sample.file), format: 'A4', printBackground: true });
  }
  await pdfPage.close();
} finally {
  await browser.close();
}

await writeFile(path.join(output, 'results.json'), JSON.stringify({ capturedAt: new Date().toISOString(), origin, results }, null, 2), 'utf8');
console.log(JSON.stringify({ output, screenshots: captures, sampleDocuments: docs, results }, null, 2));
