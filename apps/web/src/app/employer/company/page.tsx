'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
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

type CompanyForm = Pick<CreateCompanyRequestDto, 'name' | 'taxId' | 'legalName' | 'representativeName' | 'website' | 'industry' | 'companySize' | 'email' | 'phone' | 'address' | 'description'>;
const emptyForm: CompanyForm = { name: '', taxId: '', legalName: '', representativeName: '', website: '', industry: '', companySize: '', email: '', phone: '', address: '', description: '' };
const labels: Record<string, string> = { UNVERIFIED: 'Chưa xác thực', PENDING_REVIEW: 'Đang chờ duyệt', VERIFIED: 'Đã xác thực', REJECTED: 'Bị từ chối' };
const MAX_PDF_BYTES = 5 * 1024 * 1024;

interface VerificationRecord {
  id: string;
  status: string;
  rejectionReason?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
}

export default function EmployerCompanyPage() {
  const { isLoading: authLoading } = useAuth();
  const [company, setCompany] = useState<CompanyDto | null>(null);
  const [history, setHistory] = useState<VerificationRecord[]>([]);
  const [form, setForm] = useState<CompanyForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await apiClient<CompanyProfileResponseDto>('/companies/profile');
      setCompany(result.company);
      setForm({ name: result.company.name, taxId: result.company.taxId,
        legalName: result.company.legalName ?? '', representativeName: result.company.representativeName ?? '',
        website: result.company.website ?? '', industry: result.company.industry ?? '',
        companySize: result.company.companySize ?? '', email: result.company.email ?? '',
        phone: result.company.phone ?? '', address: result.company.address ?? '',
        description: result.company.description ?? '' });
      try {
        const hist = await apiClient<{ verifications?: VerificationRecord[]; data?: VerificationRecord[] }>('/companies/verification-history');
        setHistory(hist.verifications ?? hist.data ?? []);
      } catch {
        setHistory([]);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) { setCompany(null); setHistory([]); setForm(emptyForm); }
      else setError(err instanceof Error ? err.message : 'Không tải được hồ sơ doanh nghiệp.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (!authLoading) void load(); }, [authLoading, load]);

  function field(key: keyof CompanyForm, label: string, type = 'text') {
    return <Input key={key} label={label} type={type} value={form[key] ?? ''}
      disabled={saving || uploading || (key === 'taxId' && !!company)}
      onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />;
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError(''); setNotice('');
    const file = event.target.files?.[0] ?? null;
    if (!file) { setSelectedFile(null); return; }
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
    setUploading(true); setError(''); setNotice('');
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      // POST /verification/documents tự gọi ResubmitCompanyVerificationUseCase ở backend, không gọi thêm /resubmit-verification.
      await apiClient('/verification/documents', { method: 'POST', body: formData });
      setSelectedFile(null);
      await load();
      setNotice('Đã tải lên giấy tờ PDF và gửi hồ sơ xác minh.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải lên tài liệu xác minh.');
    } finally { setUploading(false); }
  }

  async function resubmitWithoutNewFile() {
    if (uploading) return;
    setUploading(true); setError(''); setNotice('');
    try {
      await apiClient('/companies/resubmit-verification', { method: 'POST', body: JSON.stringify({}) });
      await load();
      setNotice('Đã gửi lại yêu cầu xác minh doanh nghiệp.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi lại yêu cầu xác minh.');
    } finally { setUploading(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    if (!form.name.trim() || (!company && !form.taxId.trim())) { setError('Vui lòng nhập tên công ty và mã số thuế.'); return; }
    setSaving(true);
    try {
      const { taxId, ...raw } = form;
      const editable = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, value?.trim() || null]));
      const result = await apiClient<CompanyProfileResponseDto>(company ? '/companies/profile' : '/companies', {
        method: company ? 'PATCH' : 'POST', body: JSON.stringify(company ? editable : { ...editable, taxId }),
      });
      setCompany(result.company); setNotice('Đã lưu hồ sơ doanh nghiệp.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Không lưu được hồ sơ.'); }
    finally { setSaving(false); }
  }

  const latestRejection = history.find((item) => item.status === 'REJECTED' && item.rejectionReason)?.rejectionReason;

  return <div className="space-y-6">
    <PageHeader title="Hồ sơ công ty" description="Quản lý thông tin pháp lý, tài liệu xác minh và liên hệ của doanh nghiệp." />
    {error && <ErrorState message={error} onRetry={load} />}
    {notice && <Alert variant="success" title="Thành công">{notice}</Alert>}
    {loading ? <p role="status">Đang tải hồ sơ...</p> : <div className="space-y-6">
      <Card><CardHeader><CardTitle>{company ? 'Thông tin doanh nghiệp' : 'Tạo hồ sơ doanh nghiệp'}</CardTitle></CardHeader>
        <CardContent><form onSubmit={save} className="space-y-4 max-w-2xl">
          {company && <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Trạng thái xác thực:</span>
            <Badge variant={company.verificationStatus === 'VERIFIED' ? 'success' : company.verificationStatus === 'REJECTED' ? 'destructive' : 'secondary'}>
              {labels[company.verificationStatus] ?? company.verificationStatus}
            </Badge>
          </div>}
          {company?.verificationStatus === 'REJECTED' && latestRejection && (
            <Alert variant="destructive" title="Lý do từ chối gần nhất">{latestRejection}</Alert>
          )}
          {field('name', 'Tên công ty')}{field('taxId', 'Mã số thuế')}
          {field('legalName', 'Tên pháp lý')}{field('representativeName', 'Người đại diện')}
          {field('website', 'Website', 'url')}{field('industry', 'Lĩnh vực hoạt động')}
          {field('companySize', 'Quy mô')}{field('email', 'Email liên hệ', 'email')}
          {field('phone', 'Số điện thoại')}{field('address', 'Địa chỉ trụ sở')}
          <Textarea label="Giới thiệu công ty" value={form.description ?? ''} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          <Button type="submit" disabled={saving || uploading}>{saving ? 'Đang lưu...' : company ? 'Lưu thay đổi' : 'Tạo hồ sơ'}</Button>
        </form></CardContent></Card>

      {company && <Card><CardHeader><CardTitle>Xác minh doanh nghiệp & Lịch sử</CardTitle></CardHeader>
        <CardContent className="space-y-4 max-w-2xl">
          {(company.verificationStatus === 'UNVERIFIED' || company.verificationStatus === 'REJECTED') && (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <label className="block text-sm font-medium text-foreground">
                Tải lên giấy tờ pháp lý (PDF tối đa 5 MB)
                <input type="file" accept=".pdf,application/pdf" onChange={handleFileChange} disabled={uploading} className="mt-2 block w-full text-sm text-muted-foreground" />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={!selectedFile || uploading} isLoading={uploading} onClick={() => void submitVerificationDocument()}>
                  Tải lên & gửi xác minh
                </Button>
                {company.verificationStatus === 'REJECTED' && (
                  <Button type="button" variant="outline" disabled={uploading} onClick={() => void resubmitWithoutNewFile()}>
                    Gửi lại bằng hồ sơ hiện có
                  </Button>
                )}
              </div>
            </div>
          )}
          {history.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Lịch sử gửi xác minh</h3>
              <ul className="space-y-2 text-sm">
                {history.map((item) => (
                  <li key={item.id} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={item.status === 'VERIFIED' ? 'success' : item.status === 'REJECTED' ? 'destructive' : 'secondary'}>
                        {labels[item.status] ?? item.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{new Date(item.submittedAt).toLocaleString('vi-VN')}</span>
                    </div>
                    {item.rejectionReason && <p className="mt-1 text-xs text-destructive">Lý do: {item.rejectionReason}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent></Card>}
    </div>}
  </div>;
}
