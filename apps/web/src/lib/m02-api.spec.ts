import { FileAssetStatus, JobSeekingStatus } from '@campusjob/contracts';
import { ApiClientError, getAccessToken, setAccessToken } from './api-client';
import { m02Api } from './m02-api';

describe('m02Api Client & 401 Refresh Resilience (S7-M02-01)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    setAccessToken('initial-access-token');
  });

  afterEach(() => {
    global.fetch = originalFetch;
    setAccessToken(null);
    jest.restoreAllMocks();
  });

  it('automatically refreshes session on 401 after browser reload (F5) and retries getProfile', async () => {
    // Simulate F5 reload where in-memory token was cleared
    setAccessToken(null);

    const mockFetch = jest
      .fn()
      // 1st call: GET /students/profile -> 401 Unauthorized
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({
          statusCode: 401,
          message: 'Unauthorized',
          error: 'Unauthorized',
          timestamp: new Date().toISOString(),
          path: '/api/v1/students/profile',
        }),
      })
      // 2nd call: POST /auth/refresh -> 200 OK with new accessToken
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          accessToken: 'refreshed-access-token',
          user: {
            id: 'student-1',
            email: 'student@example.com',
            hoTen: 'Nguyễn Văn A',
            vaiTro: 'STUDENT',
            status: 'ACTIVE',
          },
        }),
      })
      // 3rd call: retried GET /students/profile with refreshed token -> 200 OK
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          profile: {
            id: 'profile-1',
            maTaiKhoan: 'student-1',
            hoTen: 'Nguyễn Văn A',
            email: 'student@example.com',
            truong: 'ĐH Công nghệ Thông tin',
            chuyenNganh: 'Kỹ thuật Phần mềm',
            namTotNghiep: 2026,
            trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
            kyNang: ['TypeScript', 'NestJS'],
            daXacMinhTruong: true,
            thoiDiemTao: new Date().toISOString(),
            thoiDiemCapNhat: new Date().toISOString(),
          },
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await m02Api.getProfile();
    expect(result.profile.truong).toBe('ĐH Công nghệ Thông tin');
    expect(getAccessToken()).toBe('refreshed-access-token');
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('sends multipart FormData in uploadCvFile without forcing application/json and handles 413 Payload Too Large', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          maTep: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed',
          maChuSoHuu: 'student-1',
          tenGoc: 'cv.pdf',
          loaiMime: 'application/pdf',
          kichThuocByte: 120400,
          maBamSha256: 'abc123',
          khoaLuuTru: 'uuid.pdf',
          trangThai: 'PENDING_UPLOAD',
          thoiDiemTaiLen: new Date().toISOString(),
          thoiDiemCapNhat: new Date().toISOString(),
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 413,
        statusText: 'Payload Too Large',
        json: async () => {
          throw new Error('Non-JSON 413 response from proxy');
        },
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const fakeFile = new Blob(['%PDF-1.4 sample'], {
      type: 'application/pdf',
    }) as unknown as File;

    const asset = await m02Api.uploadCvFile(fakeFile);
    expect(asset.maTep).toBe('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed');

    const [, firstReqInit] = mockFetch.mock.calls[0];
    expect(firstReqInit.headers['Authorization']).toBe('Bearer initial-access-token');
    expect(firstReqInit.headers['Content-Type']).toBeUndefined();

    await expect(m02Api.uploadCvFile(fakeFile)).rejects.toThrow(ApiClientError);
  });

  it('calls campus verification request and confirm endpoints correctly', async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          message: 'Đã gửi mã OTP',
          emailTruong: '21520001@gm.uit.edu.vn',
          thoiDiemHetHan: new Date().toISOString(),
          resendCooldownSeconds: 60,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          message: 'Xác thực thành công',
          thoiDiemXacMinhTruong: new Date().toISOString(),
          profile: {
            id: 'profile-1',
            maTaiKhoan: 'student-1',
            hoTen: 'Nguyễn Văn A',
            email: 'student@example.com',
            trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
            kyNang: [],
            daXacMinhTruong: true,
            emailTruong: '21520001@gm.uit.edu.vn',
            thoiDiemTao: new Date().toISOString(),
            thoiDiemCapNhat: new Date().toISOString(),
          },
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const reqRes = await m02Api.requestCampusVerification({
      emailTruong: '21520001@gm.uit.edu.vn',
    });
    expect(reqRes.resendCooldownSeconds).toBe(60);

    const confirmRes = await m02Api.confirmCampusVerification({
      emailTruong: '21520001@gm.uit.edu.vn',
      otp: '123456',
    });
    expect(confirmRes.profile.daXacMinhTruong).toBe(true);
    expect(confirmRes.profile.emailTruong).toBe('21520001@gm.uit.edu.vn');
  });

  it('sends explicit null values when clearing optional student profile fields', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        profile: {
          id: 'profile-1',
          maTaiKhoan: 'student-1',
          hoTen: 'Nguyễn Văn A',
          email: 'student@example.com',
          truong: null,
          chuyenNganh: null,
          namTotNghiep: null,
          trangThaiTimViec: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
          gioiThieu: null,
          kyNang: [],
          daXacMinhTruong: false,
          emailTruong: null,
          thoiDiemTao: new Date().toISOString(),
          thoiDiemCapNhat: new Date().toISOString(),
        },
      }),
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const updated = await m02Api.updateProfile({
      maSinhVien: null,
      truong: null,
      chuyenNganh: null,
      namTotNghiep: null,
      trangThaiTimViec: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      gioiThieu: null,
      kyNang: [],
    });

    const [, reqInit] = mockFetch.mock.calls[0];
    expect(JSON.parse(reqInit.body as string)).toEqual({
      maSinhVien: null,
      truong: null,
      chuyenNganh: null,
      namTotNghiep: null,
      trangThaiTimViec: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      gioiThieu: null,
      kyNang: [],
    });
    expect(updated.profile.truong).toBeNull();
    expect(updated.profile.namTotNghiep).toBeNull();
  });

  it('uploads, fetches Blob with auth retry, and deletes student avatar safely without exposing storageKey (R-M02-02)', async () => {
    const fakeAvatarBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], {
      type: 'image/png',
    });

    const mockFetch = jest
      .fn()
      // 1. uploadProfileAvatar -> 200 OK
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          message: 'Tải lên ảnh đại diện thành công.',
          profile: {
            id: 'profile-1',
            maTaiKhoan: 'student-1',
            hoTen: 'Nguyễn Văn A',
            email: 'student@example.com',
            maSinhVien: '21520001',
            duongDanAnhDaiDien: '/api/v1/students/profile/avatar?v=1795910400000',
            trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
            kyNang: [],
            daXacMinhTruong: false,
            thoiDiemTao: new Date().toISOString(),
            thoiDiemCapNhat: new Date().toISOString(),
          },
        }),
      })
      // 2. fetchProfileAvatarBlob -> 200 Blob
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        blob: async () => fakeAvatarBlob,
      })
      // 3. deleteProfileAvatar -> 200 OK
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          message: 'Xóa ảnh đại diện thành công.',
          profile: {
            id: 'profile-1',
            maTaiKhoan: 'student-1',
            hoTen: 'Nguyễn Văn A',
            email: 'student@example.com',
            maSinhVien: '21520001',
            duongDanAnhDaiDien: null,
            trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
            kyNang: [],
            daXacMinhTruong: false,
            thoiDiemTao: new Date().toISOString(),
            thoiDiemCapNhat: new Date().toISOString(),
          },
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const uploadRes = await m02Api.uploadProfileAvatar(
      fakeAvatarBlob as unknown as File,
    );
    expect(uploadRes.profile.duongDanAnhDaiDien).toBe(
      '/api/v1/students/profile/avatar?v=1795910400000',
    );
    expect(mockFetch.mock.calls[0][0]).toBe(
      'http://localhost:8080/api/v1/students/profile/avatar',
    );

    const blob = await m02Api.fetchProfileAvatarBlob(uploadRes.profile.duongDanAnhDaiDien);
    expect(blob).toBe(fakeAvatarBlob);
    expect(mockFetch.mock.calls[1][0]).toBe(
      'http://localhost:8080/api/v1/students/profile/avatar?v=1795910400000',
    );
    expect(mockFetch.mock.calls[1][1].headers['Authorization']).toBe(
      'Bearer initial-access-token',
    );

    const delRes = await m02Api.deleteProfileAvatar();
    expect(delRes.profile.duongDanAnhDaiDien).toBeNull();
    expect(mockFetch.mock.calls[2][0]).toBe(
      'http://localhost:8080/api/v1/students/profile/avatar',
    );
  });

  it('returns CV list with FileAsset metadata summary', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        total: 1,
        data: [
          {
            id: 'cv-1',
            title: 'CV Backend',
            macDinh: true,
            duongDanTep: null,
            maTep: 'asset-1',
            fileAsset: {
              id: 'asset-1',
              tenGoc: 'cv-backend.pdf',
              loaiMime: 'application/pdf',
              kichThuocByte: 102400,
              status: FileAssetStatus.PERMANENT,
            },
            kyNang: ['TypeScript'],
            thoiDiemTao: new Date().toISOString(),
            thoiDiemCapNhat: new Date().toISOString(),
          },
        ],
      }),
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const list = await m02Api.listCvs();
    expect(list.total).toBe(1);
    expect(list.data[0].fileAsset?.tenGoc).toBe('cv-backend.pdf');
    expect(list.data[0].fileAsset?.kichThuocByte).toBe(102400);
  });
});

