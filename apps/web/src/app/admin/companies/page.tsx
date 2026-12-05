'use client';

import * as React from 'react';
import type { CompanyResponseDto } from '@campusjob/contracts';
import { CompanyVerificationStatus } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { RoleGate } from '@/components/m05/role-gate';
import {
  fetchVerificationDocumentBlob,
  getCompanyDetail,
  listPendingCompanies,
  verifyCompany,
  type CompanyProfileDetail,
  type PendingVerificationCompany,
} from '@/lib/admin-companies-api';
import { getM05ErrorMessage } from '@/lib/m05-labels';
import { useAsyncResource } from '@/lib/use-async-resource';

const baseHeader = (
  <PageHeader
    title="Quản lý & Xác thực doanh nghiệp"
    description="Xem hồ sơ, kiểm tra giấy phép kinh doanh và duyệt hoặc từ chối xác thực doanh nghiệp."
  />
);

export default function AdminCompaniesPage() {
  return (
    <RoleGate roles={['ADMIN']} header={baseHeader}>
      <AdminCompaniesContent />
    </RoleGate>
  );
}

function AdminCompaniesContent() {
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<CompanyProfileDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState<string | null>(null);
  const [actionPending, setActionPending] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = React.useState('');
  const [showRejectForm, setShowRejectForm] = React.useState(false);
  const [docLoadingId, setDocLoadingId] = React.useState<string | null>(null);

  const load = React.useCallback(() => listPendingCompanies(page), [page]);
  const { data, isLoading, error, reload } = useAsyncResource(
    load,
    true,
    'Không thể tải danh sách doanh nghiệp chờ xác thực.',
  );

  const companies = data ?? [];

  const handleSelectCompany = async (company: PendingVerificationCompany) => {
    setSelectedId(company.id);
    setDetail(null);
    setDetailError(null);
    setActionError(null);
    setActionSuccess(null);
    setShowRejectForm(false);
    setRejectionReason('');
    setDetailLoading(true);
    try {
      const res = await getCompanyDetail(company.id);
      setDetail(res);
    } catch (err) {
      setDetailError(getM05ErrorMessage(err, 'Không thể tải chi tiết hồ sơ doanh nghiệp.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenDocument = async (docId: string) => {
    setDocLoadingId(docId);
    setActionError(null);
    try {
      const blob = await fetchVerificationDocumentBlob(docId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(getM05ErrorMessage(err, 'Không thể mở giấy phép kinh doanh.'));
    } finally {
      setDocLoadingId(null);
    }
  };

  const handleVerify = async (status: CompanyVerificationStatus) => {
    if (!selectedId) return;
    if (status === CompanyVerificationStatus.REJECTED && !rejectionReason.trim()) {
      setActionError('Vui lòng nhập lý do từ chối xác thực.');
      return;
    }

    setActionPending(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await verifyCompany(selectedId, {
        status,
        ...(status === CompanyVerificationStatus.REJECTED
          ? { rejectionReason: rejectionReason.trim() }
          : {}),
      });
      setActionSuccess(
        status === CompanyVerificationStatus.VERIFIED
          ? 'Đã duyệt xác thực doanh nghiệp thành công.'
          : 'Đã từ chối xác thực doanh nghiệp.',
      );
      setSelectedId(null);
      setDetail(null);
      setShowRejectForm(false);
      setRejectionReason('');
      await reload();
    } catch (err) {
      setActionError(getM05ErrorMessage(err, 'Không thể cập nhật trạng thái xác thực.'));
    } finally {
      setActionPending(false);
    }
  };

  const selectedCompany = companies.find((c) => c.id === selectedId) ?? null;
  const selectedDocs = selectedCompany?.verifications?.[0]?.documents ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý & Xác thực doanh nghiệp"
        description="Xem hồ sơ, kiểm tra giấy phép kinh doanh và duyệt hoặc từ chối xác thực doanh nghiệp."
        action={
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={isLoading}>
            Làm mới
          </Button>
        }
      />

      {actionSuccess ? (
        <Alert variant="success" title="Thành công">
          {actionSuccess}
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive" title="Thao tác thất bại">
          {actionError}
        </Alert>
      ) : null}

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : companies.length === 0 ? (
        <EmptyState
          title="Không có doanh nghiệp nào đang chờ duyệt"
          description="Tất cả hồ sơ doanh nghiệp đã được xử lý hoặc chưa có hồ sơ mới gửi lên."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3" aria-busy={isLoading}>
            {companies.map((company) => {
              const docCount = company.verifications?.[0]?.documents?.length ?? 0;
              const isSelected = company.id === selectedId;
              return (
                <Card
                  key={company.id}
                  className={`p-4 ${isSelected ? 'ring-2 ring-primary' : ''}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold text-foreground">
                          {company.name}
                        </h2>
                        <Badge variant="outline">Chờ duyệt</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        MST: {company.taxId ?? 'Chưa cập nhật'} · {docCount} giấy phép đính kèm
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? 'primary' : 'outline'}
                      onClick={() => void handleSelectCompany(company)}
                    >
                      Xem hồ sơ
                    </Button>
                  </div>
                </Card>
              );
            })}

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="text-xs text-muted-foreground">Trang {page}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={companies.length < 20 || isLoading}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </Button>
            </div>
          </div>

          <div>
            {!selectedId ? (
              <Card className="p-6 text-sm text-muted-foreground">
                Chọn một doanh nghiệp ở danh sách bên trái để xem hồ sơ chi tiết, giấy phép kinh doanh và ra quyết định xác thực.
              </Card>
            ) : detailLoading ? (
              <Card className="flex justify-center p-12">
                <Spinner />
              </Card>
            ) : detailError ? (
              <ErrorState
                message={detailError}
                onRetry={() => selectedCompany && void handleSelectCompany(selectedCompany)}
              />
            ) : detail ? (
              <Card className="space-y-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">{detail.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      MST: {detail.taxId ?? 'Chưa cập nhật'} · Trạng thái: {detail.verificationStatus}
                    </p>
                  </div>
                  <Badge variant="outline">{detail.verificationStatus}</Badge>
                </div>

                <div className="space-y-1 text-sm">
                  <p>
                    <span className="font-medium text-foreground">Ngành nghề:</span>{' '}
                    {detail.industry ?? 'Chưa cập nhật'}
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Quy mô:</span>{' '}
                    {detail.size ?? 'Chưa cập nhật'}
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Website:</span>{' '}
                    {detail.website ?? 'Chưa cập nhật'}
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Mô tả:</span>{' '}
                    {detail.description ?? 'Chưa có mô tả.'}
                  </p>
                </div>

                <div className="space-y-2 border-t border-border pt-4">
                  <h3 className="text-sm font-semibold text-foreground">Giấy phép kinh doanh</h3>
                  {selectedDocs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Không có tệp giấy phép đính kèm.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedDocs.map((doc, idx) => (
                        <Button
                          key={doc.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={docLoadingId === doc.id}
                          onClick={() => void handleOpenDocument(doc.id)}
                        >
                          {docLoadingId === doc.id ? 'Đang tải...' : `Xem giấy phép #${idx + 1} (PDF)`}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t border-border pt-4">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      disabled={actionPending}
                      onClick={() => void handleVerify(CompanyVerificationStatus.VERIFIED)}
                    >
                      {actionPending ? 'Đang xử lý...' : 'Duyệt xác thực'}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={actionPending}
                      onClick={() => setShowRejectForm((v) => !v)}
                    >
                      Từ chối
                    </Button>
                  </div>

                  {showRejectForm ? (
                    <div className="space-y-2">
                      <label
                        htmlFor="company-rejection-reason"
                        className="block text-sm font-medium text-foreground"
                      >
                        Lý do từ chối
                      </label>
                      <textarea
                        id="company-rejection-reason"
                        rows={3}
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Nhập lý do từ chối xác thực doanh nghiệp..."
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={actionPending}
                        onClick={() => void handleVerify(CompanyVerificationStatus.REJECTED)}
                      >
                        Xác nhận từ chối
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Card>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
