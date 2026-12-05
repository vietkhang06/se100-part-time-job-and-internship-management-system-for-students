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
            fullName: 'Nguyễn Văn A',
            role: 'STUDENT',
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
            userId: 'student-1',
            fullName: 'Nguyễn Văn A',
            email: 'student@example.com',
            university: 'ĐH Công nghệ Thông tin',
            major: 'Kỹ thuật Phần mềm',
            graduationYear: 2026,
            jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
            skills: ['TypeScript', 'NestJS'],
            isCampusVerified: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await m02Api.getProfile();
    expect(result.profile.university).toBe('ĐH Công nghệ Thông tin');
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
          id: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed',
          ownerUserId: 'student-1',
          originalName: 'cv.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 120400,
          checksumSha256: 'abc123',
          storageKey: 'uuid.pdf',
          status: 'PENDING_UPLOAD',
          uploadedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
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
    expect(asset.id).toBe('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed');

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
          campusEmail: '21520001@gm.uit.edu.vn',
          expiresAt: new Date().toISOString(),
          resendCooldownSeconds: 60,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          message: 'Xác thực thành công',
          campusVerifiedAt: new Date().toISOString(),
          profile: {
            id: 'profile-1',
            userId: 'student-1',
            fullName: 'Nguyễn Văn A',
            email: 'student@example.com',
            jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
            skills: [],
            isCampusVerified: true,
            campusEmail: '21520001@gm.uit.edu.vn',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const reqRes = await m02Api.requestCampusVerification({
      campusEmail: '21520001@gm.uit.edu.vn',
    });
    expect(reqRes.resendCooldownSeconds).toBe(60);

    const confirmRes = await m02Api.confirmCampusVerification({
      campusEmail: '21520001@gm.uit.edu.vn',
      otp: '123456',
    });
    expect(confirmRes.profile.isCampusVerified).toBe(true);
    expect(confirmRes.profile.campusEmail).toBe('21520001@gm.uit.edu.vn');
  });

  it('sends explicit null values when clearing optional student profile fields', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        profile: {
          id: 'profile-1',
          userId: 'student-1',
          fullName: 'Nguyễn Văn A',
          email: 'student@example.com',
          university: null,
          major: null,
          graduationYear: null,
          jobSeekingStatus: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
          bio: null,
          skills: [],
          isCampusVerified: false,
          campusEmail: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      }),
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const updated = await m02Api.updateProfile({
      studentCode: null,
      university: null,
      major: null,
      graduationYear: null,
      jobSeekingStatus: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      bio: null,
      skills: [],
    });

    const [, reqInit] = mockFetch.mock.calls[0];
    expect(JSON.parse(reqInit.body as string)).toEqual({
      studentCode: null,
      university: null,
      major: null,
      graduationYear: null,
      jobSeekingStatus: JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      bio: null,
      skills: [],
    });
    expect(updated.profile.university).toBeNull();
    expect(updated.profile.graduationYear).toBeNull();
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
            userId: 'student-1',
            fullName: 'Nguyễn Văn A',
            email: 'student@example.com',
            studentCode: '21520001',
            avatarUrl: '/api/v1/students/profile/avatar?v=1795910400000',
            jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
            skills: [],
            isCampusVerified: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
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
            userId: 'student-1',
            fullName: 'Nguyễn Văn A',
            email: 'student@example.com',
            studentCode: '21520001',
            avatarUrl: null,
            jobSeekingStatus: JobSeekingStatus.ACTIVELY_LOOKING,
            skills: [],
            isCampusVerified: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const uploadRes = await m02Api.uploadProfileAvatar(
      fakeAvatarBlob as unknown as File,
    );
    expect(uploadRes.profile.avatarUrl).toBe(
      '/api/v1/students/profile/avatar?v=1795910400000',
    );
    expect(mockFetch.mock.calls[0][0]).toBe(
      'http://localhost:8090/api/v1/students/profile/avatar',
    );

    const blob = await m02Api.fetchProfileAvatarBlob(uploadRes.profile.avatarUrl);
    expect(blob).toBe(fakeAvatarBlob);
    expect(mockFetch.mock.calls[1][0]).toBe(
      'http://localhost:8090/api/v1/students/profile/avatar?v=1795910400000',
    );
    expect(mockFetch.mock.calls[1][1].headers['Authorization']).toBe(
      'Bearer initial-access-token',
    );

    const delRes = await m02Api.deleteProfileAvatar();
    expect(delRes.profile.avatarUrl).toBeNull();
    expect(mockFetch.mock.calls[2][0]).toBe(
      'http://localhost:8090/api/v1/students/profile/avatar',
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
            isDefault: true,
            fileUrl: null,
            fileAssetId: 'asset-1',
            fileAsset: {
              id: 'asset-1',
              originalName: 'cv-backend.pdf',
              mimeType: 'application/pdf',
              sizeBytes: 102400,
              status: FileAssetStatus.PERMANENT,
            },
            skills: ['TypeScript'],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const list = await m02Api.listCvs();
    expect(list.total).toBe(1);
    expect(list.data[0].fileAsset?.originalName).toBe('cv-backend.pdf');
    expect(list.data[0].fileAsset?.sizeBytes).toBe(102400);
  });

  it('fetches authenticated CV binary Blob via download endpoint for preview rendering', async () => {
    const fakePdfBlob = new Blob(['%PDF-1.7\n'], { type: 'application/pdf' });
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: {
        get: (headerName: string) =>
          headerName.toLowerCase() === 'content-disposition'
            ? 'attachment; filename="cv-backend.pdf"'
            : 'application/pdf',
      },
      blob: async () => fakePdfBlob,
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await m02Api.fetchCvFileBlob('cv-1', 'fallback.pdf');
    expect(result.blob).toBe(fakePdfBlob);
    expect(result.fileName).toBe('cv-backend.pdf');
    expect(result.mimeType).toBe('application/pdf');
    expect(mockFetch.mock.calls[0][0]).toBe(
      'http://localhost:8090/api/v1/students/cvs/cv-1/download',
    );
    expect(mockFetch.mock.calls[0][1].headers['Authorization']).toBe(
      'Bearer initial-access-token',
    );
  });
});

