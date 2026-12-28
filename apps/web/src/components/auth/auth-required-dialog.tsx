'use client';

import Link from 'next/link';
import { LogIn, UserRoundPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';

export type AuthRequiredAction = 'apply' | 'save';

export function AuthRequiredDialog({
  action,
  onClose,
}: {
  action: AuthRequiredAction | null;
  onClose: () => void;
}) {
  const isApply = action === 'apply';

  return (
    <Dialog
      isOpen={action !== null}
      onClose={onClose}
      title={isApply ? 'Đăng nhập để ứng tuyển' : 'Đăng nhập để lưu tin'}
      description={
        isApply
          ? 'Đăng nhập hoặc tạo tài khoản ứng viên để tiếp tục nộp hồ sơ cho công việc này.'
          : 'Đăng nhập hoặc tạo tài khoản ứng viên để lưu tin tuyển dụng và xem lại sau.'
      }
      footer={(
        <DialogActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Để sau
          </Button>
          <Link
            href="/register"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <UserRoundPlus className="size-4" aria-hidden="true" />
            Đăng ký
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-primary bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:border-primary-hover hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <LogIn className="size-4" aria-hidden="true" />
            Đăng nhập
          </Link>
        </DialogActions>
      )}
    >
      <p className="text-sm text-muted-foreground">
        Tạo tài khoản ứng viên miễn phí để sử dụng các tính năng dành cho người tìm việc.
      </p>
    </Dialog>
  );
}
