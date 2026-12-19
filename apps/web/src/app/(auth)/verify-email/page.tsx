'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { validateEmail } from '@/lib/validation';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { apiClient, ApiClientError } from '@/lib/api-client';

function VerifyEmailContent({ token, emailFromUrl }: { token: string | null; emailFromUrl: string | null }) {
  const [loading, setLoading] = useState(Boolean(token));
  const [verifySuccess, setVerifySuccess] = useState(false);
  const [error, setError] = useState(!token && !emailFromUrl ? 'Nhập email đã đăng ký để yêu cầu liên kết xác minh.' : '');
  const emailRef = useRef<HTMLInputElement>(null);
  const [emailError, setEmailError] = useState<string>();
  const [resendEmail, setResendEmail] = useState(emailFromUrl || '');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Cooldown timer for resend button
  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  //verify email
  useEffect(() => {
    if (!token) return;
    let active = true;

    const verifyEmail = async () => {
      try {
        await apiClient('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });

        if (!active) return;
        setVerifySuccess(true);
        setError('');
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiClientError) {
          const code = error.errorResponse.code;
          if (code === 'VERIFICATION_SUPERSEDED') {
            setError('Liên kết này đã được thay thế. Vui lòng mở email xác minh mới nhất.');
          } else if (code === 'VERIFICATION_USED') {
            setError('Liên kết này đã được sử dụng. Vui lòng đăng nhập.');
          } else if (code === 'VERIFICATION_EXPIRED') {
            setError('Liên kết đã hết hạn. Vui lòng yêu cầu gửi lại email xác minh.');
          } else {
            setError(error.status === 400 ? 'Liên kết xác minh không hợp lệ.' : 'Không thể xác minh. Vui lòng thử lại.');
          }
        } else {
          setError('Đã xảy ra lỗi. Vui lòng thử lại.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const timer = window.setTimeout(() => void verifyEmail(), 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [token]);

  const handleResend = async () => {
    if (resendLoading || cooldown > 0) return;
    const targetEmail = resendEmail.trim();
    const validationError = validateEmail(targetEmail);
    setEmailError(validationError);
    if (validationError) {
      emailRef.current?.focus();
      return;
    }
    setResendLoading(true);
    setError('');
    setResendMessage('');
    try {
      await apiClient('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
      });
      setResendMessage('Email xác minh đã được gửi lại. Vui lòng kiểm tra hộp thư của bạn.');
      setCooldown(60); // Set cooldown to 60 seconds
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.status === 429) {
          const delay = error.errorResponse.retryAfterSeconds;
          const remaining = typeof delay === 'number' && Number.isSafeInteger(delay) && delay > 0 ? delay : 60;
          setCooldown(remaining);
          setError('Vui lòng chờ trước khi yêu cầu gửi lại email.');
        } else {
          setError(error.status === 400 ? 'Tài khoản đã được xác minh. Vui lòng đăng nhập.' : 'Không thể gửi lại email. Vui lòng thử lại.');
        }
      } else {
        setError('Đã xảy ra lỗi. Vui lòng thử lại.');
      }
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <AuthShell badgeText="Xác minh Email">
      <Card className="w-full text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <CardTitle>Xác minh email</CardTitle>
          <CardDescription className="text-balance pb-4">
            {!token && !error && !resendMessage && (
              'Mở email từ CampusJob và bấm vào liên kết để kích hoạt tài khoản.'
            )}
            {loading && (
              <span className="block mt-2">
                Đang xác minh email của bạn...
              </span>
            )}

            {!loading && verifySuccess && (
              <span className="block mt-2 text-emerald-600 dark:text-emerald-400 font-medium" role="status">
                Email của bạn đã được xác minh thành công!
              </span>
            )}

            {!loading && !verifySuccess && error && (
              <span className="block mt-2 text-destructive font-medium" role="alert">
                {error}
              </span>
            )}

            {!loading && !verifySuccess && resendMessage && (
              <span className="block mt-2 text-emerald-600 dark:text-emerald-400 font-medium" role="status">
                {resendMessage}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        {!loading && !verifySuccess && (
          <CardContent className="space-y-3 pb-5 text-left">
            <Input
              ref={emailRef}
              label="Email nhận lại liên kết xác minh"
              type="email"
              placeholder="name@domain.com"
              value={resendEmail}
              error={emailError}
              disabled={resendLoading}
              onChange={(e) => { setResendEmail(e.target.value); setEmailError(undefined); }}
            />
            <p className="text-balance text-center text-xs leading-relaxed text-muted-foreground">
              Chưa nhận được thư? Hãy kiểm tra thư mục Spam hoặc yêu cầu gửi lại.
            </p>
          </CardContent>
        )}
        <CardFooter className="flex flex-wrap justify-center gap-2 border-t border-border">
          {!loading && !verifySuccess && (
            <Button type="button" variant="outline" size="md" onClick={handleResend} disabled={resendLoading || cooldown > 0}>
              {resendLoading ? 'Đang gửi lại...' : cooldown > 0 ? `Gửi lại sau (${cooldown}s)` : 'Gửi lại email xác minh'}
            </Button>
          )}
          {!loading && verifySuccess && (
            <Link href="/login">
              <Button variant="primary" size="md">
                Đến trang Đăng nhập
              </Button>
            </Link> 
          )}
        </CardFooter>
      </Card>
    </AuthShell>
  );
}
function VerifyEmailFallback() {
  return (
    <AuthShell badgeText="Xác minh Email">
      <Card className="w-full text-center">
        <CardContent className="pt-6">
          Đang tải trang xác minh email...
        </CardContent>
      </Card>
    </AuthShell>
  );
}

function VerifyEmailRoute() {
  const params = useSearchParams();
  const token = params.get('token');
  const email = params.get('email');
  return <VerifyEmailContent key={JSON.stringify([token, email])} token={token} emailFromUrl={email} />;
}

export default function VerifyEmailPage(){
  return (
    <Suspense fallback={<VerifyEmailFallback />}>
      <VerifyEmailRoute />
    </Suspense>
  );
}