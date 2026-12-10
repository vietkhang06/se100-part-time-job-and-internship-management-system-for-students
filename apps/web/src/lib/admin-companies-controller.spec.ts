import { CompanyVerificationStatus } from '@campusjob/contracts';
import type { AdminCompanyDetail, AdminCompanyListItem, AdminCompanyListResponse } from './admin-companies-api';
import {
  createAdminCompaniesController,
  createInitialAdminCompaniesState,
  type AdminCompaniesDeps,
  type AdminCompaniesState,
} from './admin-companies-controller';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeCompany(id: string, status = CompanyVerificationStatus.PENDING_REVIEW): AdminCompanyListItem {
  return {
    id,
    name: `Company ${id}`,
    legalName: `Legal ${id}`,
    representativeName: 'Rep',
    taxId: `TAX-${id}`,
    industry: 'IT',
    companySize: '10-50',
    email: `${id}@example.com`,
    phone: '0900000000',
    address: 'HCM',
    verificationStatus: status,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    verifications: [],
  };
}

function makeDetail(id: string, status = CompanyVerificationStatus.PENDING_REVIEW): AdminCompanyDetail {
  return {
    ...makeCompany(id, status),
    website: null,
    description: null,
    logoUrl: null,
    branches: [],
  };
}

function setup(overrides: Partial<AdminCompaniesDeps> = {}) {
  let state = createInitialAdminCompaniesState();
  const setState = (updater: (prev: AdminCompaniesState) => AdminCompaniesState) => {
    state = updater(state);
  };
  const deps: AdminCompaniesDeps = {
    listAdminCompanies: jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, totalPages: 1 }),
    getAdminCompanyDetail: jest.fn().mockResolvedValue({ company: makeDetail('comp-1') }),
    updateCompanyVerificationStatus: jest.fn().mockResolvedValue({}),
    downloadCompanyDocument: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const controller = createAdminCompaniesController(deps, () => state, setState);
  return { controller, deps, getState: () => state, setState };
}

describe('W-M05-04 — Admin Companies Controller (P1 & P2 Regression)', () => {
  it('P1-1: ignores stale detail response when switching A -> B and A resolves after B', async () => {
    const defA = deferred<{ company: AdminCompanyDetail }>();
    const defB = deferred<{ company: AdminCompanyDetail }>();
    const getAdminCompanyDetail = jest.fn((id: string) => (id === 'A' ? defA.promise : defB.promise));
    const { controller, getState } = setup({ getAdminCompanyDetail });

    controller.openDetail('A');
    controller.openDetail('B');

    defB.resolve({ company: makeDetail('B') });
    await Promise.resolve();
    expect(getState().detail?.id).toBe('B');

    defA.resolve({ company: makeDetail('A') });
    await Promise.resolve();
    expect(getState().selectedId).toBe('B');
    expect(getState().detail?.id).toBe('B');
  });

  it('P1-2: ignores stale detail response after modal is closed', async () => {
    const defA = deferred<{ company: AdminCompanyDetail }>();
    const { controller, getState } = setup({
      getAdminCompanyDetail: jest.fn().mockReturnValue(defA.promise),
    });

    controller.openDetail('A');
    controller.closeDetail();

    defA.resolve({ company: makeDetail('A') });
    await Promise.resolve();

    expect(getState().selectedId).toBeNull();
    expect(getState().detail).toBeNull();
  });

  it('P1-3: blocks handleDecision when detail.id does not match selectedId', async () => {
    const { controller, deps, getState, setState } = setup();
    setState((prev) => ({
      ...prev,
      selectedId: 'B',
      detail: makeDetail('A'),
    }));

    await controller.handleDecision(CompanyVerificationStatus.VERIFIED);

    expect(deps.updateCompanyVerificationStatus).not.toHaveBeenCalled();
    expect(getState().actionError).toContain('không khớp');
  });

  it('P1-4: prevents double submit when handleDecision is invoked twice synchronously', async () => {
    const defMut = deferred<unknown>();
    const updateCompanyVerificationStatus = jest.fn().mockReturnValue(defMut.promise);
    const { controller, setState } = setup({ updateCompanyVerificationStatus });

    setState((prev) => ({
      ...prev,
      selectedId: 'A',
      detail: makeDetail('A'),
      detailSynced: true,
    }));

    const p1 = controller.handleDecision(CompanyVerificationStatus.VERIFIED);
    const p2 = controller.handleDecision(CompanyVerificationStatus.VERIFIED);

    expect(updateCompanyVerificationStatus).toHaveBeenCalledTimes(1);

    defMut.resolve({});
    await Promise.all([p1, p2]);
  });

  it('P1-5: does not overwrite company B state when company A mutation resolves after switching to B', async () => {
    const defMutA = deferred<unknown>();
    const { controller, deps, getState, setState } = setup({
      updateCompanyVerificationStatus: jest.fn().mockReturnValue(defMutA.promise),
      getAdminCompanyDetail: jest.fn().mockResolvedValue({ company: makeDetail('B') }),
    });

    setState((prev) => ({
      ...prev,
      selectedId: 'A',
      detail: makeDetail('A'),
      detailSynced: true,
    }));

    const mutPromise = controller.handleDecision(CompanyVerificationStatus.VERIFIED);
    controller.openDetail('B');
    await Promise.resolve();

    defMutA.resolve({});
    await mutPromise;

    expect(getState().selectedId).toBe('B');
    expect(getState().actionSuccess).toBeNull();
    expect(deps.listAdminCompanies).toHaveBeenCalled();
  });

  it('P2-1: ignores stale list response when filter changes rapidly out of order', async () => {
    const def1 = deferred<AdminCompanyListResponse>();
    const def2 = deferred<AdminCompanyListResponse>();
    const listAdminCompanies = jest
      .fn()
      .mockReturnValueOnce(def1.promise)
      .mockReturnValueOnce(def2.promise);

    const { controller, getState } = setup({ listAdminCompanies });

    const p1 = controller.loadCompanies({ page: 1, statusFilter: CompanyVerificationStatus.PENDING_REVIEW });
    const p2 = controller.loadCompanies({ page: 1, statusFilter: CompanyVerificationStatus.VERIFIED });

    def2.resolve({ items: [makeCompany('verified-1', CompanyVerificationStatus.VERIFIED)], total: 1, page: 1, limit: 20, totalPages: 1 });
    await p2;

    def1.resolve({ items: [makeCompany('pending-1', CompanyVerificationStatus.PENDING_REVIEW)], total: 1, page: 1, limit: 20, totalPages: 1 });
    await p1;

    expect(getState().items).toHaveLength(1);
    expect(getState().items[0].id).toBe('verified-1');
  });

  it('P2-2: clamps to previous valid page when page 2 becomes empty after approving 21st company', async () => {
    const listAdminCompanies = jest
      .fn()
      .mockResolvedValueOnce({ items: [], total: 20, page: 2, limit: 20, totalPages: 1 })
      .mockResolvedValueOnce({
        items: [makeCompany('comp-20')],
        total: 20,
        page: 1,
        limit: 20,
        totalPages: 1,
      });

    const { controller, getState } = setup({ listAdminCompanies });

    await controller.loadCompanies({ page: 2 });

    expect(listAdminCompanies).toHaveBeenNthCalledWith(1, expect.objectContaining({ page: 2 }));
    expect(listAdminCompanies).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 1 }));
    expect(getState().page).toBe(1);
    expect(getState().items).toHaveLength(1);
    expect(getState().items[0].id).toBe('comp-20');
  });

  it('P2-3: rejects empty/whitespace rejectionReason without calling API', async () => {
    const { controller, deps, getState, setState } = setup();
    setState((prev) => ({
      ...prev,
      selectedId: 'A',
      detail: makeDetail('A'),
      detailSynced: true,
      rejectionReason: '   ',
    }));

    await controller.handleDecision(CompanyVerificationStatus.REJECTED);

    expect(deps.updateCompanyVerificationStatus).not.toHaveBeenCalled();
    expect(getState().actionError).toContain('lý do từ chối');
  });

  it('P1-6: ignores pending detail and list responses after dispose() (unmount)', async () => {
    const defList = deferred<AdminCompanyListResponse>();
    const defDetail = deferred<{ company: AdminCompanyDetail }>();
    const { controller, getState } = setup({
      listAdminCompanies: jest.fn().mockReturnValue(defList.promise),
      getAdminCompanyDetail: jest.fn().mockReturnValue(defDetail.promise),
    });

    const listPromise = controller.loadCompanies({ page: 1 });
    controller.openDetail('A');
    controller.dispose();

    defList.resolve({ items: [makeCompany('A')], total: 1, page: 1, limit: 20, totalPages: 1 });
    defDetail.resolve({ company: makeDetail('A') });
    await Promise.all([listPromise, Promise.resolve()]);

    expect(getState().items).toHaveLength(0);
    expect(getState().detail).toBeNull();
  });

  it('P1-7: ignores stale detail error when request A rejects after B succeeds', async () => {
    const defA = deferred<{ company: AdminCompanyDetail }>();
    const defB = deferred<{ company: AdminCompanyDetail }>();
    const getAdminCompanyDetail = jest.fn((id: string) => (id === 'A' ? defA.promise : defB.promise));
    const { controller, getState } = setup({ getAdminCompanyDetail });

    controller.openDetail('A');
    controller.openDetail('B');

    defB.resolve({ company: makeDetail('B') });
    await Promise.resolve();

    defA.reject(new Error('Network error A'));
    await Promise.resolve();

    expect(getState().detail?.id).toBe('B');
    expect(getState().detailError).toBeNull();
    expect(getState().isDetailLoading).toBe(false);
  });

  it('P1-8: ignores stale response when closing and reopening the same company ID', async () => {
    const def1 = deferred<{ company: AdminCompanyDetail }>();
    const def2 = deferred<{ company: AdminCompanyDetail }>();
    const getAdminCompanyDetail = jest
      .fn()
      .mockReturnValueOnce(def1.promise)
      .mockReturnValueOnce(def2.promise);
    const { controller, getState } = setup({ getAdminCompanyDetail });

    controller.openDetail('A');
    controller.closeDetail();
    controller.openDetail('A');

    def2.resolve({ company: { ...makeDetail('A'), name: 'Fresh A' } });
    await Promise.resolve();
    expect(getState().detail?.name).toBe('Fresh A');

    def1.resolve({ company: { ...makeDetail('A'), name: 'Stale A' } });
    await Promise.resolve();
    expect(getState().detail?.name).toBe('Fresh A');
  });

  it('P2-4: refreshes list with active statusFilter and keyword after mutation', async () => {
    const listAdminCompanies = jest
      .fn()
      .mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, totalPages: 1 });
    const { controller, setState } = setup({ listAdminCompanies });

    setState((prev) => ({
      ...prev,
      selectedId: 'A',
      detail: makeDetail('A'),
      detailSynced: true,
      statusFilter: CompanyVerificationStatus.PENDING_REVIEW,
      keyword: 'ACME',
      page: 1,
    }));

    await controller.handleDecision(CompanyVerificationStatus.VERIFIED);

    expect(listAdminCompanies).toHaveBeenCalledWith({
      status: CompanyVerificationStatus.PENDING_REVIEW,
      keyword: 'ACME',
      page: 1,
      limit: 20,
    });
  });

  it('StrictMode lifecycle: setup -> cleanup (dispose) -> setup creates a fresh controller and ignores disposed controller', async () => {
    const def1 = deferred<AdminCompanyListResponse>();
    const def2 = deferred<AdminCompanyListResponse>();
    const listAdminCompanies = jest
      .fn()
      .mockReturnValueOnce(def1.promise)
      .mockReturnValueOnce(def2.promise);

    let state = createInitialAdminCompaniesState();
    const setState = (updater: (prev: AdminCompaniesState) => AdminCompaniesState) => {
      state = updater(state);
    };
    const deps: AdminCompaniesDeps = {
      listAdminCompanies,
      getAdminCompanyDetail: jest.fn(),
      updateCompanyVerificationStatus: jest.fn(),
      downloadCompanyDocument: jest.fn(),
    };

    const controller1 = createAdminCompaniesController(deps, () => state, setState);
    const p1 = controller1.loadCompanies({ page: 1 });
    controller1.dispose();

    const controller2 = createAdminCompaniesController(deps, () => state, setState);
    const p2 = controller2.loadCompanies({ page: 1 });

    def2.resolve({ items: [makeCompany('fresh-1')], total: 1, page: 1, limit: 20, totalPages: 1 });
    await p2;

    def1.resolve({ items: [makeCompany('stale-1')], total: 1, page: 1, limit: 20, totalPages: 1 });
    await p1;

    expect(state.isLoading).toBe(false);
    expect(state.items).toHaveLength(1);
    expect(state.items[0].id).toBe('fresh-1');
  });

  it('P2-01: preserves actionSuccess, sets mutationWarning, blocks second PATCH on reload failure, and retries GET only', async () => {
    const getAdminCompanyDetail = jest
      .fn()
      .mockRejectedValueOnce(new Error('Reload failed'))
      .mockResolvedValueOnce({ company: makeDetail('A', CompanyVerificationStatus.VERIFIED) });
    const updateCompanyVerificationStatus = jest.fn().mockResolvedValue({});
    const { controller, getState, setState } = setup({
      getAdminCompanyDetail,
      updateCompanyVerificationStatus,
    });

    setState((prev) => ({
      ...prev,
      selectedId: 'A',
      detail: makeDetail('A', CompanyVerificationStatus.PENDING_REVIEW),
      detailSynced: true,
    }));

    await controller.handleDecision(CompanyVerificationStatus.VERIFIED);

    expect(updateCompanyVerificationStatus).toHaveBeenCalledTimes(1);
    expect(getState().actionSuccess).toContain('Đã duyệt');
    expect(getState().mutationWarning).toContain('chưa thể đồng bộ');
    expect(getState().detailSynced).toBe(false);
    expect(getState().detail?.verificationStatus).toBe(CompanyVerificationStatus.VERIFIED);

    // Attempting another decision while unsynced must not call PATCH
    await controller.handleDecision(CompanyVerificationStatus.VERIFIED);
    expect(updateCompanyVerificationStatus).toHaveBeenCalledTimes(1);

    // Retry GET detail succeeds without calling PATCH
    await controller.loadDetail('A');
    expect(updateCompanyVerificationStatus).toHaveBeenCalledTimes(1);
    expect(getState().detailSynced).toBe(true);
    expect(getState().mutationWarning).toBeNull();
  });

  it('P2-02: enforces single-flight download and isolates stale download errors across modal reopen', async () => {
    const defDoc1 = deferred<void>();
    const downloadCompanyDocument = jest.fn().mockReturnValueOnce(defDoc1.promise);
    const { controller, getState, setState } = setup({ downloadCompanyDocument });

    setState((prev) => ({
      ...prev,
      selectedId: 'A',
      detail: makeDetail('A'),
      detailSynced: true,
    }));

    const p1 = controller.handleDownloadDocument('doc-1', 'a.pdf');
    // Duplicate click on doc-1 and request for doc-2 while doc-1 is pending must be ignored
    const p2 = controller.handleDownloadDocument('doc-1', 'a.pdf');
    const p3 = controller.handleDownloadDocument('doc-2', 'b.pdf');

    expect(downloadCompanyDocument).toHaveBeenCalledTimes(1);
    expect(getState().openingDocId).toBe('doc-1');

    // Close and reopen same company A before doc-1 rejects
    controller.closeDetail();
    controller.openDetail('A');

    defDoc1.reject(new Error('Old download failed'));
    await Promise.all([p1, p2, p3]);

    expect(getState().docError).toBeNull();
    expect(getState().openingDocId).toBeNull();
  });
});
