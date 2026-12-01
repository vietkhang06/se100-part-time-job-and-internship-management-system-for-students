'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CompanyBranchDto, CompanyBranchListResponseDto, CompanyBranchResponseDto, CreateCompanyBranchRequestDto } from '@campusjob/contracts';
import { apiClient } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type BranchForm = { tenChiNhanh: string; diaChi: string; phuongXa: string; quanHuyen: string; thanhPho: string; soDienThoai: string; email: string; viDo: string; kinhDo: string; laTruSoChinh: boolean };
const blank: BranchForm = { tenChiNhanh: '', diaChi: '', phuongXa: '', quanHuyen: '', thanhPho: '', soDienThoai: '', email: '', viDo: '', kinhDo: '', laTruSoChinh: false };

export default function EmployerBranchesPage() {
  const { isLoading: authLoading, isAuthenticated } = useAuth();
  const [branches, setBranches] = useState<CompanyBranchDto[]>([]);
  const [form, setForm] = useState<BranchForm>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (): Promise<boolean> => {
    setLoading(true); setError('');
    try { const response = await apiClient<CompanyBranchListResponseDto>('/companies/branches'); setBranches(response.data); return true; }
    catch (err) { setError(err instanceof Error ? err.message : 'Không tải được danh sách chi nhánh.'); return false; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (!authLoading && isAuthenticated) void load(); else if (!authLoading) setLoading(false); }, [authLoading, isAuthenticated, load]);

  function edit(branch: CompanyBranchDto) {
    setEditing(branch.maChiNhanh); setOpen(true); setError('');
    setForm({ tenChiNhanh: branch.tenChiNhanh, diaChi: branch.diaChi, phuongXa: branch.phuongXa ?? '',
      quanHuyen: branch.quanHuyen ?? '', thanhPho: branch.thanhPho, soDienThoai: branch.soDienThoai ?? '', email: branch.email ?? '',
      viDo: branch.viDo?.toString() ?? '', kinhDo: branch.kinhDo?.toString() ?? '', laTruSoChinh: branch.laTruSoChinh });
  }
  function field(key: Exclude<keyof BranchForm, 'laTruSoChinh'>, label: string, type = 'text') {
    return <Input key={key} label={label} type={type} step={type === 'number' ? 'any' : undefined} value={form[key]} disabled={busy}
      onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />;
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    if (!form.tenChiNhanh.trim() || !form.diaChi.trim() || !form.thanhPho.trim()) {
      setError('Tên chi nhánh, địa chỉ và tỉnh/thành phố là bắt buộc.'); return;
    }
    const viDo = form.viDo.trim() ? Number(form.viDo) : null;
    const kinhDo = form.kinhDo.trim() ? Number(form.kinhDo) : null;
    if ((viDo !== null && (!Number.isFinite(viDo) || viDo < -90 || viDo > 90)) ||
        (kinhDo !== null && (!Number.isFinite(kinhDo) || kinhDo < -180 || kinhDo > 180))) {
      setError('Tọa độ phải nằm trong khoảng vĩ độ ±90 và kinh độ ±180.'); return;
    }
    const duLieu: CreateCompanyBranchRequestDto = { tenChiNhanh: form.tenChiNhanh.trim(), diaChi: form.diaChi.trim(),
      thanhPho: form.thanhPho.trim(), phuongXa: form.phuongXa.trim() || null, quanHuyen: form.quanHuyen.trim() || null,
      soDienThoai: form.soDienThoai.trim() || null, email: form.email.trim() || null, viDo, kinhDo,
      laTruSoChinh: form.laTruSoChinh };
    setBusy(true);
    try {
      await apiClient<CompanyBranchResponseDto>(editing ? `/companies/branches/${editing}` : '/companies/branches', {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(duLieu),
      });
      setOpen(false); setEditing(null); setForm(blank);
      if (await load()) setNotice('Đã lưu chi nhánh.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Không lưu được chi nhánh.'); }
    finally { setBusy(false); }
  }
  async function remove(branch: CompanyBranchDto) {
    if (!window.confirm(`Xóa chi nhánh “${branch.tenChiNhanh}”?`)) return;
    setBusy(true); setError(''); setNotice('');
    try { await apiClient(`/companies/branches/${branch.maChiNhanh}`, { method: 'DELETE' }); if (await load()) setNotice('Đã xóa chi nhánh.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không xóa được chi nhánh.'); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6">
    <PageHeader title="Quản lý chi nhánh & địa điểm" description="Thêm địa chỉ văn phòng để gắn vào tin tuyển dụng."
      action={<Button disabled={authLoading || !isAuthenticated} onClick={() => { setForm(blank); setEditing(null); setOpen(true); setError(''); }}>Thêm chi nhánh</Button>} />
    {error && <p role="alert" className="text-destructive">{error}</p>}{notice && <p role="status">{notice}</p>}
    {open && <form onSubmit={save} className="max-w-2xl space-y-4 rounded-lg border p-5">
      <h2 className="font-semibold">{editing ? 'Sửa chi nhánh' : 'Thêm chi nhánh'}</h2>
      {field('tenChiNhanh', 'Tên chi nhánh')}{field('diaChi', 'Địa chỉ')}
      {field('phuongXa', 'Phường/Xã')}{field('quanHuyen', 'Quận/Huyện')}{field('thanhPho', 'Tỉnh/Thành phố')}
      {field('soDienThoai', 'Số điện thoại')}{field('email', 'Email', 'email')}
      {field('viDo', 'Vĩ độ', 'number')}{field('kinhDo', 'Kinh độ', 'number')}
      <label className="flex gap-2"><input type="checkbox" checked={form.laTruSoChinh} onChange={(event) => setForm((current) => ({ ...current, laTruSoChinh: event.target.checked }))} />Trụ sở chính</label>
      <div className="flex gap-3"><Button type="submit" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu chi nhánh'}</Button>
        <Button type="button" variant="outline" onClick={() => { setOpen(false); setError(''); }}>Hủy</Button></div>
    </form>}
    {!isAuthenticated && !authLoading ? <p role="alert">Vui lòng đăng nhập bằng tài khoản nhà tuyển dụng.</p> : loading ? <p role="status">Đang tải chi nhánh...</p> : error ? null : branches.length === 0 ?
      <EmptyState title="Chưa có chi nhánh nào" description="Thêm văn phòng hoặc cơ sở làm việc để sinh viên biết địa điểm ứng tuyển." /> :
      <ul className="space-y-3">{branches.map((branch) => <li key={branch.maChiNhanh} className="rounded-lg border p-4">
        <h2 className="font-semibold">{branch.tenChiNhanh}{branch.laTruSoChinh ? ' · Trụ sở chính' : ''}</h2>
        <p>{[branch.diaChi, branch.phuongXa, branch.quanHuyen, branch.thanhPho].filter(Boolean).join(', ')}</p>
        <div className="mt-3 flex gap-3"><Button variant="outline" disabled={busy} onClick={() => edit(branch)}>Sửa</Button>
          <Button variant="outline" disabled={busy} onClick={() => void remove(branch)}>Xóa</Button></div>
      </li>)}</ul>}
  </div>;
}
