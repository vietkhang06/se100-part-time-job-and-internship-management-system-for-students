import { expect, test } from '@playwright/test';

const STUDENT_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'student.uc15@campusjob.local',
  fullName: 'Sinh viên UC15',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const SAMPLE_JOB = {
  id: '99999999-9999-4999-8999-999999999991',
  companyId: 'comp-1',
  branchId: 'branch-1',
  title: 'Frontend React Intern (UC15)',
  description: 'Xây dựng giao diện React & Next.js',
  industry: 'Công nghệ thông tin',
  type: 'INTERNSHIP',
  skills: ['React', 'TypeScript'],
  preferredSkills: ['Next.js'],
  quantity: 2,
  salary: null,
  salaryMin: 5000000,
  salaryMax: 8000000,
  isSalaryNegotiable: false,
  schedule: null,
  benefits: null,
  deadline: '2027-01-01T00:00:00.000Z',
  status: 'OPEN',
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  companyName: 'TechNova Campus',
  companyLogoUrl: null,
  branchCity: 'TP. Hồ Chí Minh',
  branchName: 'Quận 1',
};

test.describe('FIN-AI-01 / UC15 Job Recommendations (Route-mocked UI states & responsive)', () => {
  test('renders personalized, recent fallback, empty, error/retry, save action, and 360/768/1440px layout', async ({
    page,
  }) => {
    let scenario: 'ERROR' | 'PERSONALIZED' | 'RECENT' | 'EMPTY' = 'ERROR';
    let saved = false;

    await page.route('**/api/v1/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const p = reqUrl.pathname.replace('/api/v1', '');

      if (p === '/auth/refresh') {
        return route.fulfill({ status: 200, json: { accessToken: 'mock-jwt', user: STUDENT_USER } });
      }
      if (p === '/students/profile') {
        return route.fulfill({
          status: 200,
          json: {
            profile: {
              id: 'prof-1',
              userId: STUDENT_USER.id,
              fullName: STUDENT_USER.fullName,
              major: 'Kỹ thuật phần mềm',
              skills: ['React'],
            },
          },
        });
      }
      if (p === '/students/cvs') {
        return route.fulfill({ status: 200, json: { data: [], total: 0 } });
      }
      if (p === '/applications/me') {
        return route.fulfill({ status: 200, json: [] });
      }
      if (p === '/interviews/me') {
        return route.fulfill({ status: 200, json: [] });
      }
      if (p === '/student/saved-jobs') {
        return route.fulfill({ status: 200, json: { jobs: [], total: saved ? 1 : 0 } });
      }
      if (p === '/student/saved-jobs/ids') {
        return route.fulfill({ status: 200, json: { jobIds: saved ? [SAMPLE_JOB.id] : [] } });
      }
      if (p === `/jobs/${SAMPLE_JOB.id}/save`) {
        saved = route.request().method() === 'POST';
        return route.fulfill({ status: 200, json: { saved } });
      }
      if (p === '/students/job-recommendations') {
        if (scenario === 'ERROR') {
          return route.fulfill({ status: 500, json: { statusCode: 500, message: 'Recommendation error' } });
        }
        if (scenario === 'EMPTY') {
          return route.fulfill({
            status: 200,
            json: {
              mode: 'RECENT',
              algorithmVersion: 'uc15-mvp-v1.0',
              candidatePoolSize: 0,
              candidatePoolLimit: 100,
              totalEligibleInPool: 0,
              advisoryNotice: 'Gợi ý chỉ mang tính tham khảo.',
              items: [],
            },
          });
        }
        if (scenario === 'RECENT') {
          return route.fulfill({
            status: 200,
            json: {
              mode: 'RECENT',
              algorithmVersion: 'uc15-mvp-v1.0',
              candidatePoolSize: 1,
              candidatePoolLimit: 100,
              totalEligibleInPool: 1,
              advisoryNotice: 'Gợi ý chỉ mang tính tham khảo.',
              items: [
                {
                  job: SAMPLE_JOB,
                  matchKind: 'RECENT',
                  score: 0,
                  matchedRequiredCount: 0,
                  totalRequiredCount: 2,
                  matchedPreferredCount: 0,
                  reasons: [{ code: 'RECENT_FALLBACK', label: 'Tin tuyển dụng mới nhất đang mở' }],
                },
              ],
            },
          });
        }
        return route.fulfill({
          status: 200,
          json: {
            mode: 'PERSONALIZED',
            algorithmVersion: 'uc15-mvp-v1.0',
            candidatePoolSize: 1,
            candidatePoolLimit: 100,
            totalEligibleInPool: 1,
            advisoryNotice: 'Gợi ý chỉ mang tính tham khảo.',
            items: [
              {
                job: SAMPLE_JOB,
                matchKind: 'PERSONALIZED',
                score: 1,
                matchedRequiredCount: 2,
                totalRequiredCount: 2,
                matchedPreferredCount: 0,
                reasons: [
                  {
                    code: 'REQUIRED_SKILL_MATCH',
                    label: 'Khớp 2/2 kỹ năng bắt buộc: React, TypeScript',
                    matchedSkills: ['React', 'TypeScript'],
                  },
                ],
              },
            ],
          },
        });
      }
      return route.fulfill({ status: 200, json: {} });
    });

    await page.goto('/candidate');
    await expect(page.getByRole('heading', { name: 'Gợi ý việc làm', exact: true })).toBeVisible({ timeout: 15000 });

    // 1) Error -> Retry -> Personalized
    await expect(page.getByRole('heading', { name: 'Không thể tải gợi ý việc làm', exact: true })).toBeVisible();
    scenario = 'PERSONALIZED';
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.getByText('Frontend React Intern (UC15)')).toBeVisible();
    await expect(page.getByText('Khớp 2/2 kỹ năng bắt buộc: React, TypeScript')).toBeVisible();
    await expect(page.getByText('Gợi ý chỉ mang tính tham khảo.')).toBeVisible();

    // Save toggle & link to job detail
    await page.getByRole('button', { name: 'Lưu tin' }).click();
    await expect(page.getByRole('button', { name: 'Đã lưu' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Xem & Ứng tuyển/ })).toHaveAttribute(
      'href',
      `/jobs/${SAMPLE_JOB.id}`,
    );

    // Responsive check 360 / 768 / 1440px
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const dims = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(dims.scrollWidth).toBeLessThanOrEqual(dims.innerWidth + 2);
    }

    // 2) Recent fallback
    scenario = 'RECENT';
    await page.reload();
    await expect(page.getByText('Tin tuyển dụng mới nhất đang mở')).toBeVisible({ timeout: 15000 });

    // 3) Empty state
    scenario = 'EMPTY';
    await page.reload();
    await expect(page.getByText('Hiện chưa có tin tuyển dụng phù hợp')).toBeVisible({ timeout: 15000 });
  });
});
