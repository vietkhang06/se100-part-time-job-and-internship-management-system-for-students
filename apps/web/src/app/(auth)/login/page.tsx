'use client';

import { queueLoginToast } from '@/components/ui/toast';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';
import { getAuthErrorMessage, getDashboardPath, useAuth } from '@/lib/auth-context';
import { validateEmail } from '@/lib/validation';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading: isAuthLoading } = useAuth();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [expired, setExpired] = React.useState(false);
  React.useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get('expired') === '1');
  }, []);
  const [errors, setErrors] = React.useState<{ email?: string; password?: string; form?: string }>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const emailRef = React.useRef<HTMLInputElement>(null);
  const passwordRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (errors.email) emailRef.current?.focus();
    else if (errors.password || errors.form) passwordRef.current?.focus();
  }, [errors]);

  const validate = () => {
    const next: typeof errors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    if (!password) next.password = 'Vui lòng nhập mật khẩu.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || isAuthLoading || !validate()) return;

    setIsSubmitting(true);
    setErrors({});
    try {
      const loggedInUser = await login({ email: email.trim(), password });
      const destination = getDashboardPath(loggedInUser.role);
      queueLoginToast(destination);
      router.replace(destination);
    } catch (error) {
      setErrors({ form: getAuthErrorMessage(error, 'Đăng nhập thất bại. Vui lòng thử lại.') });
      setPassword('');
    } finally {
      setIsSubmitting(false);
    }
  };
  const isBusy = isSubmitting || isAuthLoading;
    
  return (
    <AuthShell badgeText="Đăng nhập hệ thống" mode="login">
      <Card className="w-full border-0 bg-transparent p-0 shadow-none">
        <CardHeader className="text-left">
          <CardTitle>Đăng nhập CampusJob</CardTitle>
          <CardDescription>
            Truy cập hệ thống quản lý việc làm & thực tập sinh viên
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit} noValidate aria-busy={isBusy}>
            <Input
              ref={emailRef}
              label="Email đăng nhập" 
              type="email" 
              placeholder="name@domain.com" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              disabled={isSubmitting || isAuthLoading}
              autoComplete="email"/>
            <PasswordInput
              ref={passwordRef}
              label="Mật khẩu" 
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              disabled={isSubmitting || isAuthLoading}
              autoComplete="current-password"/>
            <div className="flex items-center justify-end">
              <Link
                href="/forgot-password"
                className="text-xs text-primary hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            {expired && !errors.form && <p role="status">Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.</p>}
            {errors.form && <p className="text-sm text-destructive" role="alert">{errors.form}</p>}
            <Button type="submit" variant="primary" className="w-full" isLoading={isSubmitting} disabled={isAuthLoading}>
              Đăng nhập
            </Button>
          </form>
        </CardContent>
        <CardFooter className="block border-t border-border pt-5 text-sm text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
            <span>Chưa có tài khoản?</span>
            <Link href="/register" className="font-semibold text-primary no-underline hover:text-primary-hover">Đăng ký ngay</Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-2">
            <span>Chưa có tài khoản doanh nghiệp?</span>
            <Link href="/register/employer" className="font-semibold text-primary no-underline hover:text-primary-hover">Đăng ký nhà tuyển dụng</Link>
          </div>
        </CardFooter>
      </Card>
    </AuthShell>
  );
}
