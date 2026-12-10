'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { apiClient, ApiClientError } from '@/lib/api-client';

function VerifyEmailContent() {

  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const emailFromUrl = searchParams.get('email');
  const [loading, setLoading] = useState(true);
  const [verifySuccess, setVerifySuccess] = useState(false);
  const [error, setError] = useState('');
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
    if (!token) {
      setError('Liên kết xác minh không hợp lệ.');
      setLoading(false);
      return;
    }

    const verifyEmail = async () => {
      try {
        await apiClient('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });

        setVerifySuccess(true);
        setError('');
      } catch (error) {
        if (error instanceof ApiClientError) {
          setError(error.message);
        } else {
          setError('Đã xảy ra lỗi. Vui lòng thử lại.');
        }
      } finally {
        setLoading(false);
      }
    };

    verifyEmail();
  }, [token]);

  const handleResend = async () => {
    const targetEmail = (emailFromUrl || resendEmail).trim();
    if (!targetEmail) {
      setError('Vui lòng nhập email đã đăng ký để gửi lại liên kết xác minh.');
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
        setError(error.message);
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
          <CardTitle>Xác minh tài khoản Email</CardTitle>
          <CardDescription>
            Chúng tôi đã gửi thư kích hoạt tài khoản vào hộp thư của bạn. Vui lòng bấm vào liên kết trong email để kích hoạt.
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
        <CardContent className="space-y-3 text-left">
          {!loading && !verifySuccess && !emailFromUrl && (
            <Input
              label="Email nhận lại liên kết xác minh"
              type="email"
              placeholder="name@domain.com"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
            />
          )}
          <p className="text-xs text-muted-foreground text-center">
            Trong môi trường kiểm thử cục bộ, vui lòng mở giao diện Mailpit (cổng 8026) để xem email kích hoạt.
          </p>
        </CardContent>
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

export default function VerifyEmailPage(){
  return (
    <Suspense fallback={<VerifyEmailFallback />}>
      <VerifyEmailContent />
    </Suspense>
  );
}