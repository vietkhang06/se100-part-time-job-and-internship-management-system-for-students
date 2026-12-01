import { test, expect, Page } from '@playwright/test';

/**
 * R-M02-01 — Student Profile & Multi-CV UI End-to-End Smoke, File Lifecycle,
 * Responsive (360px / 768px / 1440px) & Accessibility Verification.
 */

interface MockCvRecord {
  maCV: string;
  maTaiKhoanSinhVien: string;
  maTaiKhoan: string;
  tenCV: string;
  tomTat: string | null;
  macDinh: boolean;
  duongDanTep: string | null;
  maTep: string | null;
  fileAsset: {
    maCV: string;
    tenGoc: string | null;
    loaiMime: string;
    kichThuocByte: number;
    status: 'PENDING_UPLOAD' | 'PERMANENT' | 'PENDING_DELETION';
  } | null;
  kyNang: string[];
  hocVan: Array<Record<string, unknown>>;
  kinhNghiem: Array<Record<string, unknown>>;
  duAn: Array<Record<string, unknown>>;
  chungChi: Array<Record<string, unknown>>;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
  inUse?: boolean;
}

const STUDENT_USER = {
  id: '00000000-0000-0000-0000-000000000101',
  email: 'student.r02@campusjob.local',
  hoTen: 'Nguyễn Minh Sinh Viên',
  vaiTro: 'STUDENT',
  status: 'ACTIVE',
  daXacMinhEmail: true,
};

const EMPLOYER_USER = {
  id: '00000000-0000-0000-0000-000000000202',
  email: 'employer.r02@campusjob.local',
  hoTen: 'Nhà Tuyển Dụng Test',
  vaiTro: 'EMPLOYER',
  status: 'ACTIVE',
  daXacMinhEmail: true,
};

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 2);
}

async function setupStatefulStudentRoutes(page: Page) {
  const state = {
    profile: {
      id: 'profile-r02-1',
      maTaiKhoan: STUDENT_USER.id,
      hoTen: STUDENT_USER.hoTen,
      email: STUDENT_USER.email,
      soDienThoai: '0909123456',
      maSinhVien: null as string | null,
      duongDanAnhDaiDien: null as string | null,
      truong: 'Đại học Bách Khoa',
      chuyenNganh: 'Khoa học Máy tính',
      namTotNghiep: 2026 as number | null,
      trangThaiTimViec: 'ACTIVELY_LOOKING',
      gioiThieu: 'Sinh viên năm cuối định hướng Backend.',
      kyNang: ['TypeScript', 'NestJS'],
      daXacMinhTruong: false,
      emailTruong: null,
      thoiDiemTao: new Date('2026-11-01T00:00:00Z').toISOString(),
      thoiDiemCapNhat: new Date('2026-11-01T00:00:00Z').toISOString(),
    },
    assets: new Map<
      string,
      {
        id: string;
        tenGoc: string;
        loaiMime: string;
        kichThuocByte: number;
        bytes: Buffer;
        status: 'PENDING_UPLOAD' | 'PERMANENT';
      }
    >(),
    avatarBytes: null as { bytes: Buffer; loaiMime: string } | null,
    cvs: [] as MockCvRecord[],
    failNextProfileLoad: false,
    failNextCvListLoad: false,
    failNextUpload: false,
  };

  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      noiDung: JSON.stringify({
        accessToken: 'mock-student-jwt',
        user: STUDENT_USER,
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
            noiDung: JSON.stringify({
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
          contentType: state.avatarBytes.loaiMime,
          noiDung: state.avatarBytes.bytes,
        });
        return;
      }

      if (method === 'POST') {
        const postBuffer = route.request().postDataBuffer() || Buffer.from('');
        const isPng = postBuffer.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        const isJpeg = postBuffer.includes(Buffer.from([0xff, 0xd8, 0xff]));
        if (!isPng && !isJpeg) {
          await route.fulfill({
            status: 400,
            contentType: 'application/json',
            noiDung: JSON.stringify({
              statusCode: 400,
              message:
                'Ảnh đại diện không hợp lệ. Chỉ chấp nhận tệp ảnh PNG, JPEG hoặc WEBP đúng định dạng.',
              error: 'Bad Request',
              code: 'AVATAR_INVALID_FILE',
            }),
          });
          return;
        }
        const loaiMime = isPng ? 'image/png' : 'image/jpeg';
        // Minimal real 1x1 PNG so <img> decodes in Chromium even with small mock payloads
        const pngFallback = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        );
        state.avatarBytes = { bytes: pngFallback, loaiMime };
        const ts = Date.now();
        state.profile = {
          ...state.profile,
          duongDanAnhDaiDien: `/api/v1/students/profile/avatar?v=${ts}`,
          thoiDiemCapNhat: new Date(ts).toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          noiDung: JSON.stringify({
            message: 'Cập nhật ảnh đại diện thành công.',
            profile: state.profile,
          }),
        });
        return;
      }

      if (method === 'DELETE') {
        state.avatarBytes = null;
        state.profile = {
          ...state.profile,
          duongDanAnhDaiDien: null,
          thoiDiemCapNhat: new Date().toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          noiDung: JSON.stringify({
            message: 'Xóa ảnh đại diện thành công.',
            profile: state.profile,
          }),
        });
        return;
      }
    }

    if (pathname.endsWith('/students/profile')) {
      if (method === 'GET') {
        if (state.failNextProfileLoad) {
          state.failNextProfileLoad = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            noiDung: JSON.stringify({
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
          noiDung: JSON.stringify({ profile: state.profile }),
        });
        return;
      }

      if (method === 'PATCH') {
        const noiDung = route.request().postDataJSON() as Record<string, unknown>;
        state.profile = {
          ...state.profile,
          maSinhVien:
            noiDung.maSinhVien === null
              ? null
              : typeof noiDung.maSinhVien === 'string'
                ? noiDung.maSinhVien.trim().toUpperCase()
                : state.profile.maSinhVien,
          truong:
            noiDung.truong === null
              ? null
              : typeof noiDung.truong === 'string'
                ? noiDung.truong
                : state.profile.truong,
          chuyenNganh:
            noiDung.chuyenNganh === null
              ? null
              : typeof noiDung.chuyenNganh === 'string'
                ? noiDung.chuyenNganh
                : state.profile.chuyenNganh,
          namTotNghiep:
            noiDung.namTotNghiep === null
              ? null
              : typeof noiDung.namTotNghiep === 'number'
                ? noiDung.namTotNghiep
                : state.profile.namTotNghiep,
          trangThaiTimViec:
            typeof noiDung.trangThaiTimViec === 'string'
              ? noiDung.trangThaiTimViec
              : state.profile.trangThaiTimViec,
          gioiThieu:
            noiDung.gioiThieu === null
              ? null
              : typeof noiDung.gioiThieu === 'string'
                ? noiDung.gioiThieu
                : state.profile.gioiThieu,
          kyNang: Array.isArray(noiDung.kyNang) ? (noiDung.kyNang as string[]) : state.profile.kyNang,
          thoiDiemCapNhat: new Date().toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          noiDung: JSON.stringify({
            message: 'Cập nhật hồ sơ sinh viên thành công.',
            profile: state.profile,
          }),
        });
        return;
      }
    }

    if (pathname.endsWith('/students/cvs/upload') && method === 'POST') {
      if (state.failNextUpload) {
        state.failNextUpload = false;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          noiDung: JSON.stringify({
            statusCode: 503,
            message: 'Dịch vụ lưu trữ tạm bận, vui lòng thử tải lại.',
            error: 'Service Unavailable',
          }),
        });
        return;
      }

      const postBuffer = route.request().postDataBuffer() || Buffer.from('');
      if (!postBuffer.includes('%PDF-')) {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          noiDung: JSON.stringify({
            statusCode: 400,
            message: 'Nội dung tệp không khớp với định dạng PDF/DOC/DOCX được hỗ trợ.',
            error: 'Bad Request',
            code: 'VALIDATION_ERROR',
          }),
        });
        return;
      }

      const id = `asset-${state.assets.size + 1}`;
      const tenGoc = 'cv-backend-real.pdf';
      const pdfPayload = Buffer.from('%PDF-1.4\n%Mock real PDF stream\n%%EOF', 'utf8');
      state.assets.set(id, {
        id,
        tenGoc,
        loaiMime: 'application/pdf',
        kichThuocByte: pdfPayload.byteLength,
        bytes: pdfPayload,
        status: 'PENDING_UPLOAD',
      });

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        noiDung: JSON.stringify({
          id,
          maChuSoHuu: STUDENT_USER.id,
          tenGoc,
          loaiMime: 'application/pdf',
          kichThuocByte: pdfPayload.byteLength,
          maBamSha256: 'deadbeef',
          khoaLuuTru: `${id}.pdf`,
          status: 'PENDING_UPLOAD',
          thoiDiemTaiLen: new Date().toISOString(),
          thoiDiemCapNhat: new Date().toISOString(),
        }),
      });
      return;
    }

    const downloadMatch = /\/students\/cvs\/([^/]+)\/download$/.exec(pathname);
    if (downloadMatch && method === 'GET') {
      const maCV = downloadMatch[1];
      const cv = state.cvs.find((item) => item.maCV === maCV);
      const asset = cv?.maTep ? state.assets.get(cv.maTep) : undefined;

      if (!cv || !asset) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          noiDung: JSON.stringify({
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
          'Content-Type': asset.loaiMime,
          'Content-Disposition': `attachment; filename="${encodeURIComponent(asset.tenGoc)}"`,
        },
        noiDung: asset.bytes,
      });
      return;
    }

    const defaultMatch = /\/students\/cvs\/([^/]+)\/default$/.exec(pathname);
    if (defaultMatch && method === 'PATCH') {
      const maCV = defaultMatch[1];
      state.cvs = state.cvs.map((item) => ({
        ...item,
        macDinh: item.maCV === maCV,
        thoiDiemCapNhat: item.maCV === maCV ? new Date().toISOString() : item.thoiDiemCapNhat,
      }));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        noiDung: JSON.stringify({
          message: 'Đã đặt làm CV mặc định thành công.',
          maCV,
          macDinh: true,
        }),
      });
      return;
    }

    const itemMatch = /\/students\/cvs\/([^/]+)$/.exec(pathname);
    if (itemMatch) {
      const maCV = itemMatch[1];
      const idx = state.cvs.findIndex((item) => item.maCV === maCV);
      if (idx === -1) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          noiDung: JSON.stringify({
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
          noiDung: JSON.stringify({ cv: state.cvs[idx] }),
        });
        return;
      }

      if (method === 'PATCH') {
        const noiDung = route.request().postDataJSON() as Record<string, unknown>;
        const nextFileAssetId =
          noiDung.maTep === null
            ? null
            : typeof noiDung.maTep === 'string'
              ? noiDung.maTep
              : state.cvs[idx].maTep;
        const asset = nextFileAssetId ? state.assets.get(nextFileAssetId) : undefined;
        if (asset) asset.status = 'PERMANENT';

        const makeDefault = noiDung.macDinh === true;
        if (makeDefault) {
          state.cvs = state.cvs.map((item) => ({ ...item, macDinh: false }));
        }

        const updated: MockCvRecord = {
          ...state.cvs[idx],
          tenCV: typeof noiDung.title === 'string' ? noiDung.title : state.cvs[idx].tenCV,
          tomTat:
            noiDung.tomTat === null
              ? null
              : typeof noiDung.tomTat === 'string'
                ? noiDung.tomTat
                : state.cvs[idx].tomTat,
          macDinh:
            typeof noiDung.macDinh === 'boolean' ? noiDung.macDinh : state.cvs[idx].macDinh,
          duongDanTep:
            noiDung.duongDanTep === null
              ? null
              : typeof noiDung.duongDanTep === 'string'
                ? noiDung.duongDanTep
                : state.cvs[idx].duongDanTep,
          maTep: nextFileAssetId,
          fileAsset: asset
            ? {
                maCV: asset.id,
                tenGoc: asset.tenGoc,
                loaiMime: asset.loaiMime,
                kichThuocByte: asset.kichThuocByte,
                status: 'PERMANENT',
              }
            : null,
          kyNang: Array.isArray(noiDung.kyNang) ? (noiDung.kyNang as string[]) : state.cvs[idx].kyNang,
          hocVan: Array.isArray(noiDung.hocVan)
            ? (noiDung.hocVan as Array<Record<string, unknown>>)
            : state.cvs[idx].hocVan,
          kinhNghiem: Array.isArray(noiDung.kinhNghiem)
            ? (noiDung.kinhNghiem as Array<Record<string, unknown>>)
            : state.cvs[idx].kinhNghiem,
          duAn: Array.isArray(noiDung.duAn)
            ? (noiDung.duAn as Array<Record<string, unknown>>)
            : state.cvs[idx].duAn,
          chungChi: Array.isArray(noiDung.chungChi)
            ? (noiDung.chungChi as Array<Record<string, unknown>>)
            : state.cvs[idx].chungChi,
          thoiDiemCapNhat: new Date().toISOString(),
        };
        state.cvs[idx] = updated;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          noiDung: JSON.stringify({ message: 'Cập nhật CV thành công.', cv: updated }),
        });
        return;
      }

      if (method === 'DELETE') {
        if (state.cvs[idx].inUse) {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            noiDung: JSON.stringify({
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
        if (deleted.macDinh && state.cvs.length > 0) {
          state.cvs[0].macDinh = true;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          noiDung: JSON.stringify({ message: 'Xóa CV thành công.', deletedCvId: deleted.maCV }),
        });
        return;
      }
    }

    if (pathname.endsWith('/students/cvs')) {
      if (method === 'GET') {
        if (state.failNextCvListLoad) {
          state.failNextCvListLoad = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            noiDung: JSON.stringify({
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
          noiDung: JSON.stringify({
            data: state.cvs.map((cv) => ({
              id: cv.maCV,
              title: cv.tenCV,
              macDinh: cv.macDinh,
              duongDanTep: cv.duongDanTep,
              maTep: cv.maTep,
              fileAsset: cv.fileAsset,
              kyNang: cv.kyNang,
              thoiDiemTao: cv.thoiDiemTao,
              thoiDiemCapNhat: cv.thoiDiemCapNhat,
            })),
            total: state.cvs.length,
          }),
        });
        return;
      }

      if (method === 'POST') {
        const noiDung = route.request().postDataJSON() as Record<string, unknown>;
        const maTep = typeof noiDung.maTep === 'string' ? noiDung.maTep : null;
        const asset = maTep ? state.assets.get(maTep) : undefined;
        if (asset) asset.status = 'PERMANENT';

        const isFirst = state.cvs.length === 0;
        const macDinh = isFirst ? true : Boolean(noiDung.macDinh);
        if (macDinh) {
          state.cvs = state.cvs.map((item) => ({ ...item, macDinh: false }));
        }

        const now = new Date().toISOString();
        const created: MockCvRecord = {
          maCV: `cv-${state.cvs.length + 1}`,
          maTaiKhoanSinhVien: state.profile.id,
          maTaiKhoan: STUDENT_USER.id,
          tenCV: String(noiDung.title || ''),
          tomTat: typeof noiDung.tomTat === 'string' ? noiDung.tomTat : null,
          macDinh,
          duongDanTep: typeof noiDung.duongDanTep === 'string' ? noiDung.duongDanTep : null,
          maTep,
          fileAsset: asset
            ? {
                maCV: asset.id,
                tenGoc: asset.tenGoc,
                loaiMime: asset.loaiMime,
                kichThuocByte: asset.kichThuocByte,
                status: 'PERMANENT',
              }
            : null,
          kyNang: Array.isArray(noiDung.kyNang) ? (noiDung.kyNang as string[]) : [],
          hocVan: Array.isArray(noiDung.hocVan)
            ? (noiDung.hocVan as Array<Record<string, unknown>>)
            : [],
          kinhNghiem: Array.isArray(noiDung.kinhNghiem)
            ? (noiDung.kinhNghiem as Array<Record<string, unknown>>)
            : [],
          duAn: Array.isArray(noiDung.duAn)
            ? (noiDung.duAn as Array<Record<string, unknown>>)
            : [],
          chungChi: Array.isArray(noiDung.chungChi)
            ? (noiDung.chungChi as Array<Record<string, unknown>>)
            : [],
          thoiDiemTao: now,
          thoiDiemCapNhat: now,
        };
        state.cvs.unshift(created);

        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          noiDung: JSON.stringify({ message: 'Tạo CV mới thành công.', cv: created }),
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
      await route.fulfill({ status: 401, contentType: 'application/json', noiDung: '{}' });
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
        noiDung: JSON.stringify({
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

  test('supports profile load retry, skill editing, optional field clearing, and refresh persistence', async ({
    page,
  }) => {
    const state = await setupStatefulStudentRoutes(page);
    state.failNextProfileLoad = true;

    await page.goto('/candidate/profile');
    await expect(page.getByText('Nguyễn Minh Sinh Viên')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();

    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.getByLabel('Trường đại học (2 – 150 ký tự)')).toHaveValue(
      'Đại học Bách Khoa',
    );

    await assertNoHorizontalOverflow(page);

    // Update profile fields, jobSeekingStatus and skills
    await page.getByLabel('Chuyên ngành đào tạo (2 – 100 ký tự)').fill('Kỹ thuật Phần mềm');
    await page.getByLabel('Trạng thái tìm việc').selectOption('OPEN_FOR_OPPORTUNITIES');
    await page.locator('#profile-skill-input').fill('Docker, GraphQL');
    await page.locator('#profile-skill-input').press('Enter');
    await expect(page.getByText('Docker')).toBeVisible();
    await page.getByRole('button', { name: 'Xóa kỹ năng NestJS' }).click();

    // Clear university, graduationYear and bio to verify null-clearing persists across reload
    await page.getByLabel('Trường đại học (2 – 150 ký tự)').fill('');
    await page.getByLabel('Năm tốt nghiệp dự kiến (2000 – 2035)').fill('');
    await page.getByLabel('Giới thiệu bản thân').fill('');

    await page.getByRole('button', { name: 'Cập nhật hồ sơ' }).click();
    await expect(page.getByText('Cập nhật hồ sơ sinh viên thành công.')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Trường đại học (2 – 150 ký tự)')).toHaveValue('');
    await expect(page.getByLabel('Chuyên ngành đào tạo (2 – 100 ký tự)')).toHaveValue(
      'Kỹ thuật Phần mềm',
    );
    await expect(page.getByLabel('Năm tốt nghiệp dự kiến (2000 – 2035)')).toHaveValue('');
    await expect(page.getByLabel('Trạng thái tìm việc')).toHaveValue('OPEN_FOR_OPPORTUNITIES');
    await expect(page.getByLabel('Giới thiệu bản thân')).toHaveValue('');
    await expect(page.getByText('GraphQL')).toBeVisible();
    await expect(page.getByText('NestJS')).not.toBeVisible();
  });

  test('supports optional/nullable studentCode and avatar upload, reload persistence, replace & delete (R-M02-02)', async ({
    page,
  }) => {
    await setupStatefulStudentRoutes(page);
    await page.goto('/candidate/profile');

    const studentCodeInput = page.getByLabel('Mã số sinh viên (MSSV — tùy chọn, 4 – 32 ký tự)');
    await expect(studentCodeInput).toHaveValue('');

    // Validate invalid short studentCode
    await studentCodeInput.fill('12');
    await page.getByRole('button', { name: 'Cập nhật hồ sơ' }).click();
    await expect(page.getByText(/Mã số sinh viên phải từ 4 đến 32 ký tự/)).toBeVisible();

    // Save normalized MSSV and verify F5 persistence
    await studentCodeInput.fill('  sv-21520099  ');
    await page.getByRole('button', { name: 'Cập nhật hồ sơ' }).click();
    await expect(page.getByText('SV-21520099')).toBeVisible();
    await page.reload();
    await expect(studentCodeInput).toHaveValue('SV-21520099');

    // Clear MSSV back to null and confirm reload persistence
    await studentCodeInput.fill('');
    await page.getByRole('button', { name: 'Cập nhật hồ sơ' }).click();
    await page.reload();
    await expect(studentCodeInput).toHaveValue('');

    // Upload valid PNG avatar
    const avatarInput = page.locator('input[name="avatar"]');
    await avatarInput.setInputFiles({
      name: 'avatar.png',
      loaiMime: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    const avatarImg = page.locator('img[alt*="Ảnh đại diện của"]');
    await expect(avatarImg).toBeVisible();

    // Verify avatar stays visible after reload
    await page.reload();
    await expect(avatarImg).toBeVisible();
    const naturalWidth = await avatarImg.evaluate((el) => (el as HTMLImageElement).naturalWidth);
    expect(naturalWidth).toBeGreaterThan(0);

    await assertNoHorizontalOverflow(page);

    // Delete avatar
    await page.getByRole('button', { name: 'Xóa ảnh' }).click();
    await expect(avatarImg).not.toBeVisible();
  });

  test('completes multi-CV CRUD, real PDF upload/retry/download, default invariant, 409 lock, and a11y checks', async ({
    page,
  }) => {
    const state = await setupStatefulStudentRoutes(page);
    state.failNextCvListLoad = true;

    await page.goto('/candidate/cvs');
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.getByText('Bạn chưa có CV nào')).toBeVisible();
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
    await expect(dialog.getByLabel('Tiêu đề CV * (2 – 100 ký tự)')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await dialog.getByLabel('Tiêu đề CV * (2 – 100 ký tự)').click();
    await dialog.getByLabel('Tiêu đề CV * (2 – 100 ký tự)').pressSequentially('CV Thực tập Backend #1');
    await expect(dialog.getByLabel('Tiêu đề CV * (2 – 100 ký tự)')).toHaveValue('CV Thực tập Backend #1');

    // Advance Step 1 -> Step 2 (Skills & Education)
    await dialog.getByRole('button', { name: /Tiếp tục/ }).click();
    await dialog.getByRole('button', { name: '+ Thêm học vấn' }).click();
    await dialog.getByLabel('Trường học * (2 – 150 ký tự)').fill('ĐH Công nghệ Thông tin');
    await dialog.getByLabel('Chuyên ngành * (2 – 100 ký tự)').fill('Kỹ thuật Phần mềm');
    await dialog.getByLabel('Bắt đầu * (YYYY-MM)').fill('2022-09');
    await dialog.getByLabel('Đang theo học tại trường này').check();
    await expect(dialog.getByLabel('Kết thúc (YYYY-MM)')).toBeDisabled();

    // Add second education item and ensure unique <label htmlFor> IDs
    await dialog.getByRole('button', { name: '+ Thêm học vấn' }).click();
    const schoolInputs = dialog.getByLabel('Trường học * (2 – 150 ký tự)');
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
    await expect(page.getByText('CV Thực tập Backend #1')).toBeVisible();
    await expect(page.getByText('Mặc định', { exact: true })).toBeVisible();

    // Create CV #2 using Quick Upload (default) with upload validation, failed upload retry & download
    await page.getByRole('button', { name: '+ Tạo CV mới' }).click();
    const dialog2 = page.getByRole('dialog');
    await dialog2.getByLabel('Tiêu đề CV * (2 – 100 ký tự)').fill('CV Fullstack PDF #2');

    // Reject spoofed/unsupported extension client-side
    const fileInput = dialog2.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'not-a-cv.png',
      loaiMime: 'image/png',
      buffer: Buffer.from('fake image bytes'),
    });
    await expect(dialog2.getByText(/PDF hoặc Word/)).toBeVisible();

    // Trigger 503 server error then retry with valid PDF
    state.failNextUpload = true;
    await fileInput.setInputFiles({
      name: 'cv-backend-real.pdf',
      loaiMime: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%Sample CV\n%%EOF'),
    });
    await expect(dialog2.getByRole('button', { name: 'Thử tải lại' })).toBeVisible();
    await dialog2.getByRole('button', { name: 'Thử tải lại' }).click();
    await expect(dialog2.getByText('cv-backend-real.pdf')).toBeVisible();

    await dialog2.getByRole('button', { name: 'Tạo CV' }).click();
    await expect(page.getByText('CV Fullstack PDF #2')).toBeVisible();

    // Set CV #2 as default and verify persistence across reload
    await page.getByRole('button', { name: 'Đặt CV Fullstack PDF #2 làm CV mặc định' }).click();
    await expect(page.getByText('Đã đặt làm CV mặc định thành công.')).toBeVisible();

    await page.reload();
    await expect(page.getByText('cv-backend-real.pdf')).toBeVisible();
    const defaultBadges = page.getByText('Mặc định', { exact: true });
    expect(await defaultBadges.count()).toBe(1);

    // View CV #2 preview & download attachment, verify Escape closes dialog
    await page.getByRole('button', { name: 'Xem chi tiết CV CV Fullstack PDF #2' }).click();
    const previewDialog = page.getByRole('dialog');
    await expect(previewDialog).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const downloadPromise = page.waitForEvent('download');
    await previewDialog.getByRole('button', { name: 'Tải tệp CV đính kèm' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('cv-backend-real.pdf');

    await page.keyboard.press('Escape');
    await expect(previewDialog).not.toBeVisible();

    // Mark CV #2 as in-use and verify 409 delete block preserves CV & shows clear dialog alert
    state.cvs[0].inUse = true;
    await page.getByRole('button', { name: 'Xóa CV CV Fullstack PDF #2' }).click();
    const deleteDialog = page.getByRole('dialog');
    await deleteDialog.getByRole('button', { name: 'Xóa CV' }).click();
    await expect(deleteDialog.getByText(/409/)).toBeVisible();
    await deleteDialog.getByRole('button', { name: 'Đóng' }).click();
    await expect(page.getByText('CV Fullstack PDF #2')).toBeVisible();
  });
});
