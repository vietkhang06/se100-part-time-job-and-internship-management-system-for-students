'use client';

import * as React from 'react';
import { CompanyVerificationStatus } from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { RoleGate } from '@/components/m05/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import {
  downloadCompanyDocument,
  getAdminCompanyDetail,
  listAdminCompanies,
  updateCompanyVerificationStatus,
} from '@/lib/admin-companies-api';
import {
  createAdminCompaniesController,
  createInitialAdminCompaniesState,
  type AdminCompaniesState,
} from '@/lib/admin-companies-controller';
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
  const [state, setState] = React.useState<AdminCompaniesState>(createInitialAdminCompaniesState);
  const [keywordInput, setKeywordInput] = React.useState('');

  const stateRef = React.useRef(state);
  stateRef.current = state;

  const controllerRef = React.useRef<ReturnType<typeof createAdminCompaniesController> | null>(null);
  const createController = React.useCallback(
    () =>
      createAdminCompaniesController(
        {
          listAdminCompanies,
          getAdminCompanyDetail,
          updateCompanyVerificationStatus,
          downloadCompanyDocument,
        },
        () => stateRef.current,
        setState,
      ),
    [],
  );

  if (!controllerRef.current) {
    controllerRef.current = createController();
  }

  React.useEffect(() => {
    const controller = createController();
    controllerRef.current = controller;
    void controller.loadCompanies({ page: 1 });
    return () => {
      controller.dispose();
    };
  }, [createController]);

  const controller = controllerRef.current;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void controller.loadCompanies({ page: 1, keyword: keywordInput.trim() });
  };

  const canDecide =
    state.detailSynced &&
    !state.isDetailLoading &&
    !state.detailError &&
    state.detail !== null &&
    state.detail.id === state.selectedId &&
    state.detail.verificationStatus === CompanyVerificationStatus.PENDING_REVIEW;
  const hasLegalDocuments = Boolean(state.detail?.verifications[0]?.documents.length);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý hồ sơ doanh nghiệp"
        description="Xem hồ sơ, giấy phép kinh doanh và duyệt hoặc từ chối xác thực doanh nghiệp."
        action={
          <Button
            type="button"
            variant="outline"
            onClick={() => void controller.loadCompanies()}
            disabled={state.isLoading}
          >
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
              maxLength={100}
              onChange={(e) => setKeywordInput(e.target.value)}
            />
          </div>
          <select
            aria-label="Lọc theo trạng thái xác thực"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={state.statusFilter}
            onChange={(e) => {
              void controller.loadCompanies({ page: 1, statusFilter: e.target.value });
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value={CompanyVerificationStatus.PENDING_REVIEW}>Chờ duyệt</option>
            <option value={CompanyVerificationStatus.VERIFIED}>Đã duyệt</option>
            <option value={CompanyVerificationStatus.REJECTED}>Từ chối</option>
            <option value={CompanyVerificationStatus.UNVERIFIED}>Chưa xác thực</option>
          </select>
          <Button type="submit" variant="primary" disabled={state.isLoading}>
            Tìm kiếm
          </Button>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={() => void controller.loadCompanies()} />
      ) : state.isLoading && state.items.length === 0 ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : state.items.length === 0 ? (
        <EmptyState
          title="Không có doanh nghiệp nào"
          description="Không tìm thấy hồ sơ doanh nghiệp phù hợp với bộ lọc hiện tại."
        />
      ) : (
        <>
          <div className="space-y-3" aria-busy={state.isLoading}>
            {state.items.map((company) => (
              <Card
                key={company.id}
                className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
              >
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
                <Button type="button" variant="outline" onClick={() => controller.openDetail(company.id)}>
                  Xem chi tiết
                </Button>
              </Card>
            ))}
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Tổng {state.total} doanh nghiệp · Trang {state.page}/{state.totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={state.page <= 1 || state.isLoading}
                onClick={() => void controller.loadCompanies({ page: Math.max(1, state.page - 1) })}
              >
                Trước
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={state.page >= state.totalPages || state.isLoading}
                onClick={() =>
                  void controller.loadCompanies({ page: Math.min(state.totalPages, state.page + 1) })
                }
              >
                Sau
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog
        isOpen={state.selectedId !== null}
        onClose={() => controller.closeDetail()}
        title={state.detail ? `Hồ sơ: ${state.detail.name}` : 'Chi tiết hồ sơ doanh nghiệp'}
        className="max-w-2xl"
        footer={
          canDecide ? (
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="destructive"
                disabled={state.isSubmitting}
                onClick={() => void controller.handleDecision(CompanyVerificationStatus.REJECTED)}
              >
                {state.isSubmitting ? 'Đang xử lý...' : 'Từ chối'}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={state.isSubmitting || !hasLegalDocuments}
                onClick={() => void controller.handleDecision(CompanyVerificationStatus.VERIFIED)}
              >
                {state.isSubmitting ? 'Đang xử lý...' : 'Duyệt doanh nghiệp'}
              </Button>
            </div>
          ) : (
            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => controller.closeDetail()}>
                Đóng
              </Button>
            </div>
          )
        }
      >
        {state.isDetailLoading && !state.detail ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : state.detailError ? (
          <ErrorState
            message={state.detailError}
            onRetry={() => state.selectedId && void controller.loadDetail(state.selectedId)}
          />
        ) : state.detail ? (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">Trạng thái xác thực</span>
              <Badge variant={STATUS_VARIANT[state.detail.verificationStatus]}>
                {STATUS_LABEL[state.detail.verificationStatus]}
              </Badge>
            </div>

            <div className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2">
              <div>
                <span className="text-muted-foreground">Tên pháp lý: </span>
                <span className="font-medium">{state.detail.legalName ?? '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Người đại diện: </span>
                <span className="font-medium">{state.detail.representativeName ?? '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Mã số thuế: </span>
                <span className="font-medium">{state.detail.taxId ?? '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Điện thoại: </span>
                <span className="font-medium">{state.detail.phone ?? '—'}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">Địa chỉ: </span>
                <span className="font-medium">{state.detail.address ?? '—'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-foreground">Lịch sử xác thực &amp; Giấy phép</h3>
              {state.docError && (
                <p className="rounded-md bg-destructive/10 p-2 text-xs text-destructive" role="alert">
                  {state.docError}
                </p>
              )}
              {state.detail.verifications.length === 0 ? (
                <p className="text-muted-foreground">Chưa có hồ sơ xác thực nào được nộp.</p>
              ) : (
                <div className="space-y-3">
                  {state.detail.verifications.map((ver) => (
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
                              disabled={state.openingDocId !== null}
                              onClick={() =>
                                void controller.handleDownloadDocument(
                                  doc.id,
                                  doc.fileAsset?.originalName ?? 'document.pdf',
                                )
                              }
                            >
                              {state.openingDocId === doc.id
                                ? 'Đang tải...'
                                : `Tải ${doc.fileAsset?.originalName ?? doc.documentType}`}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {state.actionSuccess && (
              <p className="rounded-md bg-emerald-500/10 p-2 text-xs text-emerald-700" role="status">
                {state.actionSuccess}
              </p>
            )}

            {state.mutationWarning && (
              <div className="flex items-center justify-between gap-2 rounded-md bg-amber-500/10 p-2 text-xs text-amber-800">
                <span>{state.mutationWarning}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => state.selectedId && void controller.loadDetail(state.selectedId)}
                >
                  Thử lại
                </Button>
              </div>
            )}

            {canDecide && (
              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="font-semibold text-foreground">Quyết định xác thực</h3>
                {!hasLegalDocuments && (
                  <p className="text-sm text-muted-foreground">Hồ sơ đang thiếu giấy tờ pháp lý để phê duyệt.</p>
                )}
                <Textarea
                  aria-label="Lý do từ chối"
                  placeholder="Nhập lý do từ chối (bắt buộc nếu từ chối)..."
                  value={state.rejectionReason}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, rejectionReason: e.target.value, actionError: null }))
                  }
                  rows={3}
                  disabled={state.isSubmitting}
                />
                {state.actionError && (
                  <p className="text-xs text-destructive" role="alert">
                    {state.actionError}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
