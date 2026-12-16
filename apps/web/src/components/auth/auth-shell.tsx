'use client';

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export interface AuthShellProps {
  children: React.ReactNode;
  badgeText?: string;
}

const HIGHLIGHTS = [
  'Xác thực email trường (.edu.vn) minh bạch cho sinh viên.',
  'Lưu bản chụp CV (Snapshot) bất biến theo từng hồ sơ ứng tuyển.',
  'Lịch phỏng vấn đồng bộ giờ Việt Nam (UTC+7) và thông báo qua email.',
];

export function AuthShell({ children, badgeText = 'CampusJob SE100' }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="w-full border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-md px-1 py-0.5 text-base sm:text-lg font-bold tracking-tight text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-black text-xs">
              CJ
            </span>
            <span>CampusJob</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/jobs"
              className="rounded-md px-2.5 py-1.5 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Tìm việc làm
            </Link>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-[minmax(0,32fr)_minmax(0,68fr)] lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)] gap-4 lg:gap-8 items-stretch">
          <section
            aria-label="Giới thiệu nền tảng CampusJob"
            className="hidden md:flex flex-col justify-between rounded-2xl border border-border bg-accent p-5 lg:p-8 shadow-sm"
          >
            <div className="space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {badgeText}
              </span>
              <div className="space-y-2">
                <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-foreground">
                  Kết nối việc làm thêm & thực tập đáng tin cậy cho sinh viên
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Nền tảng chuẩn hóa quy trình tuyển dụng giữa sinh viên, doanh nghiệp và ban kiểm duyệt nhà trường.
                </p>
              </div>
              <ul className="space-y-3 pt-2">
                {HIGHLIGHTS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 rounded-xl border border-border bg-secondary/50 p-4 text-xs text-muted-foreground flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Phiên đăng nhập được bảo vệ bằng mật khẩu Argon2id và HttpOnly Refresh Token.
              </span>
            </div>
          </section>

          <section className="min-w-0 flex items-center justify-center">
            <div className="w-full max-w-md">{children}</div>
          </section>
        </div>
      </main>
    </div>
  );
}
