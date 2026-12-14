import type {
  ApiErrorResponse,
  ConfirmCampusVerificationRequestDto,
  ConfirmCampusVerificationResponseDto,
  CreateCvRequestDto,
  CvDetailResponseDto,
  CvListResponseDto,
  CvResponseDto,
  DeleteCvResponseDto,
  FileAssetDto,
  JobRecommendationsResponseDto,
  RequestCampusVerificationRequestDto,
  RequestCampusVerificationResponseDto,
  SetDefaultCvResponseDto,
  StudentProfileResponseDto,
  UpdateCvRequestDto,
  UpdateStudentProfileRequestDto,
} from '@campusjob/contracts';
import { API_BASE_URL, ApiClientError, getAccessToken, refreshSession } from './api-client';
import { request } from './m05-request';

function resolveStudentApiEndpoint(pathOrUrl?: string | null): string {
  if (!pathOrUrl) return '/students/profile/avatar';
  if (pathOrUrl.startsWith('/api/v1/')) {
    return pathOrUrl.slice('/api/v1'.length);
  }
  return pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
}

async function parseErrorResponse(
  response: Response,
  endpoint: string,
): Promise<ApiErrorResponse> {
  try {
    return (await response.json()) as ApiErrorResponse;
  } catch {
    const isAvatarEndpoint = endpoint.includes('/profile/avatar');
    const defaultMessage =
      response.status === 413
        ? isAvatarEndpoint
          ? 'Kích thước ảnh đại diện vượt quá giới hạn 2MB cho phép.'
          : 'Kích thước tệp vượt quá giới hạn 10MB cho phép.'
        : response.statusText || 'Yêu cầu thất bại.';
    return {
      statusCode: response.status,
      message: defaultMessage,
      error: response.statusText || 'Error',
      timestamp: new Date().toISOString(),
      path: endpoint,
    };
  }
}

async function fetchWithAuthRetry(
  endpoint: string,
  initFactory: (token: string | null) => RequestInit,
): Promise<Response> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  let response = await fetch(url, initFactory(getAccessToken()));
  if (response.status === 401) {
    await refreshSession();
    response = await fetch(url, initFactory(getAccessToken()));
  }
  return response;
}

export const m02Api = {
  /** UC11: Xem hồ sơ sinh viên đang đăng nhập */
  getProfile: () => request<StudentProfileResponseDto>('/students/profile'),

  /** UC12: Cập nhật hồ sơ sinh viên đang đăng nhập */
  updateProfile: (payload: UpdateStudentProfileRequestDto) =>
    request<StudentProfileResponseDto>('/students/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  /** R-M02-02: Tải lên hoặc thay thế ảnh đại diện sinh viên (PNG/JPEG/WEBP <= 2MB) */
  uploadProfileAvatar: async (file: File): Promise<StudentProfileResponseDto> => {
    const endpoint = '/students/profile/avatar';
    const response = await fetchWithAuthRetry(endpoint, (token) => {
      const formData = new FormData();
      formData.append('file', file);
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return {
        method: 'POST',
        headers,
        body: formData,
        credentials: 'include',
      };
    });

    if (!response.ok) {
      const errorData = await parseErrorResponse(response, endpoint);
      throw new ApiClientError(errorData, response.status);
    }

    return (await response.json()) as StudentProfileResponseDto;
  },

  /** R-M02-02: Đọc dữ liệu nhị phân ảnh đại diện qua endpoint API bảo mật JWT (không lộ storageKey) */
  fetchProfileAvatarBlob: async (avatarUrl?: string | null): Promise<Blob> => {
    const endpoint = resolveStudentApiEndpoint(avatarUrl);
    const response = await fetchWithAuthRetry(endpoint, (token) => {
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return {
        method: 'GET',
        headers,
        credentials: 'include',
      };
    });

    if (!response.ok) {
      const errorData = await parseErrorResponse(response, endpoint);
      throw new ApiClientError(errorData, response.status);
    }

    return response.blob();
  },

  /** R-M02-02: Xóa ảnh đại diện khỏi hồ sơ sinh viên */
  deleteProfileAvatar: () =>
    request<StudentProfileResponseDto>('/students/profile/avatar', {
      method: 'DELETE',
    }),

  /** COND-M02-01 / FR-06: Gửi hoặc gửi lại mã OTP xác thực email trường */
  requestCampusVerification: (payload: RequestCampusVerificationRequestDto) =>
    request<RequestCampusVerificationResponseDto>(
      '/students/campus-verification/request',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  /** COND-M02-01 / FR-06: Xác nhận mã OTP email trường */
  confirmCampusVerification: (payload: ConfirmCampusVerificationRequestDto) =>
    request<ConfirmCampusVerificationResponseDto>(
      '/students/campus-verification/confirm',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  /** UC31: Xem danh sách CV của sinh viên đang đăng nhập */
  listCvs: () => request<CvListResponseDto>('/students/cvs'),

  /** UC32: Xem chi tiết nội dung một CV */
  getCvDetail: (cvId: string) =>
    request<CvDetailResponseDto>(`/students/cvs/${cvId}`),

  /** UC33: Tạo CV mới */
  createCv: (payload: CreateCvRequestDto) =>
    request<CvResponseDto>('/students/cvs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** UC34: Cập nhật nội dung CV */
  updateCv: (cvId: string, payload: UpdateCvRequestDto) =>
    request<CvResponseDto>(`/students/cvs/${cvId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  /** UC34: Đặt nhanh một CV làm mặc định */
  setDefaultCv: (cvId: string) =>
    request<SetDefaultCvResponseDto>(`/students/cvs/${cvId}/default`, {
      method: 'PATCH',
    }),

  /** UC35: Xóa CV */
  deleteCv: (cvId: string) =>
    request<DeleteCvResponseDto>(`/students/cvs/${cvId}`, {
      method: 'DELETE',
    }),

  /** UC33b: Tải lên tệp CV (PDF/DOC/DOCX <= 10MB) để lấy FileAssetDto */
  uploadCvFile: async (file: File): Promise<FileAssetDto> => {
    const endpoint = '/students/cvs/upload';
    const response = await fetchWithAuthRetry(endpoint, (token) => {
      const formData = new FormData();
      formData.append('file', file);
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return {
        method: 'POST',
        headers,
        body: formData,
        credentials: 'include',
      };
    });

    if (!response.ok) {
      const errorData = await parseErrorResponse(response, endpoint);
      throw new ApiClientError(errorData, response.status);
    }

    return (await response.json()) as FileAssetDto;
  },

  /** UC32b: Đọc luồng nhị phân tệp CV đính kèm qua API bảo mật JWT phục vụ xem trước hoặc tải xuống */
  fetchCvFileBlob: async (
    cvId: string,
    fallbackFileName = 'cv-campusjob.pdf',
    applicationId?: string,
  ): Promise<{ blob: Blob; fileName: string; mimeType: string }> => {
    const query = applicationId?.trim()
      ? `?applicationId=${encodeURIComponent(applicationId.trim())}`
      : '';
    const endpoint = `/students/cvs/${cvId}/download${query}`;
    const response = await fetchWithAuthRetry(endpoint, (token) => {
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return {
        method: 'GET',
        headers,
        credentials: 'include',
      };
    });

    if (!response.ok) {
      const errorData = await parseErrorResponse(response, endpoint);
      throw new ApiClientError(errorData, response.status);
    }

    const disposition = response.headers.get('Content-Disposition') || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const resolvedName = match?.[1]
      ? decodeURIComponent(match[1])
      : fallbackFileName;
    const blob = await response.blob();
    const mimeType =
      blob.type || response.headers.get('Content-Type') || 'application/octet-stream';

    return {
      blob,
      fileName: resolvedName,
      mimeType,
    };
  },

  /** UC32b: Tải xuống tệp CV đính kèm */
  downloadCvFile: async (
    cvId: string,
    fallbackFileName = 'cv-campusjob.pdf',
    applicationId?: string,
  ): Promise<void> => {
    const { blob, fileName } = await m02Api.fetchCvFileBlob(
      cvId,
      fallbackFileName,
      applicationId,
    );
    const blobUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  /** FIN-AI-01 / UC15: Lấy danh sách gợi ý việc làm cho sinh viên */
  getJobRecommendations: async (limit = 6): Promise<JobRecommendationsResponseDto> => {
    const query = `?limit=${encodeURIComponent(String(limit))}`;
    return request<JobRecommendationsResponseDto>(`/students/job-recommendations${query}`);
  },
};

