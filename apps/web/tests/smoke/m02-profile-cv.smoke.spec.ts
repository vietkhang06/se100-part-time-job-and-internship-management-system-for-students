import { test, expect, Page } from '@playwright/test';
import { join } from 'node:path';

async function captureEvidence(page: Page, name: string, fullPage = true) {
  const folder = process.env.FIN_M02_SCREENSHOTS;
  if (!folder) return;
  await page.screenshot({
    path: join(folder, test.info().project.name, name + '.png'),
    fullPage, animations: 'disabled', scale: 'css',
  });
}

/**
 * R-M02-01 — Student Profile & Multi-CV UI End-to-End Smoke, File Lifecycle,
 * Responsive (360px / 768px / 1440px) & Accessibility Verification.
 */

interface MockCvRecord {
  id: string;
  studentId: string;
  userId: string;
  title: string;
  summary: string | null;
  isDefault: boolean;
  fileUrl: string | null;
  fileAssetId: string | null;
  fileAsset: {
    id: string;
    originalName: string | null;
    mimeType: string;
    sizeBytes: number;
    status: 'PENDING_UPLOAD' | 'PERMANENT' | 'PENDING_DELETION';
  } | null;
  skills: string[];
  educations: Array<Record<string, unknown>>;
  experiences: Array<Record<string, unknown>>;
  projects: Array<Record<string, unknown>>;
  certifications: Array<Record<string, unknown>>;
  createdAt: string;
  updatedAt: string;
  inUse?: boolean;
}

const STUDENT_USER = {
  id: '00000000-0000-0000-0000-000000000101',
  email: 'student.r02@campusjob.local',
  fullName: 'Nguyễn Minh Sinh Viên',
  role: 'STUDENT',
  status: 'ACTIVE',
  emailVerified: true,
};

const EMPLOYER_USER = {
  id: '00000000-0000-0000-0000-000000000202',
  email: 'employer.r02@campusjob.local',
  fullName: 'Nhà Tuyển Dụng Test',
  role: 'EMPLOYER',
  status: 'ACTIVE',
  emailVerified: true,
};

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 2);
}

async function setupStatefulStudentRoutes(page: Page) {
  // WebKit omits file bytes from intercepted multipart requests. Read the
  // submitted File before fetch so the mock checks the same signatures on iPad.
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  let submittedBytes = Buffer.alloc(0);
  if (webkit) {
    await page.exposeFunction('recordUploadPrefix', (bytes: number[]) => {
      submittedBytes = Buffer.from(bytes);
    });
    await page.addInitScript(() => {
      const send = window.fetch;
      window.fetch = async (input, init) => {
        if (init?.body instanceof FormData) {
          const file = init.body.get('file');
          const bytes = file instanceof File ? await file.slice(0, 8).arrayBuffer() : new ArrayBuffer(0);
          const bridge = window as typeof window & { recordUploadPrefix(bytes: number[]): Promise<void> };
          await bridge.recordUploadPrefix(Array.from(new Uint8Array(bytes)));
        }
        return send(input, init);
      };
    });
  }
  const state = {
    profile: {
      id: 'profile-r02-1',
      userId: STUDENT_USER.id,
      fullName: STUDENT_USER.fullName,
      email: STUDENT_USER.email,
      phone: '0909123456',
      studentCode: null as string | null,
      avatarUrl: null as string | null,
      university: 'Đại học Bách Khoa',
      major: 'Khoa học Máy tính',
      graduationYear: 2026 as number | null,
      jobSeekingStatus: 'ACTIVELY_LOOKING',
      bio: 'Sinh viên năm cuối định hướng Backend.',
      skills: ['TypeScript', 'NestJS'],
      isCampusVerified: false,
      campusEmail: null,
      createdAt: new Date('2026-11-01T00:00:00Z').toISOString(),
      updatedAt: new Date('2026-11-01T00:00:00Z').toISOString(),
    },
    assets: new Map<
      string,
      {
        id: string;
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        bytes: Buffer;
        status: 'PENDING_UPLOAD' | 'PERMANENT';
      }
    >(),
    avatarBytes: null as { bytes: Buffer; mimeType: string } | null,
    cvs: [] as MockCvRecord[],
    failProfileLoads: false,
    failNextProfileSave: false,
    failNextAvatarUpload: false,
    failNextAvatarDelete: false,
    failNextCampusRequest: false,
    failNextCampusConfirm: false,
    expireNextCampusOtp: false,
    pendingCampusEmail: null as string | null,
    pendingCampusOtp: '123456',
    failCvListLoad: false,
    failNextUpload: false,
  };

  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accessToken: 'mock-student-jwt',
        user: { ...STUDENT_USER, fullName: state.profile.fullName },
      }),
    });
  });

  await page.route('**/api/v1/students/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const method = route.request().method();

    if (pathname.endsWith('/students/profile/avatar')) {
      if (method === 'GET') {
        if (!state.avatarBytes) {
          await route.fulfill({
            status: 404,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 404,
              message: 'Sinh viên chưa cập nhật ảnh đại diện.',
              error: 'Not Found',
              code: 'AVATAR_NOT_FOUND',
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: state.avatarBytes.mimeType,
          body: state.avatarBytes.bytes,
        });
        return;
      }

      if (method === 'POST') {
        if (state.failNextAvatarUpload) {
          state.failNextAvatarUpload = false;
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 503,
              message: 'Dịch vụ lưu trữ ảnh đang tạm gián đoạn.',
              error: 'Service Unavailable',
            }),
          });
          return;
        }
        const postBuffer = webkit ? submittedBytes : route.request().postDataBuffer() || Buffer.alloc(0);
        const isPng = postBuffer.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        const isJpeg = postBuffer.includes(Buffer.from([0xff, 0xd8, 0xff]));
        if (!isPng && !isJpeg) {
          await route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 400,
              message:
                'Ảnh đại diện không hợp lệ. Chỉ chấp nhận tệp ảnh PNG, JPEG hoặc WEBP đúng định dạng.',
              error: 'Bad Request',
              code: 'AVATAR_INVALID_FILE',
            }),
          });
          return;
        }
        const mimeType = isPng ? 'image/png' : 'image/jpeg';
        // Minimal real 1x1 PNG so <img> decodes in Chromium even with small mock payloads
        const pngFallback = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        );
        state.avatarBytes = { bytes: pngFallback, mimeType };
        const ts = Date.now();
        state.profile = {
          ...state.profile,
          avatarUrl: `/api/v1/students/profile/avatar?v=${ts}`,
          updatedAt: new Date(ts).toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Cập nhật ảnh đại diện thành công.',
            profile: state.profile,
          }),
        });
        return;
      }

      if (method === 'DELETE') {
        if (state.failNextAvatarDelete) {
          state.failNextAvatarDelete = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 500,
              message: 'Không thể xóa ảnh đại diện lúc này.',
              error: 'Internal Server Error',
            }),
          });
          return;
        }
        state.avatarBytes = null;
        state.profile = {
          ...state.profile,
          avatarUrl: null,
          updatedAt: new Date().toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Xóa ảnh đại diện thành công.',
            profile: state.profile,
          }),
        });
        return;
      }
    }

    if (pathname.endsWith('/students/profile')) {
      if (method === 'GET') {
        if (state.failProfileLoads) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 500,
              message: 'Máy chủ tạm thời gián đoạn.',
              error: 'Internal Server Error',
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ profile: state.profile }),
        });
        return;
      }

      if (method === 'PATCH') {
        if (state.failNextProfileSave) {
          state.failNextProfileSave = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 500,
              message: 'Hệ thống đang bận khi lưu hồ sơ.',
              error: 'Internal Server Error',
            }),
          });
          return;
        }
        const body = route.request().postDataJSON() as Record<string, unknown>;
        state.profile = {
          ...state.profile,
          studentCode:
            body.studentCode === null
              ? null
              : typeof body.studentCode === 'string'
                ? body.studentCode.trim().toUpperCase()
                : state.profile.studentCode,
          university:
            body.university === null
              ? null
              : typeof body.university === 'string'
                ? body.university
                : state.profile.university,
          major:
            body.major === null
              ? null
              : typeof body.major === 'string'
                ? body.major
                : state.profile.major,
          graduationYear:
            body.graduationYear === null
              ? null
              : typeof body.graduationYear === 'number'
                ? body.graduationYear
                : state.profile.graduationYear,
          jobSeekingStatus:
            typeof body.jobSeekingStatus === 'string'
              ? body.jobSeekingStatus
              : state.profile.jobSeekingStatus,
          bio:
            body.bio === null
              ? null
              : typeof body.bio === 'string'
                ? body.bio
                : state.profile.bio,
          skills: Array.isArray(body.skills) ? (body.skills as string[]) : state.profile.skills,
          updatedAt: new Date().toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Cập nhật hồ sơ sinh viên thành công.',
            profile: state.profile,
          }),
        });
        return;
      }
    }

    if (pathname.endsWith('/students/campus-verification/request') && method === 'POST') {
      if (state.failNextCampusRequest) {
        state.failNextCampusRequest = false;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 503,
            message: 'Dịch vụ gửi email trường tạm gián đoạn.',
            error: 'Service Unavailable',
          }),
        });
        return;
      }
      const body = route.request().postDataJSON() as { campusEmail?: string };
      const campusEmail = String(body.campusEmail || '').trim().toLowerCase();
      state.pendingCampusEmail = campusEmail;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Đã gửi mã OTP 6 chữ số tới email trường.',
          campusEmail,
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
          resendCooldownSeconds: 60,
        }),
      });
      return;
    }

    if (pathname.endsWith('/students/campus-verification/confirm') && method === 'POST') {
      if (state.expireNextCampusOtp) {
        state.expireNextCampusOtp = false;
        await route.fulfill({ status: 400, json: {
          statusCode: 400, code: 'CAMPUS_OTP_EXPIRED', message: 'Mã OTP đã hết hạn.',
        } });
        return;
      }
      if (state.failNextCampusConfirm) {
        state.failNextCampusConfirm = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            message: 'Máy chủ xác thực OTP tạm gián đoạn.',
            error: 'Internal Server Error',
          }),
        });
        return;
      }
      const body = route.request().postDataJSON() as { campusEmail?: string; otp?: string };
      const campusEmail = String(body.campusEmail || '').trim().toLowerCase();
      if (!state.pendingCampusEmail || campusEmail !== state.pendingCampusEmail || body.otp !== state.pendingCampusOtp) {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 400,
            message: 'Mã OTP không chính xác.',
            error: 'Bad Request',
            code: 'CAMPUS_OTP_INVALID',
          }),
        });
        return;
      }
      state.pendingCampusEmail = null;
      state.profile = {
        ...state.profile,
        isCampusVerified: true,
        campusEmail,
        updatedAt: new Date().toISOString(),
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Xác thực email trường thành công.',
          profile: state.profile,
        }),
      });
      return;
    }

    if (pathname.endsWith('/students/cvs/upload') && method === 'POST') {
      if (state.failNextUpload) {
        state.failNextUpload = false;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 503,
            message: 'Dịch vụ lưu trữ tạm bận, vui lòng thử tải lại.',
            error: 'Service Unavailable',
          }),
        });
        return;
      }

      const postBuffer = webkit ? submittedBytes : route.request().postDataBuffer() || Buffer.alloc(0);
      if (!postBuffer.includes('%PDF-')) {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 400,
            message: 'Nội dung tệp không khớp với định dạng PDF/DOC/DOCX được hỗ trợ.',
            error: 'Bad Request',
            code: 'VALIDATION_ERROR',
          }),
        });
        return;
      }

      const id = `asset-${state.assets.size + 1}`;
      const originalName = 'cv-backend-real.pdf';
      const pdfPayload = Buffer.from('%PDF-1.4\n%Mock real PDF stream\n%%EOF', 'utf8');
      state.assets.set(id, {
        id,
        originalName,
        mimeType: 'application/pdf',
        sizeBytes: pdfPayload.byteLength,
        bytes: pdfPayload,
        status: 'PENDING_UPLOAD',
      });

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id,
          ownerUserId: STUDENT_USER.id,
          originalName,
          mimeType: 'application/pdf',
          sizeBytes: pdfPayload.byteLength,
          checksumSha256: 'deadbeef',
          storageKey: `${id}.pdf`,
          status: 'PENDING_UPLOAD',
          uploadedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      });
      return;
    }

    const downloadMatch = /\/students\/cvs\/([^/]+)\/download$/.exec(pathname);
    if (downloadMatch && method === 'GET') {
      const cvId = downloadMatch[1];
      const cv = state.cvs.find((item) => item.id === cvId);
      const asset = cv?.fileAssetId ? state.assets.get(cv.fileAssetId) : undefined;

      if (!cv || !asset) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 404,
            message: 'Không tìm thấy tệp CV.',
            error: 'Not Found',
            code: 'CV_NOT_FOUND',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': asset.mimeType,
          'Content-Disposition': `attachment; filename="${encodeURIComponent(asset.originalName)}"`,
        },
        body: asset.bytes,
      });
      return;
    }

    const defaultMatch = /\/students\/cvs\/([^/]+)\/default$/.exec(pathname);
    if (defaultMatch && method === 'PATCH') {
      const cvId = defaultMatch[1];
      state.cvs = state.cvs.map((item) => ({
        ...item,
        isDefault: item.id === cvId,
        updatedAt: item.id === cvId ? new Date().toISOString() : item.updatedAt,
      }));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Đã đặt làm CV mặc định thành công.',
          cvId,
          isDefault: true,
        }),
      });
      return;
    }

    const itemMatch = /\/students\/cvs\/([^/]+)$/.exec(pathname);
    if (itemMatch) {
      const cvId = itemMatch[1];
      const idx = state.cvs.findIndex((item) => item.id === cvId);
      if (idx === -1) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 404,
            message: 'Không tìm thấy CV.',
            error: 'Not Found',
            code: 'CV_NOT_FOUND',
          }),
        });
        return;
      }

      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ cv: state.cvs[idx] }),
        });
        return;
      }

      if (method === 'PATCH') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        if (body.isDefault === false && state.cvs[idx].isDefault) {
          await route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 400,
              message:
                'Hệ thống yêu cầu phải luôn có một CV mặc định. Vui lòng chọn một CV khác làm mặc định thay thế.',
              error: 'Bad Request',
              code: 'CANNOT_UNSET_ONLY_DEFAULT_CV',
            }),
          });
          return;
        }
        const nextFileAssetId =
          body.fileAssetId === null
            ? null
            : typeof body.fileAssetId === 'string'
              ? body.fileAssetId
              : state.cvs[idx].fileAssetId;
        const asset = nextFileAssetId ? state.assets.get(nextFileAssetId) : undefined;
        if (asset) asset.status = 'PERMANENT';

        const makeDefault = body.isDefault === true;
        if (makeDefault) {
          state.cvs = state.cvs.map((item) => ({ ...item, isDefault: false }));
        }

        const updated: MockCvRecord = {
          ...state.cvs[idx],
          title: typeof body.title === 'string' ? body.title : state.cvs[idx].title,
          summary:
            body.summary === null
              ? null
              : typeof body.summary === 'string'
                ? body.summary
                : state.cvs[idx].summary,
          isDefault:
            typeof body.isDefault === 'boolean' ? body.isDefault : state.cvs[idx].isDefault,
          fileUrl:
            body.fileUrl === null
              ? null
              : typeof body.fileUrl === 'string'
                ? body.fileUrl
                : state.cvs[idx].fileUrl,
          fileAssetId: nextFileAssetId,
          fileAsset: asset
            ? {
                id: asset.id,
                originalName: asset.originalName,
                mimeType: asset.mimeType,
                sizeBytes: asset.sizeBytes,
                status: 'PERMANENT',
              }
            : null,
          skills: Array.isArray(body.skills) ? (body.skills as string[]) : state.cvs[idx].skills,
          educations: Array.isArray(body.educations)
            ? (body.educations as Array<Record<string, unknown>>)
            : state.cvs[idx].educations,
          experiences: Array.isArray(body.experiences)
            ? (body.experiences as Array<Record<string, unknown>>)
            : state.cvs[idx].experiences,
          projects: Array.isArray(body.projects)
            ? (body.projects as Array<Record<string, unknown>>)
            : state.cvs[idx].projects,
          certifications: Array.isArray(body.certifications)
            ? (body.certifications as Array<Record<string, unknown>>)
            : state.cvs[idx].certifications,
          updatedAt: new Date().toISOString(),
        };
        state.cvs[idx] = updated;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Cập nhật CV thành công.', cv: updated }),
        });
        return;
      }

      if (method === 'DELETE') {
        if (state.cvs[idx].inUse) {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              message: 'Không thể xóa CV đang được sử dụng trong hồ sơ ứng tuyển đang hoạt động.',
              error: 'Conflict',
              code: 'CV_IN_USE_CANNOT_DELETE',
            }),
          });
          return;
        }
        const deleted = state.cvs[idx];
        state.cvs.splice(idx, 1);
        if (deleted.isDefault && state.cvs.length > 0) {
          state.cvs[0].isDefault = true;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Xóa CV thành công.', deletedCvId: deleted.id }),
        });
        return;
      }
    }

    if (pathname.endsWith('/students/cvs')) {
      if (method === 'GET') {
        if (state.failCvListLoad) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 500,
              message: 'Không thể tải danh sách CV.',
              error: 'Internal Server Error',
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: state.cvs.map((cv) => ({
              id: cv.id,
              title: cv.title,
              isDefault: cv.isDefault,
              fileUrl: cv.fileUrl,
              fileAssetId: cv.fileAssetId,
              fileAsset: cv.fileAsset,
              skills: cv.skills,
              createdAt: cv.createdAt,
              updatedAt: cv.updatedAt,
            })),
            total: state.cvs.length,
          }),
        });
        return;
      }

      if (method === 'POST') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        const fileAssetId = typeof body.fileAssetId === 'string' ? body.fileAssetId : null;
        const asset = fileAssetId ? state.assets.get(fileAssetId) : undefined;
        if (asset) asset.status = 'PERMANENT';

        const isFirst = state.cvs.length === 0;
        const isDefault = isFirst ? true : Boolean(body.isDefault);
        if (isDefault) {
          state.cvs = state.cvs.map((item) => ({ ...item, isDefault: false }));
        }

        const now = new Date().toISOString();
        const created: MockCvRecord = {
          id: `cv-${state.cvs.length + 1}`,
          studentId: state.profile.id,
          userId: STUDENT_USER.id,
          title: String(body.title || ''),
          summary: typeof body.summary === 'string' ? body.summary : null,
          isDefault,
          fileUrl: typeof body.fileUrl === 'string' ? body.fileUrl : null,
          fileAssetId,
          fileAsset: asset
            ? {
                id: asset.id,
                originalName: asset.originalName,
                mimeType: asset.mimeType,
                sizeBytes: asset.sizeBytes,
                status: 'PERMANENT',
              }
            : null,
          skills: Array.isArray(body.skills) ? (body.skills as string[]) : [],
          educations: Array.isArray(body.educations)
            ? (body.educations as Array<Record<string, unknown>>)
            : [],
          experiences: Array.isArray(body.experiences)
            ? (body.experiences as Array<Record<string, unknown>>)
            : [],
          projects: Array.isArray(body.projects)
            ? (body.projects as Array<Record<string, unknown>>)
            : [],
          certifications: Array.isArray(body.certifications)
            ? (body.certifications as Array<Record<string, unknown>>)
            : [],
          createdAt: now,
          updatedAt: now,
        };
        state.cvs.unshift(created);

        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Tạo CV mới thành công.', cv: created }),
        });
      }
    }
  });

  return state;
}

test.describe('R-M02-01: Student Profile & Multi-CV UI Smoke, Responsive & A11y', () => {
  test('blocks unauthenticated users and non-STUDENT roles before calling protected APIs', async ({
    page,
  }) => {
    let protectedCalls = 0;
    await page.route('**/api/v1/students/**', async (route) => {
      protectedCalls++;
      await route.abort();
    });
    await page.route('**/api/v1/auth/refresh', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/candidate/profile');
    await expect(page.locator('div[role="alert"]', { hasText: 'Cần đăng nhập' })).toBeVisible();
    await expect(page.locator('a[href="/login"]').first()).toBeVisible();

    await page.goto('/candidate/cvs');
    await expect(page.locator('div[role="alert"]', { hasText: 'Cần đăng nhập' })).toBeVisible();
    expect(protectedCalls).toBe(0);

    await page.unroute('**/api/v1/auth/refresh');
    await page.route('**/api/v1/auth/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: 'mock-employer-jwt',
          user: EMPLOYER_USER,
        }),
      });
    });

    await page.goto('/candidate/profile');
    await expect(page.getByText('Nhà Tuyển Dụng Test')).toBeVisible();
    await expect(
      page.locator('div[role="alert"]', {
        hasText: 'Tài khoản của bạn không có quyền xem trang này.',
      }),
    ).toBeVisible();

    await page.goto('/candidate/cvs');
    await expect(
      page.locator('div[role="alert"]', {
        hasText: 'Tài khoản của bạn không có quyền xem trang này.',
      }),
    ).toBeVisible();
    expect(protectedCalls).toBe(0);
  });

  test('keeps the draft on cancelled navigation and restores saved details on discard', async ({ page }) => {
    const state = await setupStatefulStudentRoutes(page);
    await page.goto('/candidate/profile');
    const edit = page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' });
    await edit.click();
    const bio = page.getByLabel('Giới thiệu bản thân');
    await bio.fill('Bản nháp');
    const cvLink = page.getByRole('main').getByRole('link', { name: 'Quản lý CV' });
    page.once('dialog', dialog => dialog.dismiss());
    await cvLink.click();
    await expect(bio).toHaveValue('Bản nháp');
    const cancel = page.getByRole('button', { name: 'Hủy', exact: true });
    page.once('dialog', dialog => dialog.dismiss());
    await cancel.click();
    await expect(bio).toHaveValue('Bản nháp');
    page.once('dialog', dialog => dialog.accept());
    await cancel.click();
    await expect(edit).toBeFocused();
    await expect(page.getByText(state.profile.bio)).toBeVisible();
    await cvLink.click();
    await expect(page).toHaveURL(/\/candidate\/cvs$/, { timeout: 20000 });
  });

  test('keeps the latest decoded avatar and encodes only once on repeated save', async ({ page }) => {
    await setupStatefulStudentRoutes(page);
    await page.goto('/candidate/profile');
    const input = page.locator('input[name="avatar"]');
    await expect(input).toBeAttached();
    const files = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      const samples = ['red', 'blue'].map(color => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return canvas.toDataURL().split(',')[1];
      });
      const decode = Image.prototype.decode;
      let first = true;
      Image.prototype.decode = async function () {
        if (!first) return decode.call(this);
        first = false;
        document.body.dataset.started = 'true';
        await new Promise<void>(resolve => window.addEventListener('release-decode', () => resolve(), { once: true }));
        await decode.call(this);
        document.body.dataset.finished = 'true';
      };
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type) {
        const data = document.body.dataset;
        data.encodes = String(Number(data.encodes || 0) + 1);
        window.addEventListener('release-encode', () => encode.call(this, callback, type), { once: true });
      };
      return samples;
    });
    const [red, blue] = files.map(data => ({ name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }));
    await input.setInputFiles(red);
    await expect(page.locator('body')).toHaveAttribute('data-started', 'true');
    await input.setInputFiles(blue);
    const canvas = page.getByRole('dialog').locator('canvas');
    const pixel = () => canvas.evaluate(el => (el as HTMLCanvasElement).getContext('2d')!.getImageData(256, 256, 1, 1).data[2]);
    await expect.poll(pixel).toBe(255);
    await page.evaluate(() => window.dispatchEvent(new Event('release-decode')));
    await expect(page.locator('body')).toHaveAttribute('data-finished', 'true');
    await page.getByRole('button', { name: '125%' }).click();
    expect(await pixel()).toBe(255);
    let uploads = 0;
    page.on('request', req => {
      if (req.method() === 'POST' && req.url().endsWith('/students/profile/avatar')) uploads++;
    });
    const save = page.getByRole('button', { name: 'Lưu ảnh' });
    await save.evaluate(el => { el.click(); el.click(); });
    await expect(save).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(canvas).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-encodes', '1');
    await page.evaluate(() => window.dispatchEvent(new Event('release-encode')));
    await expect(page.locator('img[alt*="Ảnh đại diện của"]')).toBeVisible();
    expect(uploads).toBe(1);
  });

  test('keeps save reachable from the bottom of a mobile profile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupStatefulStudentRoutes(page);
    await page.goto('/candidate/profile');
    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
    await page.getByLabel('Giới thiệu bản thân').fill('Kiểm tra lưu trên điện thoại');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const save = page.getByRole('button', { name: 'Lưu thay đổi' });
    await expect(save).toBeInViewport({ ratio: 1 });
    await assertNoHorizontalOverflow(page);
    await captureEvidence(page, 'mobile-save', false);
    await save.click();
    await expect(page.getByText('Kiểm tra lưu trên điện thoại')).toBeVisible();
  });

  test('shows a responsive student identity in light and dark mode', async ({ page }) => {
    const state = await setupStatefulStudentRoutes(page);
    Object.assign(state.profile, {
      fullName: 'Nguyễn Minh An',
      studentCode: '22520134',
      email: 'minh.an@example.test',
      campusEmail: '22520134@gm.uit.edu.vn',
      university: 'Trường Đại học Công nghệ Thông tin',
      major: 'Kỹ thuật phần mềm',
      isCampusVerified: true,
      bio: 'Mình đang tìm cơ hội thực tập phát triển ứng dụng web. Mình thích xây dựng giao diện dễ sử dụng và làm việc cùng đội ngũ thiết kế.',
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Figma'],
    });
    await page.goto('/candidate/profile');
    const edit = page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' });
    await expect(edit).toBeVisible();
    await expect(page.getByLabel('Chuyên ngành đào tạo')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Xóa kỹ năng/ })).toHaveCount(0);
    await expect(page.getByText('Email trường đã xác thực')).toBeVisible();
    const widths = test.info().project.name === 'Desktop Chrome'
      ? [1440, 390, 768, 320, 375, 1024, 1586] : [page.viewportSize()!.width];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const mode of ['light', 'dark']) {
        await assertNoHorizontalOverflow(page);
        const status = page.getByText('Đang tìm việc / thực tập', { exact: true });
        await expect(status).toBeVisible();
        expect(await status.evaluate(el => el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight))).toBe(true);
        await captureEvidence(page, 'identity-' + width + '-' + mode);
        await page.getByRole('button', { name: 'Xem trước hồ sơ' }).click();
        const preview = page.getByRole('dialog', { name: 'Xem trước hồ sơ' });
        await expect(preview).toContainText('Đang hiển thị hồ sơ đã lưu');
        await expect(preview).toContainText('Dự kiến tốt nghiệp 2026');
        await expect(preview.getByRole('button', { name: /Xóa kỹ năng/ })).toHaveCount(0);
        await expect(preview).toBeFocused();
        expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await captureEvidence(page, 'preview-' + width + '-' + mode, false);
        await preview.getByRole('button', { name: 'Đóng', exact: true }).click();
        await page.getByRole('switch', { name: /Chuyển sang giao diện (tối|sáng)/ }).click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', mode === 'light' ? 'dark' : 'light');
      }
    }
    await edit.click();
    await expect(page.locator('#profile-student-code')).toBeFocused();
    await captureEvidence(page, 'profile-edit');
    const skills = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Kỹ năng nổi bật' }) });
    await expect(skills).toContainText('5/20');
    const removeSkill = skills.getByRole('button', { name: 'Xóa kỹ năng React' });
    expect(await removeSkill.evaluate(el => el.clientHeight >= 44 && el.clientWidth >= 44)).toBe(true);
    if (process.env.FIN_M02_SCREENSHOTS) {
      await skills.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await skills.screenshot({
        path: join(process.env.FIN_M02_SCREENSHOTS, test.info().project.name, 'skills.png'),
        animations: 'disabled', scale: 'css',
      });
    }
    const skillInput = skills.getByLabel('Kỹ năng chuyên môn');
    await skillInput.fill('HTML, CSS');
    await skills.getByRole('button', { name: 'Thêm kỹ năng' }).click();
    await expect(skills).toContainText('7/20');
    await skillInput.fill(Array.from({ length: 14 }, (_, i) => 'Skill' + i).join(','));
    await skillInput.press('Enter');
    await expect(skills.getByRole('alert')).toContainText('tối đa 20');
    await skillInput.fill('');
    await assertNoHorizontalOverflow(page);
    await page.getByLabel('Giới thiệu bản thân').fill('x'.repeat(500));
    await page.getByRole('button', { name: 'Xem trước hồ sơ' }).click();
    const preview = page.getByRole('dialog');
    await expect(preview).not.toContainText('22520134');
    await expect(preview).not.toContainText('minh.an@example.test');
    await assertNoHorizontalOverflow(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(edit).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('supports profile load retry, skill editing, optional field clearing, and refresh persistence', async ({
    page,
  }) => {
    const state = await setupStatefulStudentRoutes(page);
    state.failProfileLoads = true;

    await page.goto('/candidate/profile');
    await expect(page.getByRole('button', { name: /Tài khoản Nguyễn Minh Sinh Viên/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
    await captureEvidence(page, 'profile-retry');
    state.failProfileLoads = false;

    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.getByLabel('Trường đại học')).toHaveCount(0);
    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
    await expect(page.getByLabel('Trường đại học')).toHaveValue(
      'Đại học Bách Khoa',
    );

    await assertNoHorizontalOverflow(page);

    // Update profile fields, jobSeekingStatus and skills (triggers unsaved bar & live preview)
    await page.getByRole('button', { name: 'Xem trước hồ sơ' }).click();
    await expect(page.getByRole('dialog', { name: 'Xem trước hồ sơ' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByLabel('Chuyên ngành đào tạo').fill('Kỹ thuật Phần mềm');
    await page.getByLabel('Trạng thái tìm việc').selectOption('OPEN_FOR_OPPORTUNITIES');
    await page.locator('#profile-skill-input').fill('Docker, GraphQL');
    await page.locator('#profile-skill-input').press('Enter');
    await expect(page.getByText('Docker').first()).toBeVisible();
    await page.getByRole('button', { name: 'Xem trước hồ sơ' }).click();
    const preview = page.getByRole('dialog', { name: 'Xem trước hồ sơ' });
    await expect(preview).toContainText('Có thay đổi chưa lưu');
    await expect(preview).toContainText('Sẵn sàng đón nhận cơ hội');
    await expect(preview).toContainText('Kỹ thuật Phần mềm');
    await expect(preview).toContainText('GraphQL');
    await expect(preview).not.toContainText(state.profile.email);
    await expect(preview).not.toContainText(state.profile.phone);
    await captureEvidence(page, 'profile-preview', false);
    await preview.getByRole('button', { name: 'Đóng hộp thoại' }).click();
    await page.getByRole('button', { name: 'Xóa kỹ năng NestJS' }).click();
    await expect(page.getByRole('button', { name: 'Xóa kỹ năng Docker' })).toBeFocused();

    // Clear university, graduationYear and bio to verify null-clearing persists across reload
    await page.getByLabel('Trường đại học').fill('');
    await expect(page.getByLabel('Trường đại học')).toHaveValue('');
    await page.getByLabel('Năm tốt nghiệp dự kiến').fill('');
    await page.getByLabel('Giới thiệu bản thân').fill('');

    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByRole('status').getByText('Đã lưu hồ sơ')).toBeVisible();
    expect(state.profile).toMatchObject({ university: null, graduationYear: null, bio: null });
    await page.getByRole('button', { name: 'Xem trước hồ sơ' }).click();
    await expect(page.getByRole('dialog', { name: 'Xem trước hồ sơ' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.reload();
    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
    await expect(page.getByLabel('Trường đại học')).toHaveValue('');
    await expect(page.getByLabel('Chuyên ngành đào tạo')).toHaveValue(
      'Kỹ thuật Phần mềm',
    );
    await expect(page.getByLabel('Năm tốt nghiệp dự kiến')).toHaveValue('');
    await expect(page.getByLabel('Trạng thái tìm việc')).toHaveValue('OPEN_FOR_OPPORTUNITIES');
    await expect(page.getByLabel('Giới thiệu bản thân')).toHaveValue('');
    await expect(page.getByText('GraphQL').first()).toBeVisible();
    await expect(page.getByText('NestJS')).not.toBeVisible();
  });

  test('supports optional/nullable studentCode and avatar upload, reload persistence, replace & delete (R-M02-02)', async ({
    page,
  }) => {
    await setupStatefulStudentRoutes(page);
    await page.goto('/candidate/profile');
    const edit = page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' });
    await edit.click();
    const studentCodeInput = page.getByLabel('Mã số sinh viên (tùy chọn)');
    await expect(studentCodeInput).toHaveValue('');

    // Validate single invalid field directly on field without duplicating a summary Alert
    await studentCodeInput.fill('12');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText(/Mã số sinh viên cần từ 4 đến 32 ký tự/)).toBeVisible();
    await captureEvidence(page, 'profile-validation');

    // Save normalized MSSV and verify F5 persistence
    await studentCodeInput.fill('  sv-21520099  ');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText('SV-21520099')).toBeVisible();
    await expect(edit).toBeVisible();
    await page.reload();
    await edit.click();
    await expect(studentCodeInput).toHaveValue('SV-21520099');

    // Clear MSSV back to null and confirm reload persistence
    await studentCodeInput.fill('');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(edit).toBeVisible();
    await page.reload();
    await edit.click();
    await expect(studentCodeInput).toHaveValue('');

    // Upload valid PNG avatar
    await page.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(edit).toBeFocused();
    await captureEvidence(page, 'profile');
    const avatarInput = page.locator('input[name="avatar"]');
    await avatarInput.setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await page.getByRole('button', { name: '125%' }).click();
    await expect(page.getByRole('button', { name: '125%' })).toHaveAttribute('aria-pressed', 'true');
    await captureEvidence(page, 'avatar-crop', false);
    await page.getByRole('button', { name: 'Lưu ảnh' }).click();
    const avatarImg = page.locator('img[alt*="Ảnh đại diện của"]');
    await expect(avatarImg).toBeVisible();

    // Verify avatar stays visible after reload
    await page.reload();
    await expect(avatarImg).toBeVisible();
    await expect.poll(() => avatarImg.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await captureEvidence(page, 'avatar');

    await assertNoHorizontalOverflow(page);

    const camera = page.getByRole('button', { name: 'Đổi ảnh đại diện' });
    await camera.click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Chọn ảnh mới' }).click();
    const previousUrl = await avatarImg.getAttribute('src');
    await (await chooser).setFiles({
      name: 'replacement.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
    });
    await page.getByRole('button', { name: 'Lưu ảnh' }).click();
    await expect(avatarImg).not.toHaveAttribute('src', previousUrl!);
    await camera.click();
    await page.getByRole('button', { name: 'Xóa ảnh' }).click();
    await expect(avatarImg).not.toBeVisible();
  });

  test('completes multi-CV CRUD, real PDF upload/retry/download, default invariant, 409 lock, and a11y checks', async ({
    page,
  }) => {
    const state = await setupStatefulStudentRoutes(page);
    state.failCvListLoad = true;

    await page.goto('/candidate/cvs');
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
    await expect(page.getByLabel(/Đã sử dụng .* trên tối đa/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Tạo CV/ })).toHaveCount(0);
    state.failCvListLoad = false;
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.getByText('Chưa có CV nào trong thư viện')).toBeVisible();
    await expect(page.getByLabel('Đã sử dụng 0 trên tối đa 10 CV')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Ensure no internal contract jargon appears on UI
    const pageText = await page.locator('main').innerText();
    expect(pageText).not.toMatch(/C-03|C-04|C-05|FileAsset|magic bytes/i);

    // Create CV #1 (auto-default) using Detailed Builder 3-step flow and verify aria-invalid a11y
    await page.getByRole('button', { name: 'Tạo CV đầu tiên' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await dialog.getByRole('radio', { name: /Soạn CV chi tiết/ }).click();
    await dialog.getByRole('button', { name: /Tiếp tục/ }).click();
    await expect(dialog.getByLabel(/^Tiêu đề CV(?= )/u)).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await dialog.getByLabel(/^Tiêu đề CV(?= )/u).click();
    await dialog.getByLabel(/^Tiêu đề CV(?= )/u).pressSequentially('CV Thực tập Backend #1');
    await expect(dialog.getByLabel(/^Tiêu đề CV(?= )/u)).toHaveValue('CV Thực tập Backend #1');

    // Advance Step 1 -> Step 2 (Skills & Education)
    await dialog.getByRole('button', { name: /Tiếp tục/ }).click();
    await dialog.getByRole('button', { name: '+ Thêm học vấn' }).click();
    await dialog.getByLabel(/^Trường học(?= )/u).fill('ĐH Công nghệ Thông tin');
    await dialog.getByLabel(/^Chuyên ngành(?= )/u).fill('Kỹ thuật Phần mềm');
    await dialog.getByLabel(/^Bắt đầu(?= )/u).fill('2022-09');
    await dialog.getByLabel('Đang theo học tại trường này').check();
    await expect(dialog.getByLabel('Kết thúc (YYYY-MM)')).toBeDisabled();

    // Add second education item and ensure unique <label htmlFor> IDs
    await dialog.getByRole('button', { name: '+ Thêm học vấn' }).click();
    const schoolInputs = dialog.getByLabel(/^Trường học(?= )/u);
    expect(await schoolInputs.count()).toBe(2);
    const id0 = await schoolInputs.nth(0).getAttribute('id');
    const id1 = await schoolInputs.nth(1).getAttribute('id');
    expect(id0).toBeTruthy();
    expect(id1).toBeTruthy();
    expect(id0).not.toEqual(id1);
    await dialog.getByRole('button', { name: 'Xóa mục học vấn #2' }).click();

    // Advance Step 2 -> Step 3 and submit
    await dialog.getByRole('button', { name: /Tiếp tục/ }).click();
    await dialog.getByRole('button', { name: 'Tạo CV' }).click();
    await expect(page.getByRole('heading', { name: 'CV Thực tập Backend #1' })).toBeVisible();
    await expect(page.getByText('CV mặc định', { exact: true })).toBeVisible();

    // Create CV #2 using Quick Upload (default) with upload validation, failed upload retry & download
    await page.getByRole('button', { name: 'Tạo CV mới', exact: true }).click();
    const dialog2 = page.getByRole('dialog');
    await dialog2.getByLabel(/^Tiêu đề CV(?= )/u).fill('CV Fullstack PDF #2');

    // Reject spoofed/unsupported extension client-side
    const fileInput = dialog2.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'not-a-cv.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake image bytes'),
    });
    await expect(dialog2.getByText(/PDF hoặc Word/)).toBeVisible();
    await captureEvidence(page, 'file-validation');
    await fileInput.setInputFiles({
      name: 'large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    });
    await expect(dialog2.getByText(/vượt quá giới hạn 10MB/)).toBeVisible();

    // Trigger 503 server error then retry with valid PDF
    state.failNextUpload = true;
    await fileInput.setInputFiles({
      name: 'cv-backend-real.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%Sample CV\n%%EOF'),
    });
    await expect(dialog2.getByRole('button', { name: 'Thử tải lại' })).toBeVisible();
    await dialog2.getByRole('button', { name: 'Thử tải lại' }).click();
    await expect(dialog2.getByText('cv-backend-real.pdf')).toBeVisible();

    await dialog2.getByRole('button', { name: 'Tạo CV' }).click();
    await expect(page.getByText('CV Fullstack PDF #2', { exact: true }).first()).toBeVisible();

    // Toggle Library List / Gallery views
    await page.getByRole('button', { name: 'Hiển thị dạng danh sách' }).click();
    if ((page.viewportSize()?.width ?? 0) < 640) {
      await expect(
        page.getByRole('region', { name: 'CV khác (1)' }).getByRole('listitem'),
      ).toContainText('CV Fullstack PDF #2');
    } else {
      await expect(page.getByRole('columnheader', { name: 'Tên CV' })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Hiển thị dạng lưới tài liệu' }).click();

    let defaultRequests = 0;
    page.on('request', request => {
      if (request.url().endsWith('/default') && request.method() !== 'OPTIONS') defaultRequests++;
    });
    state.failCvListLoad = true;
    // Set CV #2 as default via overflow menu and verify toast + persistence across reload
    await page.getByRole('button', { name: 'Thao tác cho CV CV Fullstack PDF #2' }).click();
    await page.getByRole('menuitem', { name: 'Đặt làm mặc định' }).click();
    await expect(
      page.getByRole('status').getByText(/Đã đặt ‘CV Fullstack PDF #2’ làm CV mặc định/),
    ).toBeVisible();

    const stale = page.getByText(/Đang hiển thị danh sách đã tải trước đó/);
    await expect(stale).toBeVisible();
    await expect(page.locator('[inert]').filter({ hasText: 'CV Fullstack PDF #2' }).first()).toBeAttached();
    await captureEvidence(page, 'default-stale');
    state.failCvListLoad = false;
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(stale).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xem CV CV Fullstack PDF #2' })).toBeVisible();
    expect(defaultRequests).toBe(1);
    await page.reload();
    await expect(page.getByText('cv-backend-real.pdf')).toBeVisible();
    const defaultBadges = page.getByText('CV mặc định', { exact: true });
    expect(await defaultBadges.count()).toBe(1);
    await captureEvidence(page, 'default-cv');

    // View CV #2 preview & download attachment, verify Escape closes dialog
    await page.getByRole('button', { name: 'Xem CV CV Fullstack PDF #2' }).click();
    const previewDialog = page.getByRole('dialog');
    await expect(previewDialog).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const downloadPromise = page.waitForEvent('download');
    await previewDialog.getByRole('button', { name: /Tải tệp PDF/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('cv-backend-real.pdf');

    await page.keyboard.press('Escape');
    await expect(previewDialog).not.toBeVisible();

    // Mark CV #2 as in-use and verify blocked delete removes HTTP 409/Conflict and Xóa CV button
    state.cvs[0].inUse = true;
    await page.getByRole('button', { name: 'Thao tác cho CV CV Fullstack PDF #2' }).click();
    await page.getByRole('menuitem', { name: 'Xóa CV' }).click();
    const deleteDialog = page.getByRole('dialog');
    await deleteDialog.getByRole('button', { name: 'Xóa CV' }).click();
    await expect(
      deleteDialog.getByText('CV này đang được dùng trong đơn ứng tuyển nên chưa thể xóa.'),
    ).toBeVisible();
    expect(await deleteDialog.innerText()).not.toMatch(/\b409\b|Conflict/i);
    await expect(deleteDialog.getByRole('button', { name: 'Xóa CV' })).toHaveCount(0);
    await deleteDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(page.getByText('CV Fullstack PDF #2', { exact: true }).first()).toBeVisible();
  });

  test('campus verification keeps the pending profile draft and saving keeps verified email', async ({ page }) => {
    await setupStatefulStudentRoutes(page);
    await page.goto('/candidate/profile');
    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
    const university = page.getByLabel('Trường đại học');
    await university.fill('Đại học kiểm thử bản nháp');
    await page.locator('#campus-email-input').fill('21520001@gm.uit.edu.vn');
    await page.getByRole('button', { name: 'Gửi mã OTP', exact: true }).click();
    await page.locator('#campus-otp-input').fill('123456');
    await page.getByRole('button', { name: 'Xác nhận OTP', exact: true }).click();
    await expect(page.getByText('Email trường đã xác thực', { exact: true })).toBeVisible();
    await expect(university).toHaveValue('Đại học kiểm thử bản nháp');
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await expect(page.getByRole('status').getByText('Đã lưu hồ sơ')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
    await expect(university).toHaveValue('Đại học kiểm thử bản nháp');
    await expect(page.getByText('Email trường đã xác thực', { exact: true })).toBeVisible();
  });

  test('W-M02-01: supports 360px keyboard-only flow, transient failure retry, and campus email OTP verification', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const state = await setupStatefulStudentRoutes(page);

    await page.goto('/candidate/profile');
    await expect(page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' })).toBeVisible({ timeout: 15000 });
    await assertNoHorizontalOverflow(page);

    // Mobile drawer keyboard toggle + Escape focus recovery on 360px
    const mobileToggle = page.getByRole('button', { name: /^(Danh mục|Điều hướng sinh viên)$/ });
    await mobileToggle.focus();
    await page.keyboard.press('Enter');
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(mobileToggle).toBeFocused();

    // Avatar 503 upload retry & 500 delete retry + focus restoration
    const avatarInput = page.locator('input[name="avatar"]');
    state.failNextAvatarUpload = true;
    await avatarInput.setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await page.getByRole('button', { name: 'Lưu ảnh' }).click();
    const avatarRetryUploadBtn = page.getByRole('button', { name: 'Thử lại' });
    await expect(avatarRetryUploadBtn).toBeVisible();
    await avatarRetryUploadBtn.focus();
    await page.keyboard.press('Enter');
    const avatarImg = page.locator('img[alt*="Ảnh đại diện của"]');
    await expect(avatarImg).toBeVisible();

    state.failNextAvatarDelete = true;
    await page.getByRole('button', { name: 'Đổi ảnh đại diện' }).press('Enter');
    const deleteAvatarBtn = page.getByRole('button', { name: 'Xóa ảnh' });
    await deleteAvatarBtn.focus();
    await page.keyboard.press('Enter');
    const retryDeleteAvatarBtn = page.getByRole('button', { name: 'Thử lại' });
    await expect(retryDeleteAvatarBtn).toBeVisible();
    await retryDeleteAvatarBtn.focus();
    await page.keyboard.press('Enter');
    await expect(avatarImg).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Đổi ảnh' })).toBeFocused();

    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).press('Enter');
    await expect(page.locator('#profile-student-code')).toBeFocused();

    // Skill keyboard add & delete without focus drop
    const skillInput = page.locator('#profile-skill-input');
    await skillInput.focus();
    await skillInput.fill('React');
    await page.keyboard.press('Enter');
    await expect(page.getByText('React').first()).toBeVisible();
    await expect(skillInput).toBeFocused();
    const removeReactBtn = page.getByRole('button', { name: 'Xóa kỹ năng React' });
    await removeReactBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('React')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Xóa kỹ năng NestJS' })).toBeFocused();

    // Multi-field validation summary + single field error without retry button
    const studentCodeInput = page.getByLabel('Mã số sinh viên (tùy chọn)');
    const gradYearInput = page.getByLabel('Năm tốt nghiệp dự kiến');
    await studentCodeInput.focus();
    await studentCodeInput.fill('12');
    await gradYearInput.fill('1990');
    await gradYearInput.press('Enter');
    await expect(page.getByText(/Cần kiểm tra 2 thông tin trước khi lưu/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sửa Mã số sinh viên' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thử lưu lại' })).not.toBeVisible();

    // Restore valid values and trigger transient 500 profile save -> "Thử lưu lại" -> Toast + reload
    await studentCodeInput.fill('21520001');
    await gradYearInput.fill('2026');
    state.failNextProfileSave = true;
    await gradYearInput.press('Enter');
    const retrySaveBtn = page.getByRole('button', { name: 'Thử lưu lại' });
    await expect(retrySaveBtn).toBeVisible();
    await retrySaveBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').getByText('Đã lưu hồ sơ')).toBeVisible();

    await page.reload();
    await expect(page.getByText('21520001', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ' }).click();
    await page.getByLabel('Giới thiệu bản thân').fill('Nội dung đang sửa');

    // Campus email OTP: inline domain validation vs 503 request retry vs 400 invalid OTP vs 500 confirm retry
    const campusEmailInput = page.locator('#campus-email-input');
    await campusEmailInput.focus();
    await campusEmailInput.fill('student@gmail.com');
    await page.keyboard.press('Enter');
    await expect(page.getByText(/tên miền trường đại học/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thử gửi lại OTP' })).not.toBeVisible();

    state.failNextCampusRequest = true;
    await campusEmailInput.fill('21520001@gm.uit.edu.vn');
    await page.keyboard.press('Enter');
    const retryCampusReqBtn = page.getByRole('button', { name: 'Thử gửi lại OTP' });
    await expect(retryCampusReqBtn).toBeVisible();
    await retryCampusReqBtn.focus();
    await page.keyboard.press('Enter');

    await expect(page.getByText('Chờ nhập OTP', { exact: true })).toBeVisible();
    const campusOtpInput = page.locator('#campus-otp-input');
    await expect(campusOtpInput).toBeFocused();
    await campusOtpInput.fill('999999');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Mã OTP không chính xác.')).toBeVisible();
    await expect(campusOtpInput).toBeFocused();
    await captureEvidence(page, 'otp-invalid');
    await expect(page.getByRole('button', { name: 'Thử xác nhận lại' })).not.toBeVisible();

    state.expireNextCampusOtp = true;
    await campusOtpInput.fill(state.pendingCampusOtp);
    await page.keyboard.press('Enter');
    await expect(page.getByText('Mã OTP đã hết hạn.')).toBeVisible();
    await expect(campusOtpInput).toHaveValue('');
    const resend = page.getByRole('button', { name: 'Gửi lại mã OTP', exact: true });
    await expect(resend).toBeFocused();
    await captureEvidence(page, 'otp-expired');
    state.pendingCampusOtp = '654321';
    await page.keyboard.press('Enter');
    await expect(campusOtpInput).toBeFocused();

    state.failNextCampusConfirm = true;
    await campusOtpInput.fill(state.pendingCampusOtp);
    await page.keyboard.press('Enter');
    const retryCampusConfirmBtn = page.getByRole('button', { name: 'Thử xác nhận lại' });
    await expect(retryCampusConfirmBtn).toBeVisible();
    await retryCampusConfirmBtn.focus();
    await page.keyboard.press('Enter');

    await expect(page.getByText('Email trường đã xác thực', { exact: true })).toHaveCount(1);
    await expect(page.getByText('21520001@gm.uit.edu.vn').first()).toBeVisible();
    await expect(page.getByLabel('Giới thiệu bản thân')).toHaveValue('Nội dung đang sửa');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText('Nội dung đang sửa')).toBeVisible();
    await captureEvidence(page, 'otp-verified');

    await page.reload();
    await expect(page.getByText('Email trường đã xác thực', { exact: true })).toHaveCount(1);
    await assertNoHorizontalOverflow(page);

    // Keyboard focus cycle on Change campus email -> Cancel
    const changeCampusBtn = page.getByRole('button', { name: 'Đổi email trường' });
    await changeCampusBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#campus-email-input')).toBeFocused();
    const cancelChangeBtn = page.getByRole('button', { name: 'Hủy' });
    await cancelChangeBtn.focus();
    await page.keyboard.press('Enter');
    await expect(changeCampusBtn).toBeFocused();
  });

  test('W-M02-02: locks default unset, highlights missing skills on apply/applications, and preserves CV snapshot', async ({
    page,
  }) => {
    const state = await setupStatefulStudentRoutes(page);
    state.cvs = [
      {
        id: 'cv-default-1',
        title: 'CV Backend V1',
        summary: 'Kinh nghiệm TypeScript & NestJS',
        isDefault: true,
        fileUrl: null,
        fileAssetId: null,
        fileAsset: null,
        skills: ['TypeScript'],
        educations: [],
        experiences: [],
        projects: [],
        certifications: [],
        createdAt: '2026-10-12T08:00:00.000Z',
        updatedAt: '2026-10-12T08:00:00.000Z',
      },
      {
        id: 'cv-empty-2',
        title: 'CV Trống Kỹ Năng',
        summary: 'Chưa khai báo kỹ năng',
        isDefault: false,
        fileUrl: null,
        fileAssetId: null,
        fileAsset: null,
        skills: [],
        educations: [],
        experiences: [],
        projects: [],
        certifications: [],
        createdAt: '2026-10-13T08:00:00.000Z',
        updatedAt: '2026-10-13T08:00:00.000Z',
      },
    ];

    const frozenSnapshotV1 = {
      snapshotId: 'snap-v1-uuid',
      originalCvId: 'cv-default-1',
      studentId: STUDENT_USER.id,
      fullName: STUDENT_USER.fullName,
      email: STUDENT_USER.email,
      phone: null,
      title: 'CV Backend V1',
      summary: 'Kinh nghiệm TypeScript & NestJS',
      educations: [],
      experiences: [],
      skills: ['TypeScript'],
      projects: [],
      certifications: [],
      fileUrl: null,
      fileAssetId: null,
      capturedAt: '2026-10-14T08:00:00.000Z',
    };

    await page.route('**/api/v1/jobs?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobs: [
            {
              id: 'job-1',
              title: 'Backend Node.js Intern',
              companyName: 'CampusJob Tech',
              branchCity: 'TP.HCM',
              industry: 'Software',
              skills: ['TypeScript', 'PostgreSQL'],
              deadline: '2035-12-31T00:00:00.000Z',
            },
          ],
        }),
      });
    });

    await page.route('**/api/v1/applications/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'app-1',
            studentId: STUDENT_USER.id,
            jobId: 'job-1',
            cvId: 'cv-default-1',
            cvSnapshot: frozenSnapshotV1,
            coverLetter: null,
            status: 'SUBMITTED',
            rejectionReason: null,
            createdAt: '2026-10-14T08:00:00.000Z',
          },
        ]),
      });
    });

    await page.route('**/api/v1/applications/me/app-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'app-1',
          studentId: STUDENT_USER.id,
          jobId: 'job-1',
          cvId: 'cv-default-1',
          cvSnapshot: frozenSnapshotV1,
          coverLetter: null,
          status: 'SUBMITTED',
          rejectionReason: null,
          createdAt: '2026-10-14T08:00:00.000Z',
          history: [],
        }),
      });
    });

    // 1. Default checkbox locked even when 2 CVs exist
    await page.goto('/candidate/cvs');
    await page.getByRole('button', { name: 'Chỉnh sửa CV CV Backend V1' }).click();
    const defaultCheckbox = page.locator('#cv-is-default-checkbox');
    await expect(defaultCheckbox).toBeChecked();
    await expect(defaultCheckbox).toBeDisabled();
    await page.getByRole('button', { name: 'Hủy' }).click();

    // The job is still open for this student before the first submission.
    await page.route('**/api/v1/applications/me', route => route.fulfill({ json: [] }), { times: 1 });
    // 2. Jobs apply modal clearly highlights missing skills on selected CV
    await page.goto('/jobs');
    await page.getByRole('button', { name: 'Ứng tuyển' }).click();
    await expect(page.getByText('Thiếu: PostgreSQL')).toBeVisible();
    await page.getByRole('button', { name: 'Chọn CV: CV Backend V1' }).click();
    await page.getByRole('button', { name: /CV Trống Kỹ Năng/ }).click();
    await expect(page.getByText('CV chưa có danh sách kỹ năng')).toBeVisible();
    await expect(page.getByText('Thiếu: TypeScript')).toBeVisible();

    // 3. Edit live CV v1 -> candidate/applications still shows frozen v1 snapshot
    state.cvs[0].title = 'CV Đã Đổi Sau Khi Nộp';
    state.cvs[0].skills = ['Go', 'Kubernetes'];
    await page.goto('/candidate/applications');
    if (page.viewportSize()!.width < 768) await page.getByRole('button', { name: /Đã nộp.*2026/ }).click();
    await expect(page.getByText('CV Backend V1')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Thiếu kỹ năng yêu cầu (1): PostgreSQL')).toBeVisible();
    await page.getByRole('button', { name: 'Xem chi tiết' }).click();
    await expect(page.getByText('Thông tin tại thời điểm ứng tuyển')).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Kinh nghiệm TypeScript & NestJS')).toBeVisible();
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await assertNoHorizontalOverflow(page);
    }
  });

  test('W-M02-02: employer sees legacy snapshot without an unverified download', async ({ page }) => {
    const snapshot = {
      snapshotId: 'snap-legacy-1', originalCvId: 'cv-legacy-1', studentId: STUDENT_USER.id,
      fullName: STUDENT_USER.fullName, email: STUDENT_USER.email, phone: null,
      title: 'CV Backend Đã Nộp', summary: 'Snapshot tại thời điểm ứng tuyển',
      educations: [], experiences: [], skills: ['TypeScript'], projects: [], certifications: [],
      fileUrl: null, capturedAt: '2026-10-14T08:00:00.000Z',
    };
    const application = {
      id: 'app-legacy-1', studentId: STUDENT_USER.id, jobId: 'job-1', cvId: 'cv-legacy-1',
      cvSnapshot: snapshot, coverLetter: null, status: 'REVIEWING', rejectionReason: null,
      createdAt: '2026-10-14T08:00:00.000Z',
      matchingScore: { state: 'UNAVAILABLE', reason: 'INPUT_NOT_CAPTURED', factors: [] },
      history: [],
    };
    await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ accessToken: 'mock-employer-jwt', user: EMPLOYER_USER }),
    }));
    await page.route(/\/api\/v1\/employer\/jobs\?/, (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ jobs: [{ id: 'job-1', title: 'Backend Intern', skills: ['TypeScript', 'PostgreSQL'] }] }),
    }));
    await page.route(/\/api\/v1\/employer\/applications\?/, (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ data: [application], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
    }));
    await page.route('**/api/v1/employer/applications/app-legacy-1', (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(application),
    }));

    await page.goto('/employer/applications');
    await page.getByRole('combobox', { name: 'Tin tuyển dụng', exact: true }).selectOption('job-1');
    await expect(page.getByText('Kỹ năng chưa được ghi nhận (1): PostgreSQL')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Điểm phù hợp: Chưa có điểm')).toBeVisible();
    await page.getByRole('button', { name: 'Xem CV' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Hồ sơ này chưa ghi nhận tệp CV đã nộp để tải xuống.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Tải CV' })).toHaveCount(0);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await assertNoHorizontalOverflow(page);
    }
  });
});

test('NH-05: structured CV preview and print preserve every entry', async ({ page }, info) => {
  const state = await setupStatefulStudentRoutes(page);
  Object.assign(state.profile, { fullName: 'Ngọc Huyền', email: 'huyen@example.com', phone: '0901234567' });
  state.profile.university = 'Đại học Công nghệ Thông tin';
  await page.setViewportSize({ width: 1440, height: 1800 });
  const cv = {
    id: 'cv-paper', title: 'Thực tập sinh Backend', isDefault: true,
    summary: 'Tôi muốn phát triển API cho các ứng dụng web và tối ưu truy vấn khi lượng dữ liệu tăng.',
    fileUrl: null, fileAssetId: null, fileAsset: null,
    skills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Git'],
    educations: [{ school: 'Trường Đại học Công nghệ Thông tin – ĐHQG TP.HCM', major: 'Khoa học máy tính', gpa: '3,53/4,00', startDate: '2024-09', isCurrent: true }],
    experiences: [{ position: 'Thực tập sinh Backend', company: 'Công ty phần mềm Minh An', startDate: '2026-07', endDate: '2026-08', description: 'Xây dựng API quản lý công việc bằng Node.js và PostgreSQL.' }],
    projects: [{ name: 'Cổng việc làm sinh viên', role: 'Lập trình viên', description: 'Thiết kế dữ liệu và kiểm thử API.' }],
    certifications: [{ name: 'SQL cơ bản', issuer: 'CampusJob', issueDate: '2026-06' }],
    languages: [{ language: 'Tiếng Anh', proficiency: 'B2' }],
    createdAt: '2026-10-12T08:00:00.000Z', updatedAt: '2026-10-12T08:00:00.000Z',
  };
  state.cvs = [cv];
  const open = async () => {
    await page.goto('/candidate/cvs');
    await page.getByRole('button', { name: 'Xem trước CV ' + cv.title }).first().click({ timeout: 20000 });
  };
  await open();
  const paper = page.locator('#cv-printable-document');
  await expect(paper).toContainText('Công ty phần mềm Minh An');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const illustration = paper.locator('img[src="/cv-campus.png"]');
  await expect.poll(() => illustration.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(632);
  await expect(paper).toContainText('Tạo bằng');
  await paper.screenshot({ path: info.outputPath('sample.png'), animations: 'disabled' });
  await expect(paper).toContainText('Ngọc Huyền');
  await expect(paper).toContainText('07/2026 – 08/2026');
  await expect(paper).toContainText('09/2024 – Hiện tại');
  await expect(paper).toContainText('Tiếng Anh · B2');
  await expect(paper).toContainText('SQL cơ bản');
  const print = async (filename: string) => {
    if (page.context().browser()?.browserType().name() === 'chromium') {
      const pdf = await page.pdf({ path: info.outputPath(filename + '.pdf'), preferCSSPageSize: true });
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
      try {
        let content = '';
        for (let i = 1; i <= document.numPages; i++) {
          const sheet = await document.getPage(i);
          const viewport = sheet.getViewport({ scale: 1 });
          expect(Math.round(viewport.width)).toBe(595);
          expect(Math.round(viewport.height)).toBe(842);
          const { items } = await sheet.getTextContent();
          const text = items.map(item => 'str' in item ? item.str : '').join('');
          expect(text.trim()).not.toBe('');
          content += text;
        }
        expect(content).toContain('Ngọc Huyền');
        expect(content).toContain('SQL cơ bản');
        expect(content).not.toContain('In CV (A4)');
        if (filename === 'long') {
          expect(document.numPages).toBeGreaterThan(1);
          expect(content.match(/END-\d+/g)).toEqual(cv.experiences.map((_, i) => 'END-' + (i + 1)));
        } else {
          expect(document.numPages).toBe(1);
        }
      } finally {
        await document.destroy();
      }
    }
  };
  await print('sample');
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1800 });
    await page.evaluate(() => document.documentElement.classList.toggle('dark', innerWidth === 768));
    await expect.poll(() => paper.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const university = paper.getByText(state.profile.university, { exact: true });
    await expect(university).toBeVisible();
    const school = await university.boundingBox();
    const art = await illustration.boundingBox();
    const contact = await paper.getByText('huyen@example.com', { exact: false }).boundingBox();
    expect(school && contact && school.y >= contact.y + contact.height).toBeTruthy();
    expect(school && art && (school.x + school.width <= art.x || school.y + school.height <= art.y)).toBeTruthy();
    expect(art && contact && (contact.x + contact.width <= art.x || contact.y + contact.height <= art.y)).toBeTruthy();
    await paper.screenshot({ path: info.outputPath('paper-' + width + '.png'), animations: 'disabled' });
  }
  cv.experiences = Array.from({ length: 18 }, (_, index) => ({
    ...cv.experiences[0], position: 'Backend ' + (index + 1),
    description: 'Kiểm thử API và đồng bộ dữ liệu. '.repeat(6) + 'END-' + (index + 1),
  }));
  cv.educations[0].school = 'Trường Đại học ' + 'ABC'.repeat(40);
  await open();
  await expect(paper).toContainText('END-18');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => paper.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await print('long');
  cv.experiences = [];
  cv.educations = [];
  cv.summary = '';
  await open();
  await expect(paper).toContainText('SQL cơ bản');
  await expect(paper.getByRole('heading', { name: 'Kinh nghiệm' })).toHaveCount(0);
  await expect(paper.getByRole('heading', { name: 'Học vấn' })).toHaveCount(0);
});
