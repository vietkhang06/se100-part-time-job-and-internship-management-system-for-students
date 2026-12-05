import type { UpdateCompanyVerificationStatusRequestDto } from '@campusjob/contracts';
import { getAccessToken, refreshSession } from '@/lib/api-client';
import { buildQuery, request } from '@/lib/m05-request';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export interface CompanyProfileDetail {
  id: string;
  name: string;
  taxId?: string | null;
  verificationStatus: string;
  industry?: string | null;
  size?: string | null;
  website?: string | null;
  description?: string | null;
}

export interface PendingVerificationCompany {
  id: string;
  name: string;
  taxId: string | null;
  verifications: Array<{
    documents: Array<{ id: string }>;
  }>;
}

export function listPendingCompanies(page = 1) {
  return request<PendingVerificationCompany[]>(`/verification/pending${buildQuery({ page })}`);
}

export function getCompanyDetail(id: string) {
  return request<CompanyProfileDetail>(`/companies/${id}`);
}

export function verifyCompany(id: string, body: UpdateCompanyVerificationStatusRequestDto) {
  return request<CompanyProfileDetail>(`/companies/${id}/verification-status`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function fetchVerificationDocumentBlob(docId: string): Promise<Blob> {
  const url = `${API_BASE_URL}/verification/documents/${docId}`;
  const doFetch = async () => {
    const token = getAccessToken();
    return fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  };

  let res = await doFetch();
  if (res.status === 401) {
    await refreshSession();
    res = await doFetch();
  }
  if (!res.ok) {
    throw new Error('Không thể tải giấy phép kinh doanh.');
  }
  return res.blob();
}
