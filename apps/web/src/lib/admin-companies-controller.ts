import { CompanyVerificationStatus } from '@campusjob/contracts';
import type {
  AdminCompanyDetail,
  AdminCompanyListItem,
  AdminCompanyListResponse,
  AdminCompanyQuery,
  UpdateCompanyVerificationPayload,
} from '@/lib/admin-companies-api';

export interface AdminCompaniesState {
  items: AdminCompanyListItem[];
  total: number;
  page: number;
  totalPages: number;
  statusFilter: string;
  keyword: string;
  isLoading: boolean;
  error: string | null;
  selectedId: string | null;
  detail: AdminCompanyDetail | null;
  detailSynced: boolean;
  isDetailLoading: boolean;
  detailError: string | null;
  rejectionReason: string;
  isSubmitting: boolean;
  actionError: string | null;
  actionSuccess: string | null;
  mutationWarning: string | null;
  openingDocId: string | null;
  docError: string | null;
}

export function createInitialAdminCompaniesState(): AdminCompaniesState {
  return {
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
    statusFilter: '',
    keyword: '',
    isLoading: true,
    error: null,
    selectedId: null,
    detail: null,
    detailSynced: false,
    isDetailLoading: false,
    detailError: null,
    rejectionReason: '',
    isSubmitting: false,
    actionError: null,
    actionSuccess: null,
    mutationWarning: null,
    openingDocId: null,
    docError: null,
  };
}

export interface AdminCompaniesDeps {
  listAdminCompanies: (query: AdminCompanyQuery) => Promise<AdminCompanyListResponse>;
  getAdminCompanyDetail: (companyId: string) => Promise<{ company: AdminCompanyDetail }>;
  updateCompanyVerificationStatus: (
    companyId: string,
    payload: UpdateCompanyVerificationPayload,
  ) => Promise<unknown>;
  downloadCompanyDocument: (documentId: string, filename?: string) => Promise<void>;
}

/**
 * Bộ điều khiển trạng thái bất đồng bộ cho Admin Companies:
 * - Cô lập stale response bằng sequence ID cho cả danh sách và chi tiết.
 * - Chặn double-submit đồng bộ qua `isSubmittingRef`.
 * - Bảo toàn tính nhất quán khi đóng modal, chuyển doanh nghiệp hoặc trang cuối bị rỗng sau mutation.
 */
export function createAdminCompaniesController(
  deps: AdminCompaniesDeps,
  getState: () => AdminCompaniesState,
  setState: (updater: (prev: AdminCompaniesState) => AdminCompaniesState) => void,
) {
  let listSeq = 0;
  let detailSeq = 0;
  let modalSessionId = 0;
  let isSubmittingSync = false;
  let isDownloadingSync = false;
  let isDisposed = false;

  const safeSetState = (updater: (prev: AdminCompaniesState) => AdminCompaniesState) => {
    if (!isDisposed) {
      setState(updater);
    }
  };

  async function loadCompanies(override?: { page?: number; statusFilter?: string; keyword?: string }) {
    const seq = ++listSeq;
    const current = getState();
    const targetPage = override?.page ?? current.page;
    const targetStatus = override?.statusFilter ?? current.statusFilter;
    const targetKeyword = override?.keyword ?? current.keyword;

    safeSetState((prev) => ({
      ...prev,
      page: targetPage,
      statusFilter: targetStatus,
      keyword: targetKeyword,
      isLoading: true,
      error: null,
    }));

    try {
      const res = await deps.listAdminCompanies({
        status: (targetStatus || undefined) as CompanyVerificationStatus | undefined,
        keyword: targetKeyword.trim() || undefined,
        page: targetPage,
        limit: 20,
      });

      if (isDisposed || seq !== listSeq) return;

      // Nếu trang hiện tại vượt quá tổng số trang hợp lệ mới (ví dụ duyệt mục cuối ở trang 2),
      // tự động chuyển về trang hợp lệ gần nhất và tải lại.
      if (res.items.length === 0 && res.total > 0 && targetPage > res.totalPages) {
        await loadCompanies({
          page: res.totalPages,
          statusFilter: targetStatus,
          keyword: targetKeyword,
        });
        return;
      }

      safeSetState((prev) => ({
        ...prev,
        items: res.items,
        total: res.total,
        totalPages: res.totalPages,
        isLoading: false,
      }));
    } catch (err) {
      if (isDisposed || seq !== listSeq) return;
      safeSetState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Không thể tải danh sách doanh nghiệp.',
      }));
    }
  }

  async function loadDetail(companyId: string) {
    const seq = ++detailSeq;
    const sessionAtStart = modalSessionId;
    safeSetState((prev) => ({
      ...prev,
      isDetailLoading: true,
      detailError: null,
      mutationWarning: null,
    }));

    try {
      const res = await deps.getAdminCompanyDetail(companyId);
      if (isDisposed || seq !== detailSeq || sessionAtStart !== modalSessionId || getState().selectedId !== companyId) {
        return;
      }
      safeSetState((prev) => ({
        ...prev,
        detail: res.company,
        detailSynced: true,
        isDetailLoading: false,
        mutationWarning: null,
      }));
    } catch (err) {
      if (isDisposed || seq !== detailSeq || sessionAtStart !== modalSessionId || getState().selectedId !== companyId) {
        return;
      }
      safeSetState((prev) => ({
        ...prev,
        detailSynced: false,
        isDetailLoading: false,
        detailError: err instanceof Error ? err.message : 'Không thể tải chi tiết doanh nghiệp.',
      }));
    }
  }

  function openDetail(companyId: string) {
    detailSeq += 1;
    modalSessionId += 1;
    isDownloadingSync = false;
    safeSetState((prev) => ({
      ...prev,
      selectedId: companyId,
      detail: null,
      detailSynced: false,
      detailError: null,
      rejectionReason: '',
      actionError: null,
      actionSuccess: null,
      mutationWarning: null,
      openingDocId: null,
      docError: null,
    }));
    void loadDetail(companyId);
  }

  function closeDetail() {
    detailSeq += 1;
    modalSessionId += 1;
    isDownloadingSync = false;
    safeSetState((prev) => ({
      ...prev,
      selectedId: null,
      detail: null,
      detailSynced: false,
      isDetailLoading: false,
      detailError: null,
      rejectionReason: '',
      actionError: null,
      actionSuccess: null,
      mutationWarning: null,
      openingDocId: null,
      docError: null,
    }));
  }

  async function handleDecision(
    decision: typeof CompanyVerificationStatus.VERIFIED | typeof CompanyVerificationStatus.REJECTED,
  ) {
    if (isSubmittingSync) return;

    const current = getState();
    const targetId = current.selectedId;
    const detail = current.detail;

    if (!targetId || !detail || detail.id !== targetId) {
      safeSetState((prev) => ({
        ...prev,
        actionError: 'Dữ liệu doanh nghiệp không khớp với lựa chọn hiện tại.',
      }));
      return;
    }

    if (!current.detailSynced || current.isDetailLoading || current.detailError) {
      safeSetState((prev) => ({
        ...prev,
        actionError: 'Chi tiết doanh nghiệp chưa được đồng bộ. Vui lòng thử lại.',
      }));
      return;
    }

    if (detail.verificationStatus !== CompanyVerificationStatus.PENDING_REVIEW) {
      safeSetState((prev) => ({
        ...prev,
        actionError: 'Chỉ có thể duyệt hoặc từ chối hồ sơ đang chờ duyệt.',
      }));
      return;
    }

    const trimmedReason = current.rejectionReason.trim();
    if (decision === CompanyVerificationStatus.REJECTED && !trimmedReason) {
      safeSetState((prev) => ({
        ...prev,
        actionError: 'Vui lòng nhập lý do từ chối xác thực doanh nghiệp.',
      }));
      return;
    }

    isSubmittingSync = true;
    const sessionAtStart = modalSessionId;
    safeSetState((prev) => ({
      ...prev,
      isSubmitting: true,
      actionError: null,
      actionSuccess: null,
      mutationWarning: null,
    }));

    try {
      await deps.updateCompanyVerificationStatus(targetId, {
        status: decision,
        ...(decision === CompanyVerificationStatus.REJECTED ? { rejectionReason: trimmedReason } : {}),
      });

      if (isDisposed) return;

      const listRefresh = loadCompanies();

      if (sessionAtStart === modalSessionId && getState().selectedId === targetId) {
        safeSetState((prev) => ({
          ...prev,
          detail: prev.detail ? { ...prev.detail, verificationStatus: decision } : prev.detail,
          detailSynced: false,
          actionSuccess:
            decision === CompanyVerificationStatus.VERIFIED
              ? 'Đã duyệt xác thực doanh nghiệp.'
              : 'Đã từ chối xác thực doanh nghiệp.',
        }));
        await Promise.all([
          loadDetail(targetId).then(() => {
            if (
              !isDisposed &&
              sessionAtStart === modalSessionId &&
              getState().selectedId === targetId &&
              getState().detailError
            ) {
              safeSetState((prev) => ({
                ...prev,
                mutationWarning: 'Đã cập nhật trạng thái, nhưng chưa thể đồng bộ lại chi tiết mới nhất.',
              }));
            }
          }),
          listRefresh,
        ]);
      } else {
        await listRefresh;
      }
    } catch (err) {
      if (isDisposed) return;
      if (sessionAtStart === modalSessionId && getState().selectedId === targetId) {
        safeSetState((prev) => ({
          ...prev,
          actionError: err instanceof Error ? err.message : 'Không thể cập nhật trạng thái xác thực.',
        }));
      }
    } finally {
      isSubmittingSync = false;
      safeSetState((prev) => ({
        ...prev,
        isSubmitting: false,
      }));
    }
  }

  async function handleDownloadDocument(documentId: string, filename?: string) {
    if (isDownloadingSync) return;

    const targetId = getState().selectedId;
    const sessionAtStart = modalSessionId;
    if (!targetId) return;

    isDownloadingSync = true;
    safeSetState((prev) => ({
      ...prev,
      openingDocId: documentId,
      docError: null,
    }));

    try {
      await deps.downloadCompanyDocument(documentId, filename);
    } catch (err) {
      if (isDisposed || sessionAtStart !== modalSessionId || getState().selectedId !== targetId) {
        return;
      }
      safeSetState((prev) => ({
        ...prev,
        docError: err instanceof Error ? err.message : 'Không thể tải giấy phép kinh doanh.',
      }));
    } finally {
      if (sessionAtStart === modalSessionId) {
        isDownloadingSync = false;
        if (!isDisposed && getState().selectedId === targetId) {
          safeSetState((prev) => ({
            ...prev,
            openingDocId: null,
          }));
        }
      }
    }
  }

  function dispose() {
    isDisposed = true;
    listSeq += 1;
    detailSeq += 1;
    modalSessionId += 1;
    isDownloadingSync = false;
  }

  return {
    loadCompanies,
    loadDetail,
    openDetail,
    closeDetail,
    handleDecision,
    handleDownloadDocument,
    dispose,
  };
}
