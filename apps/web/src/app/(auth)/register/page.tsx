'use client';
import { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { apiClient } from '@/lib/api-client';
import { getAuthErrorMessage } from '@/lib/auth-context';
import { PASSWORD_RULES, validateEmail, validateNewPassword } from '@/lib/validation';
import { UserRole, type RegisterRequestDto, type RegisterResponseDto } from '@campusjob/contracts';

const ROLE_CHOICES: Array<{ value: UserRole.STUDENT | UserRole.EMPLOYER; title: string; subtitle: string }> = [
  { value: UserRole.STUDENT, title: 'Sinh viên (Ứng viên)', subtitle: 'Tạo CV, tìm việc và ứng tuyển' },
  { value: UserRole.EMPLOYER, title: 'Nhà tuyển dụng', subtitle: 'Đăng tin và quản lý ứng viên' },
];

export default function RegisterPage() {
  const [formData, setFormData] = useState<RegisterRequestDto>({
    fullName: '',
    email: '',
    role: UserRole.STUDENT,
    password: '',
  });

  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string; email?: string; password?: string }>({});
  const [error, setError] = useState('');
  const [successEmail, setSuccessEmail] = useState('');

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const validate = () => {
    const next: { fullName?: string; email?: string; password?: string } = {};
    if (formData.fullName.trim().length < 2) {
      next.fullName = 'Họ và tên phải có ít nhất 2 ký tự.';
    }
    const emailError = validateEmail(formData.email);
    if (emailError) next.email = emailError;
    const passwordError = validateNewPassword(formData.password);
    if (passwordError) next.password = passwordError;
    setFieldErrors(next);
    if (next.fullName) nameRef.current?.focus();
    else if (next.email) emailRef.current?.focus();
    else if (next.password) passwordRef.current?.focus();
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    setError('');
    setSuccessEmail('');
    if (!validate()) return;

    setLoading(true);
    try {
      await apiClient<RegisterResponseDto>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          ...formData,
          fullName: formData.fullName.trim(),
          email: formData.email.trim(),
        }),
      });
      setSuccessEmail(formData.email.trim());
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Đã xảy ra lỗi. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell badgeText="Tạo tài khoản mới">
      <Card className="w-full">
        <CardHeader className="text-center">
          <Image
            src="/icon.png"
            width={40}
            height={40}
            alt="CampusJob"
            unoptimized
            className="mx-auto mb-2 size-10 object-contain"
          />
          <CardTitle>Đăng ký tài khoản</CardTitle>
          <CardDescription>
            Bắt đầu tìm kiếm cơ hội hoặc tuyển dụng nhân tài sinh viên
          </CardDescription>
        </CardHeader>
        <CardContent>
          {successEmail ? (
            <div className="space-y-4">
              <Alert variant="success" role="status">
                Đăng ký thành công cho <strong>{successEmail}</strong>! Vui lòng kiểm tra hộp thư để xác thực tài khoản.
              </Alert>
              <Link
                href={`/verify-email?email=${encodeURIComponent(successEmail)}`}
                className="block"
              >
                <Button type="button" variant="primary" className="w-full">
                  Đi tới trang xác minh
                </Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setSuccessEmail('');
                  setError('');
                  setFieldErrors({});
                  setFormData({
                    fullName: '',
                    email: '',
                    role: UserRole.STUDENT,
                    password: '',
                  });
                }}
              >
                Đăng ký tài khoản khác
              </Button>
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate aria-busy={loading}>
            <div className="space-y-1.5">
              <span id="register-role-label" className="text-[13px] font-medium leading-snug text-foreground block">
                Vai trò tham gia
              </span>
              <div
                role="radiogroup"
                aria-labelledby="register-role-label"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
              >
                {ROLE_CHOICES.map((choice) => {
                  const selected = formData.role === choice.value;
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={loading}
                      onClick={() => setFormData((prev) => ({ ...prev, role: choice.value }))}
                      className={`rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        selected
                          ? 'border-primary bg-accent text-foreground shadow-sm'
                          : 'border-border bg-background text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                      }`}
                    >
                      <div className="text-xs font-semibold text-foreground">{choice.title}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{choice.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              ref={nameRef}
              label="Họ và tên"
              placeholder="Nguyễn Văn A"
              value={formData.fullName}
              error={fieldErrors.fullName}
              disabled={loading}
              onChange={(e) => {
                setFormData({ ...formData, fullName: e.target.value });
                if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: undefined }));
              }}
            />
            <Input
              ref={emailRef}
              label="Email"
              type="email"
              placeholder="name@domain.com"
              value={formData.email}
              error={fieldErrors.email}
              disabled={loading}
              autoComplete="email"
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
            />
            <PasswordInput
              ref={passwordRef}
              label="Mật khẩu"
              placeholder="Tối thiểu 8 ký tự"
              value={formData.password}
              error={fieldErrors.password}
              disabled={loading}
              autoComplete="new-password"
              onChange={(e) => {
                setFormData({ ...formData, password: e.target.value });
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
            />
            {fieldErrors.password && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {PASSWORD_RULES.map((rule) => <li key={rule.id}>{rule.label}</li>)}
              </ul>
            )}
            {error && (
              <Alert variant="destructive" role="alert">
                {error}
              </Alert>
            )}

            <Button type="submit" variant="primary" className="w-full" isLoading={loading} disabled={loading}>
              {loading ? 'Đang đăng ký...' : 'Đăng ký tài khoản'}
            </Button>
          </form>
          )}
        </CardContent>
        <CardFooter className="justify-center border-t border-border text-xs text-muted-foreground">
          Đã có tài khoản?{' '}
          <Link href="/login" className="ml-1 text-primary font-semibold hover:underline">
            Đăng nhập
          </Link>
        </CardFooter>
      </Card>
    </AuthShell>
  );
}
