'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  CompanyBranchDto, CompanyBranchListResponseDto, CreateJobPostingRequestDto,
  JobPostingDto, JobPostingListResponseDto, JobPostingResponseDto,
} from '@campusjob/contracts';
import { JobType } from '@campusjob/contracts';
import Link from 'next/link';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

type JobForm = {
  maChiNhanh: string; tieuDe: string; moTa: string; nganhNghe: string;
  loaiCongViec: JobType; kyNangYeuCau: string; soLuongTuyen: string; mucLuongHienThi: string;
  lichLamViec: string; quyenLoi: string; hanNop: string;
};
const emptyForm: JobForm = {
  maChiNhanh: '', tieuDe: '', moTa: '', nganhNghe: '', loaiCongViec: JobType.PART_TIME,
  kyNangYeuCau: '', soLuongTuyen: '1', mucLuongHienThi: '', lichLamViec: '', quyenLoi: '', hanNop: '',
};
const statuses: Record<string, string> = {
  PENDING_APPROVAL: 'Chờ duyệt', OPEN: 'Đang tuyển', PAUSED: 'Tạm dừng', CLOSED: 'Đã đóng',
};

export default function EmployerJobsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [jobs, setJobs] = useState<JobPostingDto[]>([]);
  const [branches, setBranches] = useState<CompanyBranchDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<JobForm>(emptyForm);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [jobResult, branchResult] = await Promise.all([
        apiClient<JobPostingListResponseDto>('/employer/jobs?limit=100'),
        apiClient<CompanyBranchListResponseDto>('/companies/branches'),
      ]);
      setJobs(jobResult.jobs);
      setBranches(branchResult.data);
      setError('');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được tin tuyển dụng và chi nhánh.');
      return false;
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthenticated) void load();
    else if (!authLoading) setLoading(false);
  }, [authLoading, isAuthenticated, load]);

  function field(key: Exclude<keyof JobForm, 'loaiCongViec' | 'maChiNhanh' | 'moTa' | 'kyNangYeuCau' | 'quyenLoi' | 'lichLamViec'>, label: string, type = 'text') {
    return <Input key={key} label={label} type={type} min={type === 'number' ? 1 : undefined}
      value={form[key]} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />;
  }

  function edit(job: JobPostingDto) {
    setForm({ maChiNhanh: job.maChiNhanh, tieuDe: job.tieuDe, moTa: job.moTa,
      nganhNghe: job.nganhNghe, loaiCongViec: job.loaiCongViec, kyNangYeuCau: job.kyNangYeuCau.join(', '),
      soLuongTuyen: String(job.soLuongTuyen), mucLuongHienThi: job.mucLuongHienThi ?? '', lichLamViec: job.lichLamViec ?? '',
      quyenLoi: job.quyenLoi ?? '', hanNop: job.hanNop.slice(0, 10) });
    setEditingId(job.maTin); setOpen(true); setError(''); setNotice('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    const soLuongTuyen = Number(form.soLuongTuyen);
    if (!form.maChiNhanh || !form.tieuDe.trim() || form.moTa.trim().length < 10 ||
      !form.nganhNghe.trim() || !Number.isInteger(soLuongTuyen) || soLuongTuyen < 1 || !form.hanNop) {
      setError('Chọn chi nhánh, nhập tiêu đề, ngành nghề, mô tả tối thiểu 10 ký tự, số lượng và hạn nộp.'); return;
    }
    const hanNop = new Date(`${form.hanNop}T23:59:59`);
    if (Number.isNaN(hanNop.getTime()) || hanNop.getTime() <= Date.now()) {
      setError('Hạn nộp hồ sơ phải là ngày trong tương lai.'); return;
    }
    const duLieu: CreateJobPostingRequestDto = {
      maChiNhanh: form.maChiNhanh, tieuDe: form.tieuDe.trim(), moTa: form.moTa.trim(),
      nganhNghe: form.nganhNghe.trim(), loaiCongViec: form.loaiCongViec,
      kyNangYeuCau: form.kyNangYeuCau.split(',').map((skill) => skill.trim()).filter(Boolean), soLuongTuyen,
      mucLuongHienThi: form.mucLuongHienThi.trim() || null, lichLamViec: form.lichLamViec.trim() || null,
      quyenLoi: form.quyenLoi.trim() || null, hanNop: hanNop.toISOString(),
    };
    setBusy(true);
    try {
      await apiClient<JobPostingResponseDto>(editingId ? `/employer/jobs/${editingId}` : '/employer/jobs', {
        method: editingId ? 'PATCH' : 'POST', body: JSON.stringify(duLieu),
      });
      setOpen(false); setEditingId(null); setForm(emptyForm);
      if (await load()) setNotice('Đã lưu tin tuyển dụng. Tin cần được kiểm duyệt trước khi công khai.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Không lưu được tin tuyển dụng.'); }
    finally { setBusy(false); }
  }

  async function action(job: JobPostingDto, operation: 'submit' | 'pause' | 'resume' | 'close') {
    if (operation === 'close' && !window.confirm(`Đóng tin “${job.tieuDe}”?`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiClient(`/employer/jobs/${job.maTin}/${operation}`, { method: operation === 'submit' ? 'POST' : 'PATCH' });
      if (await load()) setNotice(operation === 'submit' ? 'Đã gửi tin để kiểm duyệt.' : 'Đã cập nhật trạng thái tin.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái tin.'); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6">
    <PageHeader title="Quản lý tin tuyển dụng" description="Tạo tin, gửi kiểm duyệt và theo dõi trạng thái tuyển dụng."
      action={<Button disabled={authLoading || !isAuthenticated || loading || branches.length === 0} onClick={() => {
        setForm({ ...emptyForm, maChiNhanh: branches[0]?.maChiNhanh ?? '' }); setEditingId(null); setOpen(true); setError('');
      }}>Tạo tin tuyển dụng</Button>} />
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!authLoading && !isAuthenticated && <p role="alert">Vui lòng đăng nhập bằng tài khoản nhà tuyển dụng.</p>}
    {!loading && isAuthenticated && branches.length === 0 && !error &&
      <p>Bạn cần tạo chi nhánh trước khi đăng tin. <Link className="text-primary underline" href="/employer/branches">Đi đến Chi nhánh</Link>.</p>}
    {open && <form onSubmit={save} className="space-y-4 rounded-lg border p-5 max-w-2xl">
      <h2 className="text-lg font-semibold">{editingId ? 'Sửa tin tuyển dụng' : 'Tạo tin tuyển dụng'}</h2>
      <Select label="Chi nhánh làm việc" value={form.maChiNhanh} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, maChiNhanh: event.target.value }))}
        options={branches.map((branch) => ({ label: `${branch.tenChiNhanh} — ${branch.thanhPho}`, value: branch.maChiNhanh }))} />
      {field('tieuDe', 'Tiêu đề')}
      <Textarea label="Mô tả công việc" value={form.moTa} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, moTa: event.target.value }))} />
      {field('nganhNghe', 'Ngành nghề')}
      <Select label="Loại hình" value={form.loaiCongViec} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, loaiCongViec: event.target.value as JobType }))}
        options={[{ value: JobType.PART_TIME, label: 'Bán thời gian' }, { value: JobType.INTERNSHIP, label: 'Thực tập' }, { value: JobType.FULL_TIME, label: 'Toàn thời gian' }]} />
      <Input label="Kỹ năng (phân cách bằng dấu phẩy)" value={form.kyNangYeuCau} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, kyNangYeuCau: event.target.value }))} />
      {field('soLuongTuyen', 'Số lượng tuyển', 'number')}{field('mucLuongHienThi', 'Mức lương / trợ cấp')}
      <Textarea label="Lịch làm việc" value={form.lichLamViec} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, lichLamViec: event.target.value }))} />
      <Textarea label="Quyền lợi" value={form.quyenLoi} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, quyenLoi: event.target.value }))} />
      {field('hanNop', 'Hạn nộp hồ sơ', 'date')}
      <div className="flex gap-3"><Button type="submit" disabled={busy}>Lưu tin</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Hủy</Button></div>
    </form>}
    {loading ? <p role="status">Đang tải tin tuyển dụng...</p> : !error && jobs.length === 0 ?
      <EmptyState title="Chưa có tin tuyển dụng nào" description="Tạo chi nhánh, sau đó đăng tin tuyển dụng đầu tiên." /> :
      <ul className="space-y-4">{jobs.map((job) => <li key={job.maTin} className="rounded-lg border p-5 space-y-2">
        <h2 className="font-semibold text-lg">{job.tieuDe}</h2>
        <p>{statuses[job.trangThai] ?? job.trangThai} · {job.nganhNghe} · Hạn nộp {new Date(job.hanNop).toLocaleDateString('vi-VN')}</p>
        {job.lyDoTuChoi && <p className="text-destructive">Lý do từ chối: {job.lyDoTuChoi}</p>}
        <div className="flex flex-wrap gap-2">
          {job.trangThai !== 'CLOSED' && <Button variant="outline" disabled={busy} onClick={() => edit(job)}>Sửa</Button>}
          {job.trangThai === 'PENDING_APPROVAL' && <Button variant="outline" disabled={busy} onClick={() => void action(job, 'submit')}>Gửi kiểm duyệt</Button>}
          {job.trangThai === 'OPEN' && <Button variant="outline" disabled={busy} onClick={() => void action(job, 'pause')}>Tạm dừng</Button>}
          {job.trangThai === 'PAUSED' && <Button variant="outline" disabled={busy} onClick={() => void action(job, 'resume')}>Mở lại</Button>}
          {job.trangThai !== 'CLOSED' && <Button variant="outline" disabled={busy} onClick={() => void action(job, 'close')}>Đóng tin</Button>}
        </div>
      </li>)}</ul>}
  </div>;
}
