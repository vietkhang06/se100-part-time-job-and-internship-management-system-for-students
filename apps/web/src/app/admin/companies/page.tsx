'use client';

import * as React from 'react';
import { CompanyVerificationStatus } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import {
  fetchCompanyDocumentBlob,
  getAdminCompanyDetail,
  listAdminCompanies,
  updateCompanyVerificationStatus,
  type AdminCompanyDetail,
  type AdminCompanyListItem,
} from '@/lib/admin-companies-api';
import { formatDateTime } from '@/lib/m05-labels';

type BadgeVariant = React.ComponentProps<typeof Badge>['variant'];

const STATUS_LABEL: Record<CompanyVerificationStatus, string> = {
  [CompanyVerificationStatus.UNVERIFIED]: 'Chưa xác thực',
  [CompanyVerificationStatus.PENDING_REVIEW]: 'Chờ duyệt',
  [CompanyVerificationStatus.VERIFIED]: 'Đã duyệt',
  [CompanyVerificationStatus.REJECTED]: 'Từ chối',
};

const STATUS_VARIANT: Record<CompanyVerificationStatus, BadgeVariant> = {
  [CompanyVerificationStatus.UNVERIFIED]: 'default',
  [CompanyVerificationStatus.PENDING_REVIEW]: 'warning',
  [CompanyVerificationStatus.VERIFIED]: 'success',
  [CompanyVerificationStatus.REJECTED]: 'destructive',
};

const baseHeader = (
  <PageHeader
    title="Quản lý hồ sơ doanh nghiệp"
    description="Xem hồ sơ, giấy phép kinh doanh và duyệt hoặc từ chối xác thực doanh nghiệp."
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
  const [items, setItems] = React.useState<AdminCompanyListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState<string>('');
  const [keywordInput, setKeywordInput] = React.useState('');
  const [keyword, setKeyword] = React.useState('');

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<AdminCompanyDetail | null>(null);
  const [isDetailLoading, setIsDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState<string | null>(null);

  const [rejectionReason, setRejectionReason] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [openingDocId, setOpeningDocId] = React.useState<string | null>(null);
  const [docError, setDocError] = React.useState<string | null>(null);

  const loadCompanies = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await listAdminCompanies({
        status: (statusFilter || undefined) as CompanyVerificationStatus | undefined,
        keyword: keyword || undefined,
        page,
        limit: 20,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách doanh nghiệp.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, keyword, page]);

  React.useEffect(() => {
    void loadCompanies();
  }, [loadCompanies]);

  const loadDetail = React.useCallback(async (companyId: string) => {
    setIsDetailLoading(true);
    setDetailError(null);
    try {
      const res = await getAdminCompanyDetail(companyId);
      setDetail(res.company);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Không thể tải chi tiết doanh nghiệp.');
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  const openDetail = (companyId: string) => {
    setSelectedId(companyId);
    setDetail(null);
    setRejectionReason('');
    setActionError(null);
    setActionSuccess(null);
    setDocError(null);
    void loadDetail(companyId);
  };

  const closeDetail = () => {
    setSelectedId(null);
    setDetail(null);
    setRejectionReason('');
    setActionError(null);
    setActionSuccess(null);
    setDocError(null);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setKeyword(keywordInput.trim());
  };

  const handleOpenDocument = async (documentId: string) => {
    setOpeningDocId(documentId);
    setDocError(null);
    try {
      const blob = await fetchCompanyDocumentBlob(documentId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Không thể mở giấy phép kinh doanh.');
    } finally {
      setOpeningDocId(null);
    }
  };

  const handleDecision = async (
    decision: typeof CompanyVerificationStatus.VERIFIED | typeof CompanyVerificationStatus.REJECTED,
  ) => {
    if (!detail || isSubmitting) return;

    const trimmedReason = rejectionReason.trim();
    if (decision === CompanyVerificationStatus.REJECTED && !trimmedReason) {
      setActionError('Vui lòng nhập lý do từ chối xác thực doanh nghiệp.');
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await updateCompanyVerificationStatus(detail.id, {
        status: decision,
        ...(decision === CompanyVerificationStatus.REJECTED ? { rejectionReason: trimmedReason } : {}),
      });
      setActionSuccess(
        decision === CompanyVerificationStatus.VERIFIED
          ? 'Đã duyệt xác thực doanh nghiệp.'
          : 'Đã từ chối xác thực doanh nghiệp.',
      );
      await Promise.all([loadDetail(detail.id), loadCompanies()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái xác thực.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý hồ sơ doanh nghiệp"
        description="Xem hồ sơ, giấy phép kinh doanh và duyệt hoặc từ chối xác thực doanh nghiệp."
        action={
          <Button type="button" variant="outline" onClick={() => void loadCompanies()} disabled={isLoading}>
            Làm mới
          </Button>
        }
      />

      <Card className="p-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <Input
              aria-label="Tìm theo tên hoặc mã số thuế"
              placeholder="Tìm theo tên doanh nghiệp hoặc mã số thuế..."
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
            />
          </div>
          <select
            aria-label="Lọc theo trạng thái xác thực"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value={CompanyVerificationStatus.PENDING_REVIEW}>Chờ duyệt</option>
            <option value={CompanyVerificationStatus.VERIFIED}>Đã duyệt</option>
            <option value={CompanyVerificationStatus.REJECTED}>Từ chối</option>
            <option value={CompanyVerificationStatus.UNVERIFIED}>Chưa xác thực</option>
          </select>
          <Button type="submit" variant="primary" disabled={isLoading}>
            Tìm kiếm
          </Button>
        </form>
      </Card>

      {error ? (
        <ErrorState message={error} onRetry={() => void loadCompanies()} />
      ) : isLoading && items.length === 0 ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Không có doanh nghiệp nào"
          description="Không tìm thấy hồ sơ doanh nghiệp phù hợp với bộ lọc hiện tại."
        />
      ) : (
        <>
          <div className="space-y-3" aria-busy={isLoading}>
            {items.map((company) => (
              <Card key={company.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-foreground">{company.name}</h2>
                    <Badge variant={STATUS_VARIANT[company.verificationStatus]}>
                      {STATUS_LABEL[company.verificationStatus]}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    MST: {company.taxId ?? 'Chưa cập nhật'} · Email: {company.email ?? 'Chưa cập nhật'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Đăng ký lúc {formatDateTime(company.createdAt)}
                  </p>
                </div>
                <Button type="button" variant="outline" onClick={() => openDetail(company.id)}>
                  Xem chi tiết
                </Button>
              </Card>
            ))}
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Tổng {total} doanh nghiệp · Trang {page}/{totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trước
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Sau
              </Button>
            </div>
          </div>
        </>
      )}

      {selectedId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={detail ? `Hồ sơ: ${detail.name}` : 'Chi tiết hồ sơ doanh nghiệp'}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-background p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="text-lg font-semibold text-foreground">
                {detail ? `Hồ sơ: ${detail.name}` : 'Chi tiết hồ sơ doanh nghiệp'}
              </h2>
              <Button type="button" variant="ghost" size="sm" onClick={closeDetail}>
                Đóng
              </Button>
            </div>
        {isDetailLoading && !detail ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : detailError ? (
          <ErrorState
            message={detailError}
            onRetry={() => selectedId && void loadDetail(selectedId)}
          />
        ) : detail ? (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">Trạng thái xác thực</span>
              <Badge variant={STATUS_VARIANT[detail.verificationStatus]}>
                {STATUS_LABEL[detail.verificationStatus]}
              </Badge>
            </div>

            <div className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2">
              <div>
                <span className="text-muted-foreground">Tên pháp lý: </span>
                <span className="font-medium">{detail.legalName ?? '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Người đại diện: </span>
                <span className="font-medium">{detail.representativeName ?? '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Mã số thuế: </span>
                <span className="font-medium">{detail.taxId ?? '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Điện thoại: </span>
                <span className="font-medium">{detail.phone ?? '—'}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">Địa chỉ: </span>
                <span className="font-medium">{detail.address ?? '—'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-foreground">Lịch sử xác thực &amp; Giấy phép</h3>
              {docError && (
                <p className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">{docError}</p>
              )}
              {detail.verifications.length === 0 ? (
                <p className="text-muted-foreground">Chưa có hồ sơ xác thực nào được nộp.</p>
              ) : (
                <div className="space-y-3">
                  {detail.verifications.map((ver) => (
                    <div key={ver.id} className="space-y-2 rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={STATUS_VARIANT[ver.status]}>{STATUS_LABEL[ver.status]}</Badge>
                        <span className="text-xs text-muted-foreground">
                          Nộp: {formatDateTime(ver.submittedAt)}
                        </span>
                      </div>
                      {ver.rejectionReason && (
                        <p className="text-xs text-destructive">Lý do từ chối: {ver.rejectionReason}</p>
                      )}
                      {ver.documents.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {ver.documents.map((doc) => (
                            <Button
                              key={doc.id}
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={openingDocId === doc.id}
                              onClick={() => void handleOpenDocument(doc.id)}
                            >
                              {openingDocId === doc.id
                                ? 'Đang mở...'
                                : `Xem ${doc.fileAsset?.originalName ?? doc.documentType}`}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detail.verificationStatus === CompanyVerificationStatus.PENDING_REVIEW && (
              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="font-semibold text-foreground">Quyết định xác thực</h3>
                <Textarea
                  aria-label="Lý do từ chối"
                  placeholder="Nhập lý do từ chối (bắt buộc nếu từ chối)..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={3}
                  disabled={isSubmitting}
                />
                {actionError && (
                  <p className="text-xs text-destructive" role="alert">
                    {actionError}
                  </p>
                )}
                {actionSuccess && (
                  <p className="text-xs text-emerald-600" role="status">
                    {actionSuccess}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isSubmitting}
                    onClick={() => void handleDecision(CompanyVerificationStatus.REJECTED)}
                  >
                    {isSubmitting ? 'Đang xử lý...' : 'Từ chối'}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={isSubmitting}
                    onClick={() => void handleDecision(CompanyVerificationStatus.VERIFIED)}
                  >
                    {isSubmitting ? 'Đang xử lý...' : 'Duyệt doanh nghiệp'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
