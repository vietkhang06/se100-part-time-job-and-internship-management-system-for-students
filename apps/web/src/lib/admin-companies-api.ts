import {
  CompanyVerificationStatus,
  type CompanyResponseDto,
} from '@campusjob/contracts';
import { API_BASE_URL, ApiClientError, getAccessToken, refreshSession } from '@/lib/api-client';
import { buildQuery, request } from '@/lib/m05-request';

export interface AdminCompanyDocument {
  id: string;
  verificationId?: string;
  fileAssetId: string;
  documentType: string;
  createdAt: string;
  fileAsset?: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
    updatedAt: string;
  } | null;
}

export interface AdminCompanyVerification {
  id: string;
  companyId?: string;
  reviewerId?: string | null;
  status: CompanyVerificationStatus;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  documents: AdminCompanyDocument[];
}

export interface AdminCompanyListItem {
  id: string;
  name: string;
  legalName: string | null;
  representativeName: string | null;
  taxId: string | null;
  industry: string | null;
  companySize: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  verificationStatus: CompanyVerificationStatus;
  createdAt: string;
  updatedAt: string;
  verifications: AdminCompanyVerification[];
}

export interface AdminCompanyDetail extends AdminCompanyListItem {
  website: string | null;
  description: string | null;
  logoUrl: string | null;
  branches: Array<{
    id: string;
    branchName: string;
    address: string | null;
    city: string | null;
    isHeadquarters: boolean;
  }>;
}

export interface AdminCompanyListResponse {
  items: AdminCompanyListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminCompanyDetailResponse {
  company: AdminCompanyDetail;
}

export interface AdminCompanyQuery {
  status?: CompanyVerificationStatus;
  keyword?: string;
  page?: number;
  limit?: number;
}

export interface UpdateCompanyVerificationPayload {
  status: typeof CompanyVerificationStatus.VERIFIED | typeof CompanyVerificationStatus.REJECTED;
  rejectionReason?: string;
}

export function listAdminCompanies(query: AdminCompanyQuery = {}) {
  return request<AdminCompanyListResponse>(
    `/admin/companies${buildQuery({
      status: query.status,
      keyword: query.keyword?.trim() || undefined,
      page: query.page,
      limit: query.limit,
    })}`,
  );
}

export function getAdminCompanyDetail(companyId: string) {
  return request<AdminCompanyDetailResponse>(`/admin/companies/${encodeURIComponent(companyId)}`);
}

export function updateCompanyVerificationStatus(
  companyId: string,
  payload: UpdateCompanyVerificationPayload,
) {
  return request<CompanyResponseDto>(
    `/companies/${encodeURIComponent(companyId)}/verification-status`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

async function fetchProtectedDocument(documentId: string): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return fetch(`${API_BASE_URL}/verification/documents/${encodeURIComponent(documentId)}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
}

/**
 * Tải file giấy phép kinh doanh được bảo vệ bằng JWT (chỉ ADMIN/EMPLOYER sở hữu).
 */
export async function fetchCompanyDocumentBlob(documentId: string): Promise<Blob> {
  let response = await fetchProtectedDocument(documentId);
  if (response.status === 401) {
    await refreshSession();
    response = await fetchProtectedDocument(documentId);
  }

  if (!response.ok) {
    let message = 'Không thể tải giấy phép kinh doanh.';
    try {
      const data = await response.json();
      if (data?.message) {
        message = Array.isArray(data.message) ? data.message.join(', ') : String(data.message);
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiClientError(
      {
        statusCode: response.status,
        message,
        error: response.statusText || 'Error',
        timestamp: new Date().toISOString(),
        path: `/verification/documents/${encodeURIComponent(documentId)}`,
      },
      response.status,
    );
  }

  return response.blob();
}

/**
 * Tải xuống trực tiếp tài liệu giấy phép kinh doanh từ Blob (tránh popup blocker với window.open).
 */
export async function downloadCompanyDocument(
  documentId: string,
  filename = 'document.pdf',
): Promise<void> {
  const blob = await fetchCompanyDocumentBlob(documentId);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
