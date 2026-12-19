'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { CompanyDto, CompanyProfileResponseDto, CreateCompanyRequestDto } from '@campusjob/contracts';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

type CompanyForm = Pick<
  CreateCompanyRequestDto,
  'name' | 'taxId' | 'legalName' | 'representativeName' | 'website' | 'logoUrl' | 'industry' | 'companySize' | 'email' | 'phone' | 'address' | 'description'
>;
const emptyForm: CompanyForm = {
  name: '', taxId: '', legalName: '', representativeName: '', website: '', logoUrl: '', industry: '',
  companySize: '', email: '', phone: '', address: '', description: '',
};
const labels: Record<string, string> = {
  UNVERIFIED: 'Chưa xác thực', PENDING_REVIEW: 'Đang chờ duyệt', VERIFIED: 'Đã xác thực', REJECTED: 'Bị từ chối',
};
const MAX_PDF_BYTES = 5 * 1024 * 1024;

interface VerificationRecord {
  id: string;
  status: string;
  rejectionReason?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  documents: { id: string }[];
}

type HistoryStatus = 'idle' | 'loading' | 'success' | 'error';

export default function EmployerCompanyPage() {
  const { isLoading: authLoading } = useAuth();
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [history, setHistory] = useState<VerificationRecord[]>([]);
  const [historyStatus, setHistoryStatus] = useState<HistoryStatus>('idle');
  const [historyError, setHistoryError] = useState('');
  const [historyCompanyId, setHistoryCompanyId] = useState<string | null>(null);
  const [form, setForm] = useState<CompanyForm>(emptyForm);
  const [savedForm, setSavedForm] = useState<CompanyForm>(emptyForm);
  const normalized = (value: CompanyForm) => JSON.stringify(Object.entries(value).filter(([key]) => key !== 'taxId').map(([key, item]) => [key, item?.trim() || '']));
  const dirty = normalized(form) !== normalized(savedForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const historySeqRef = useRef(0);
  const historyCompanyIdRef = useRef<string | null>(null);
  historyCompanyIdRef.current = historyCompanyId;

  const loadHistory = useCallback(async (companyId: string) => {
    const seq = ++historySeqRef.current;
    if (historyCompanyIdRef.current !== companyId) {
      setHistory([]);
      setHistoryCompanyId(null);
    }
    setHistoryStatus('loading');
    setHistoryError('');
    try {
      const hist = await apiClient<{ verifications?: VerificationRecord[]; data?: VerificationRecord[] }>(
        '/companies/verification-history',
      );
      if (seq !== historySeqRef.current) return;
      setHistory(hist.verifications ?? hist.data ?? []);
      setHistoryCompanyId(companyId);
      setHistoryStatus('success');
    } catch (err) {
      if (seq !== historySeqRef.current) return;
      setHistoryStatus('error');
      setHistoryError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Không tải được lịch sử xác minh.',
      );
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiClient<CompanyProfileResponseDto>('/companies/profile');
      setCompany(result.company);
      setSavedForm(Object.fromEntries(Object.keys(emptyForm).map(key => [key, result.company[key as keyof CompanyDto] ?? ''])) as CompanyForm);
      setForm({
        name: result.company.name,
        taxId: result.company.taxId,
        legalName: result.company.legalName ?? '',
        representativeName: result.company.representativeName ?? '',
        website: result.company.website ?? '',
        logoUrl: result.company.logoUrl ?? '',
        industry: result.company.industry ?? '',
        companySize: result.company.companySize ?? '',
        email: result.company.email ?? '',
        phone: result.company.phone ?? '',
        address: result.company.address ?? '',
        description: result.company.description ?? '',
      });
      void loadHistory(result.company.id);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setCompany(null);
        setHistory([]);
        setHistoryCompanyId(null);
        setHistoryStatus('idle');
        setHistoryError('');
        setForm(emptyForm);
      } else {
        setError(err instanceof Error ? err.message : 'Không tải được hồ sơ doanh nghiệp.');
      }
    } finally {
      setLoading(false);
    }
  }, [loadHistory]);

  useEffect(() => {
    if (!authLoading) void load();
  }, [authLoading, load]);

  function field(key: keyof CompanyForm, label: string, type = 'text', required = false) {
    return (
      <Input
        key={key}
        label={label}
        type={type}
        required={required}
        value={form[key] ?? ''}
        disabled={saving || uploading || (key === 'taxId' && !!company)}
        onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
      />
    );
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError('');
    setNotice('');
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Chỉ chấp nhận tệp giấy tờ định dạng PDF.');
      event.target.value = '';
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError('Dung lượng tệp PDF tối đa là 5 MB.');
      event.target.value = '';
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  async function submitVerificationDocument() {
    if (!selectedFile || uploading) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const result = await apiClient<CompanyProfileResponseDto>('/verification/documents', { method: 'POST', body: formData });
      setCompany(result.company);
      setSelectedFile(null);
      await loadHistory(result.company.id);
      setNotice('Đã tải lên giấy tờ PDF và gửi hồ sơ xác minh.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải lên tài liệu xác minh.');
    } finally {
      setUploading(false);
    }
  }

  async function resubmitWithoutNewFile() {
    if (uploading) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const result = await apiClient<CompanyProfileResponseDto>('/companies/resubmit-verification', { method: 'POST', body: JSON.stringify({}) });
      setCompany(result.company);
      await loadHistory(result.company.id);
      setNotice('Đã gửi lại yêu cầu xác minh doanh nghiệp.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi lại yêu cầu xác minh.');
    } finally {
      setUploading(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploading || (company && !dirty)) return;
    setError('');
    setNotice('');
    if (!form.name.trim() || (!company && !form.taxId.trim())) {
      setError('Vui lòng nhập tên công ty và mã số thuế.');
      return;
    }
    setSaving(true);
    try {
      const { taxId, ...raw } = form;
      const editable = Object.fromEntries(
        Object.entries(raw).map(([key, value]) => [key, value?.trim() || null]),
      );
      const result = await apiClient<CompanyProfileResponseDto>(
        company ? '/companies/profile' : '/companies',
        {
          method: company ? 'PATCH' : 'POST',
          body: JSON.stringify(company ? editable : { ...editable, taxId }),
        },
      );
      setCompany(result.company);
      const next = Object.fromEntries(Object.keys(emptyForm).map(key => [key, result.company[key as keyof CompanyDto] ?? ''])) as CompanyForm;
      setSavedForm(next);
      setForm(next);
      if (!company) void loadHistory(result.company.id);
      setNotice('Đã lưu hồ sơ doanh nghiệp.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được hồ sơ.');
    } finally {
      setSaving(false);
    }
  }

  const scopedHistory = company && historyCompanyId === company.id ? history : [];
  const latestVerification = scopedHistory[0];
  const pendingWithoutDocuments =
    company?.verificationStatus === 'PENDING_REVIEW' &&
    historyStatus === 'success' &&
    latestVerification?.status === 'PENDING_REVIEW' &&
    latestVerification.documents.length === 0;
  const latestRejection = scopedHistory.find(
    (item) => item.status === 'REJECTED' && item.rejectionReason,
  )?.rejectionReason;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hồ sơ công ty"
      />
      {error && <ErrorState message={error} onRetry={load} />}
      {notice && (
        <Alert variant="success" title="Thành công">
          {notice}
        </Alert>
      )}
      {loading ? (
        <p role="status">Đang tải hồ sơ...</p>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>{company ? 'Thông tin doanh nghiệp' : 'Tạo hồ sơ doanh nghiệp'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                {company && (
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                    <span className="text-sm font-medium">Trạng thái xác thực:</span>
                    <Badge
                      variant={
                        company.verificationStatus === 'VERIFIED'
                          ? 'success'
                          : company.verificationStatus === 'REJECTED'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {labels[company.verificationStatus] ?? company.verificationStatus}
                    </Badge>
                  </div>
                )}
                {company?.verificationStatus === 'REJECTED' && latestRejection && (
                  <Alert className="sm:col-span-2" variant="destructive" title="Lý do từ chối gần nhất">
                    {latestRejection}
                  </Alert>
                )}
                {company?.verificationStatus === 'REJECTED' &&
                  !latestRejection &&
                  historyStatus === 'error' && (
                    <Alert className="sm:col-span-2" variant="warning" title="Chưa tải được lý do từ chối">
                      Không thể lấy lý do từ chối do lỗi tải lịch sử xác minh. Vui lòng thử lại bên dưới.
                    </Alert>
                  )}
                {field('name', 'Tên công ty', 'text', true)}
                {field('taxId', 'Mã số thuế')}
                {field('legalName', 'Tên pháp lý')}
                {field('representativeName', 'Người đại diện')}
                {field('website', 'Website', 'url')}
                {field('logoUrl', 'URL logo doanh nghiệp', 'url')}
                {field('industry', 'Lĩnh vực hoạt động')}
                {field('companySize', 'Quy mô')}
                {field('email', 'Email liên hệ', 'email')}
                {field('phone', 'Số điện thoại')}
                {field('address', 'Địa chỉ trụ sở')}
                <div className="sm:col-span-2">
                  <Textarea
                    label="Giới thiệu công ty"
                    value={form.description ?? ''}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, description: event.target.value }))
                    }
                  />
                </div>
                {(!company || dirty) && <Button type="submit" className="justify-self-start" disabled={saving || uploading || !form.name.trim()}>
                  {saving ? 'Đang lưu...' : company ? 'Lưu thay đổi' : 'Tạo hồ sơ'}
                </Button>}
                {company && dirty && <Button type="button" variant="outline" disabled={saving || uploading} onClick={() => setForm(savedForm)}>Hủy thay đổi</Button>}
              </form>
            </CardContent>
          </Card>

          {company && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>Xác minh doanh nghiệp & Lịch sử</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={historyStatus === 'loading'}
                  onClick={() => void loadHistory(company.id)}
                >
                  Tải lại lịch sử
                </Button>
              </CardHeader>
              <CardContent className="space-y-4 max-w-2xl">
                {(company.verificationStatus === 'UNVERIFIED' ||
                  company.verificationStatus === 'REJECTED' ||
                  pendingWithoutDocuments) && (
                  <div className="space-y-3 rounded-lg border border-border p-4">
                    <label className="block text-sm font-medium text-foreground">
                      Tải lên giấy tờ pháp lý (PDF tối đa 5 MB)
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={handleFileChange}
                        disabled={uploading}
                        className="mt-2 block w-full text-sm text-muted-foreground"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        disabled={!selectedFile || uploading}
                        isLoading={uploading}
                        onClick={() => void submitVerificationDocument()}
                      >
                        Tải lên & gửi xác minh
                      </Button>
                      {company.verificationStatus === 'REJECTED' && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={uploading}
                          onClick={() => void resubmitWithoutNewFile()}
                        >
                          Gửi lại bằng hồ sơ hiện có
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {historyStatus === 'loading' && scopedHistory.length === 0 && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Đang tải lịch sử xác minh...
                  </p>
                )}

                {historyStatus === 'error' && (
                  <Alert variant="destructive" title="Không tải được lịch sử xác minh">
                    <div className="space-y-2">
                      <p>{historyError}</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void loadHistory(company.id)}
                      >
                        Thử lại
                      </Button>
                    </div>
                  </Alert>
                )}

                {historyStatus === 'success' && scopedHistory.length === 0 && (
                  <p className="text-sm text-muted-foreground">Chưa có lịch sử gửi xác minh.</p>
                )}

                {scopedHistory.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-foreground">Lịch sử gửi xác minh</h3>
                    <ul className="space-y-2 text-sm">
                      {scopedHistory.map((item) => (
                        <li key={item.id} className="rounded-lg border border-border p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge
                              variant={
                                item.status === 'VERIFIED'
                                  ? 'success'
                                  : item.status === 'REJECTED'
                                    ? 'destructive'
                                    : 'secondary'
                              }
                            >
                              {labels[item.status] ?? item.status}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {new Date(item.submittedAt).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          {item.rejectionReason && (
                            <p className="mt-1 text-xs text-destructive">
                              Lý do: {item.rejectionReason}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
