'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { EmployerType, type CompanyDto, type CompanyProfileResponseDto, type CreateCompanyRequestDto } from '@campusjob/contracts';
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
import { Building2, ImagePlus, Trash2, Upload, ZoomIn } from 'lucide-react';
import { resolveCompanyLogoUrl, uploadCompanyLogo } from '@/lib/m03-api';

type CompanyForm = Pick<
  CreateCompanyRequestDto,
  'name' | 'employerType' | 'taxId' | 'legalName' | 'representativeName' | 'website' | 'logoUrl' | 'industry' | 'companySize' | 'email' | 'phone' | 'address' | 'description'
>;
const emptyForm: CompanyForm = {
  name: '', employerType: EmployerType.COMPANY, taxId: '', legalName: '', representativeName: '', website: '', logoUrl: '', industry: '',
  companySize: '', email: '', phone: '', address: '', description: '',
};
const labels: Record<string, string> = {
  UNVERIFIED: 'Chưa xác thực', PENDING_REVIEW: 'Đang chờ duyệt', VERIFIED: 'Đã xác thực', REJECTED: 'Bị từ chối',
};
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

async function optimizeLogo(file: File, scale = 1): Promise<string> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Không thể xử lý ảnh logo trên thiết bị này.');
    const fitScale = Math.min(512 / image.naturalWidth, 512 / image.naturalHeight);
    const width = Math.round(image.naturalWidth * fitScale * scale);
    const height = Math.round(image.naturalHeight * fitScale * scale);
    context.drawImage(image, Math.round((512 - width) / 2), Math.round((512 - height) / 2), width, height);
    return canvas.toDataURL('image/webp', 0.84);
  } finally {
    URL.revokeObjectURL(source);
  }
}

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
  const [processingLogo, setProcessingLogo] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoScale, setLogoScale] = useState(1);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const logoProcessSeqRef = useRef(0);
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
        employerType: result.company.employerType,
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
        const pendingType = window.localStorage.getItem('campusjob.pendingEmployerType') as EmployerType | null;
        setForm({ ...emptyForm, employerType: pendingType && Object.values(EmployerType).includes(pendingType) ? pendingType : EmployerType.COMPANY });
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

  async function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Logo chỉ hỗ trợ ảnh PNG, JPG hoặc WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError('Ảnh logo đầu vào tối đa 5 MB.');
      event.target.value = '';
      return;
    }
    const seq = ++logoProcessSeqRef.current;
    setLogoFile(file);
    setLogoScale(1);
    setProcessingLogo(true);
    try {
      const logoUrl = await optimizeLogo(file, 1);
      if (seq === logoProcessSeqRef.current) setForm((current) => ({ ...current, logoUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý ảnh logo.');
    } finally {
      if (seq === logoProcessSeqRef.current) setProcessingLogo(false);
      event.target.value = '';
    }
  }

  async function updateLogoScale(value: number) {
    setLogoScale(value);
    if (!logoFile) return;
    const seq = ++logoProcessSeqRef.current;
    setProcessingLogo(true);
    try {
      const logoUrl = await optimizeLogo(logoFile, value);
      if (seq === logoProcessSeqRef.current) setForm((current) => ({ ...current, logoUrl }));
    } catch (err) {
      if (seq === logoProcessSeqRef.current) setError(err instanceof Error ? err.message : 'Không thể cập nhật khung logo.');
    } finally {
      if (seq === logoProcessSeqRef.current) setProcessingLogo(false);
    }
  }

  function removeLogo() {
    logoProcessSeqRef.current += 1;
    setLogoFile(null);
    setLogoScale(1);
    setProcessingLogo(false);
    setForm((current) => ({ ...current, logoUrl: '' }));
    if (logoInputRef.current) logoInputRef.current.value = '';
    setError('');
    setNotice('');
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
    const employerType = form.employerType ?? EmployerType.COMPANY;
    if (!form.name.trim() || (!company && employerType === EmployerType.COMPANY && !form.taxId?.trim())) {
      setError(employerType === EmployerType.COMPANY ? 'Vui lòng nhập tên doanh nghiệp và mã số thuế.' : 'Vui lòng nhập tên người tuyển dụng/hộ kinh doanh.');
      return;
    }
    if (!company && employerType !== EmployerType.COMPANY && !form.phone?.trim()) {
      setError('Hồ sơ cá nhân và hộ kinh doanh cần số điện thoại liên hệ.');
      return;
    }
    setSaving(true);
    try {
      const { taxId, ...raw } = form;
      const editable = Object.fromEntries(
        Object.entries(raw).map(([key, value]) => [key, value?.trim() || null]),
      );
      let logoUrl = form.logoUrl;
      if (logoUrl?.startsWith('data:image/')) {
        const response = await fetch(logoUrl);
        const blob = await response.blob();
        const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
        logoUrl = await uploadCompanyLogo(new File([blob], `company-logo.${extension}`, { type: blob.type || 'image/png' }));
      }
      const result = await apiClient<CompanyProfileResponseDto>(
        company ? '/companies/profile' : '/companies',
        {
          method: company ? 'PATCH' : 'POST',
          body: JSON.stringify(company ? { ...editable, logoUrl } : { ...editable, taxId, logoUrl }),
        },
      );
      setCompany(result.company);
      const next = Object.fromEntries(Object.keys(emptyForm).map(key => [key, result.company[key as keyof CompanyDto] ?? ''])) as CompanyForm;
      setSavedForm(next);
      setForm(next);
      if (!company && result.company.employerType === EmployerType.COMPANY) void loadHistory(result.company.id);
      if (!company) window.localStorage.removeItem('campusjob.pendingEmployerType');
      setNotice(result.company.employerType === EmployerType.COMPANY ? 'Đã lưu hồ sơ doanh nghiệp.' : 'Đã tạo hồ sơ tuyển dụng. Tin đăng sẽ được kiểm duyệt trước khi hiển thị.');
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

  const resolvedLogoUrl = resolveCompanyLogoUrl(form.logoUrl);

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
        <div role="status" aria-label="Đang tải hồ sơ doanh nghiệp" className="animate-pulse space-y-4 motion-reduce:animate-none"><div className="h-24 rounded-xl bg-secondary" /><div className="grid gap-4 xl:grid-cols-[2fr_1fr]"><div className="h-[520px] rounded-xl bg-secondary" /><div className="h-64 rounded-xl bg-secondary" /></div></div>
      ) : (
        <>
        <Card className="overflow-hidden border-primary/15 bg-gradient-to-r from-primary/10 via-card to-card">
          <CardContent className="flex flex-wrap items-center gap-4 p-5 sm:p-6">
            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-background text-primary shadow-sm">
              {resolvedLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- logoUrl may be a user-uploaded data URL.
                <img src={resolvedLogoUrl} alt="Logo doanh nghiệp" className="size-full object-contain" />
              ) : <Building2 aria-hidden="true" className="size-8" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Không gian doanh nghiệp</p>
              <h2 className="mt-1 truncate text-xl font-bold tracking-tight text-foreground" title={form.name || undefined}>{form.name || 'Thiết lập hồ sơ doanh nghiệp'}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Hoàn thiện thông tin công khai và trạng thái xác minh để xây dựng niềm tin với ứng viên.</p>
            </div>
            {company && <Badge variant={company.verificationStatus === 'VERIFIED' ? 'success' : company.verificationStatus === 'REJECTED' ? 'destructive' : 'secondary'}>{labels[company.verificationStatus] ?? company.verificationStatus}</Badge>}
          </CardContent>
        </Card>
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
                {!company && <label className="block space-y-1.5 text-sm font-medium text-foreground sm:col-span-2">
                  <span>Loại hồ sơ tuyển dụng</span>
                  <select value={form.employerType ?? EmployerType.COMPANY} onChange={(event) => setForm((current) => ({ ...current, employerType: event.target.value as EmployerType }))} className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <option value={EmployerType.INDIVIDUAL}>Cá nhân tuyển dụng</option>
                    <option value={EmployerType.HOUSEHOLD_BUSINESS}>Hộ kinh doanh</option>
                    <option value={EmployerType.SMALL_BUSINESS}>Cơ sở / doanh nghiệp nhỏ</option>
                    <option value={EmployerType.COMPANY}>Doanh nghiệp</option>
                  </select>
                  <span className="block text-xs font-normal text-muted-foreground">Cá nhân, hộ kinh doanh và cơ sở nhỏ không cần mã số thuế doanh nghiệp. Tin vẫn phải qua kiểm duyệt nội dung.</span>
                </label>}
                {field('name', form.employerType === EmployerType.INDIVIDUAL ? 'Tên hiển thị người tuyển dụng' : form.employerType === EmployerType.HOUSEHOLD_BUSINESS ? 'Tên hộ kinh doanh' : form.employerType === EmployerType.SMALL_BUSINESS ? 'Tên cơ sở / doanh nghiệp nhỏ' : 'Tên công ty', 'text', true)}
                {(form.employerType ?? EmployerType.COMPANY) === EmployerType.COMPANY && field('taxId', 'Mã số thuế', 'text', !company)}
                {form.employerType === EmployerType.COMPANY && <>{field('legalName', 'Tên pháp lý')}{field('representativeName', 'Người đại diện')}</>}
                {field('website', 'Website', 'url')}
                <section aria-labelledby="company-logo-label" className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4 sm:col-span-2 sm:p-5">
                  <div>
                    <h3 id="company-logo-label" className="text-sm font-semibold text-foreground">Logo doanh nghiệp</h3>
                    <p className="mt-1 text-xs text-muted-foreground">PNG, JPG hoặc WebP · tối đa 5 MB. Logo được lưu ở khung vuông 512 × 512.</p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                    <div className="space-y-3">
                      <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Chọn logo doanh nghiệp" disabled={saving || uploading || processingLogo} onChange={handleLogoChange} className="sr-only" />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" variant="outline" disabled={saving || uploading || processingLogo} onClick={() => logoInputRef.current?.click()}>
                          <Upload aria-hidden="true" className="size-4" />{form.logoUrl ? 'Thay ảnh logo' : 'Tải ảnh logo'}
                        </Button>
                        {form.logoUrl && <Button type="button" variant="soft-destructive" disabled={saving || uploading} onClick={removeLogo}><Trash2 aria-hidden="true" className="size-4" />Xoá ảnh</Button>}
                      </div>
                      {logoFile && <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm">
                        <ImagePlus aria-hidden="true" className="size-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 truncate font-medium" title={logoFile.name}>{logoFile.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{(logoFile.size / (1024 * 1024)).toFixed(2)} MB</span>
                      </div>}
                      {logoFile && <label className="block space-y-1.5 text-sm font-medium text-foreground">
                        <span className="flex items-center gap-2"><ZoomIn aria-hidden="true" className="size-4 text-primary" />Phóng to ảnh trong khung <span className="ml-auto tabular-nums text-muted-foreground">{Math.round(logoScale * 100)}%</span></span>
                        <input aria-label="Điều chỉnh kích thước logo trong khung xem trước" type="range" min="0.7" max="1.5" step="0.01" value={logoScale} disabled={saving || uploading} onChange={(event) => void updateLogoScale(Number(event.target.value))} className="h-2 w-full cursor-pointer accent-primary" />
                        <span className="flex justify-between text-xs font-normal text-muted-foreground"><span>Vừa khung</span><span>Phóng to / cắt viền</span></span>
                      </label>}
                      <Input label="Hoặc nhập URL logo" type="url" placeholder="https://example.com/logo.png" value={form.logoUrl?.startsWith('data:image/') || form.logoUrl?.startsWith('campusjob-fileasset:') ? '' : form.logoUrl ?? ''} disabled={saving || uploading || processingLogo} onChange={(event) => {
                        logoProcessSeqRef.current += 1;
                        setLogoFile(null);
                        setLogoScale(1);
                        setProcessingLogo(false);
                        setForm((current) => ({ ...current, logoUrl: event.target.value }));
                      }} />
                      {processingLogo && <p role="status" className="text-xs font-medium text-primary"><ImagePlus aria-hidden="true" className="mr-1 inline size-3.5" />Đang cập nhật bản xem trước…</p>}
                    </div>
                    <div className="rounded-xl border border-border bg-background p-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Xem trước trực tiếp</p>
                      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/50">
                        {resolvedLogoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- URL logo có thể là data URL vừa xử lý trên trình duyệt.
                          <img src={resolvedLogoUrl} alt={`Xem trước logo ${form.name || 'doanh nghiệp'}`} className="size-full object-contain" />
                        ) : <div className="flex flex-col items-center gap-2 text-muted-foreground"><Building2 aria-hidden="true" className="size-9" /><span className="text-xs">Chưa có logo</span></div>}
                      </div>
                      <p className="mt-2 truncate text-center text-xs text-muted-foreground" title={form.name || undefined}>{form.name || 'Tên doanh nghiệp'}</p>
                    </div>
                  </div>
                </section>
                {field('industry', 'Lĩnh vực hoạt động')}
                {form.employerType === EmployerType.COMPANY && field('companySize', 'Quy mô')}
                {field('email', 'Email liên hệ', 'email')}
                {field('phone', 'Số điện thoại')}
                {field('address', form.employerType === EmployerType.COMPANY ? 'Địa chỉ trụ sở' : 'Địa điểm làm việc chính')}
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

          {company && company.employerType === EmployerType.COMPANY && (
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
          {company && company.employerType !== EmployerType.COMPANY && <Card className="h-fit border-primary/15 bg-primary/5"><CardHeader><CardTitle>Hồ sơ tuyển dụng linh hoạt</CardTitle></CardHeader><CardContent className="space-y-2 text-sm text-muted-foreground"><p>Hồ sơ {company.employerType === EmployerType.INDIVIDUAL ? 'cá nhân' : company.employerType === EmployerType.HOUSEHOLD_BUSINESS ? 'hộ kinh doanh' : 'cơ sở nhỏ'} không cần mã số thuế doanh nghiệp hoặc bộ giấy tờ pháp lý của công ty.</p><p>Tin tuyển dụng vẫn được kiểm duyệt trước khi hiển thị. Hãy giữ số điện thoại và địa điểm làm việc chính xác để ứng viên liên hệ an toàn.</p></CardContent></Card>}
        </div>
        </>
      )}
    </div>
  );
}
