'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EmployerType, UserRole, type RegisterRequestDto, type RegisterResponseDto } from '@campusjob/contracts';
import { AuthShell } from '@/components/auth/auth-shell';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { PASSWORD_RULES, validateEmail, validateNewPassword } from '@/lib/validation';

export function RegistrationForm({ portal, employerType }: { portal: 'student' | 'employer'; employerType?: EmployerType }) {
  const employer = portal === 'employer';
  const role = employer ? UserRole.EMPLOYER : UserRole.STUDENT;
  const employerTypeLabel = employerType === EmployerType.INDIVIDUAL ? 'cá nhân tuyển dụng'
    : employerType === EmployerType.HOUSEHOLD_BUSINESS ? 'hộ kinh doanh'
      : employerType === EmployerType.SMALL_BUSINESS ? 'cơ sở / doanh nghiệp nhỏ' : 'doanh nghiệp';
  const router = useRouter();
  const [form, setForm] = React.useState<RegisterRequestDto>({ fullName: '', email: '', role, password: '', phone: '' });
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [accepted, setAccepted] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<{ fullName?: string; email?: string; phone?: string; password?: string; confirm?: string; terms?: string }>({});
  const submitting = React.useRef(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    const next: typeof fieldErrors = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Họ và tên phải có ít nhất 2 ký tự.';
    const emailError = validateEmail(form.email);
    if (emailError) next.email = emailError;
    if (employer && !form.phone?.trim()) next.phone = 'Nhà tuyển dụng cần số điện thoại để ứng viên liên hệ.';
    const passwordError = validateNewPassword(form.password);
    if (passwordError) next.password = passwordError;
    if (confirmPassword !== form.password) next.confirm = 'Mật khẩu xác nhận chưa khớp.';
    if (!accepted) next.terms = 'Vui lòng đồng ý với điều khoản sử dụng.';
    setFieldErrors(next);
    if (Object.keys(next).length) return;

    submitting.current = true;
    setLoading(true);
    setError('');
    try {
      await apiClient<RegisterResponseDto>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...form, role, fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone?.trim() || undefined }),
      });
      if (employer && employerType) window.localStorage.setItem('campusjob.pendingEmployerType', employerType);
      router.replace('/verify-email?email=' + encodeURIComponent(form.email.trim()));
    } catch (cause) {
      setError(cause instanceof ApiClientError && (cause.status === 409 || cause.errorResponse.code === 'EMAIL_ALREADY_EXISTS')
        ? 'Email này đã được đăng ký.'
        : 'Không thể đăng ký lúc này. Vui lòng kiểm tra thông tin và thử lại.');
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell portal={portal} mode="register">
      <Card className="w-full border-0 bg-transparent p-0 shadow-none">
        <CardHeader className="px-0 text-left">
          <CardTitle className="text-2xl">{employer ? `Tạo tài khoản ${employerTypeLabel}` : 'Khởi đầu hành trình nghề nghiệp của bạn'}</CardTitle>
          <CardDescription>{employer ? 'Tạo tài khoản trước; sau khi xác minh email, bạn hoàn thiện hồ sơ tuyển dụng theo loại hình đã chọn.' : 'Tạo tài khoản CampusJob để khám phá cơ hội việc làm, thực tập và kết nối với doanh nghiệp phù hợp.'}</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <form className="space-y-4" onSubmit={submit} noValidate aria-busy={loading}>
            <Input label={employer ? 'Họ và tên người phụ trách tuyển dụng' : 'Họ và tên'} placeholder="Nguyễn Văn An" value={form.fullName} error={fieldErrors.fullName} disabled={loading} autoComplete="name" onChange={e => setForm({ ...form, fullName: e.target.value })} />
            <Input label={employer ? 'Email liên hệ' : 'Email'} type="email" placeholder={employer ? 'ten@diachi.com' : 'name@domain.com'} value={form.email} error={fieldErrors.email} disabled={loading} autoComplete="email" onChange={e => setForm({ ...form, email: e.target.value })} />
            <Input label={employer ? 'Số điện thoại liên hệ' : 'Số điện thoại (tùy chọn)'} type="tel" placeholder="09xxxxxxxx" value={form.phone ?? ''} error={fieldErrors.phone} disabled={loading} autoComplete="tel" required={employer} onChange={e => setForm({ ...form, phone: e.target.value })} />
            <PasswordInput label="Mật khẩu" placeholder="Tối thiểu 8 ký tự" value={form.password} error={fieldErrors.password} disabled={loading} autoComplete="new-password" onChange={e => setForm({ ...form, password: e.target.value })} />
            {fieldErrors.password && <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">{PASSWORD_RULES.map(rule => <li key={rule.id}>{rule.label}</li>)}</ul>}
            <PasswordInput label="Xác nhận mật khẩu" placeholder="Nhập lại mật khẩu" value={confirmPassword} error={fieldErrors.confirm} disabled={loading} autoComplete="new-password" onChange={e => setConfirmPassword(e.target.value)} />
            <div>
              <label className="flex items-start gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={accepted} disabled={loading} onChange={e => setAccepted(e.target.checked)} className="mt-1 size-4 accent-primary" /><span>Tôi đồng ý với điều khoản sử dụng và chính sách quyền riêng tư của CampusJob.</span></label>
              {fieldErrors.terms && <p role="alert" className="mt-1 text-xs text-destructive">{fieldErrors.terms}</p>}
            </div>
            {error && <Alert variant="destructive" role="alert">{error}</Alert>}
            <Button type="submit" className="h-12 w-full" isLoading={loading} disabled={loading}>Đăng ký tài khoản {employer ? 'doanh nghiệp' : 'ứng viên'}</Button>
          </form>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{employer ? 'Đây là tài khoản người phụ trách tuyển dụng. Sau khi xác minh email, bạn có thể thiết lập hồ sơ doanh nghiệp và gửi hồ sơ xác minh theo quy trình CampusJob.' : 'Bạn có thể dùng email trường khi cần xác minh tư cách sinh viên. Sau khi xác minh email, hãy hoàn thiện hồ sơ cá nhân và CV.'}</p>
        </CardContent>
        <CardFooter className="block border-t border-border px-0 pt-4 text-sm text-muted-foreground">Đã có tài khoản? <Link href="/login" className="font-semibold text-primary">Đăng nhập</Link></CardFooter>
      </Card>
    </AuthShell>
  );
}
