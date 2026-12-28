'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BriefcaseBusiness, FileText, Search, Users } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Brand } from '@/components/ui/brand';

export interface AuthShellProps {
  children: React.ReactNode;
  badgeText?: string;
  portal?: 'student' | 'employer' | 'neutral';
  mode?: 'login' | 'register' | 'choice';
}

export function AuthShell({ children, portal = 'neutral', mode }: AuthShellProps) {
  const pathname = usePathname();
  const employer = portal === 'employer';
  const registering = mode === 'register' || pathname.includes('/register/');
  const portalName = portal === 'neutral' ? 'CampusJob' : employer ? 'Nhà tuyển dụng' : 'Ứng viên';
  const heading = portal === 'neutral' ? mode === 'choice' ? 'Cơ hội phù hợp bắt đầu từ đây.' : 'Chào mừng bạn trở lại CampusJob.' : employer
    ? registering ? 'Tìm kiếm nhân tài. Xây dựng đội ngũ tương lai.' : 'Kết nối doanh nghiệp với nguồn nhân lực trẻ.'
    : registering ? 'Bắt đầu hành trình nghề nghiệp của bạn.' : 'Tìm việc phù hợp, phát triển sự nghiệp từ giảng đường.';
  const supporting = portal === 'neutral' ? mode === 'choice' ? 'Chọn cổng đăng ký phù hợp với mục tiêu của bạn.' : 'Đăng nhập bằng tài khoản CampusJob để tiếp tục hành trình của bạn.' : employer
    ? registering ? 'Gia nhập CampusJob để kết nối doanh nghiệp với nguồn nhân lực sinh viên.' : 'Quản lý tuyển dụng và tiếp cận những ứng viên phù hợp với doanh nghiệp.'
    : registering ? 'Tạo tài khoản để khám phá việc làm, thực tập và xây dựng hồ sơ ứng tuyển.' : 'Khám phá cơ hội việc làm thêm và thực tập phù hợp với sinh viên.';
  const highlights = employer
    ? [{ Icon: BriefcaseBusiness, text: 'Đăng và quản lý tin tuyển dụng' }, { Icon: Users, text: 'Quản lý hồ sơ ứng viên' }, { Icon: FileText, text: 'Theo dõi quá trình tuyển dụng' }]
    : [{ Icon: Search, text: 'Tìm kiếm việc làm và thực tập' }, { Icon: FileText, text: 'Tạo và quản lý hồ sơ ứng tuyển' }, { Icon: BriefcaseBusiness, text: 'Theo dõi cơ hội nghề nghiệp' }];

  return (
    <main className="grid min-h-[100svh] bg-background text-foreground md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      <section className="relative hidden min-h-[100svh] overflow-hidden bg-[#102B55] text-white md:flex md:flex-col md:justify-between md:px-8 md:py-8 lg:px-14 lg:py-10">
        <div className={`absolute inset-0 bg-cover bg-center ${employer ? "bg-[url('/employer-register.png')]" : "bg-[url('/campusjob-home-students.png')]"}`} aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#082451]/90 via-[#0f3f80]/75 to-[#102B55]/95" aria-hidden="true" />
        <div className="relative z-10 flex items-center justify-start">
          <Link href="/" aria-label="CampusJob - Trang chủ" className="inline-flex items-center gap-2 text-white no-underline">
            <Brand labelClassName="text-xl font-bold tracking-tight text-white" />
          </Link>
        </div>
        <div className="relative z-10 max-w-xl py-12">
          <span className="mb-5 inline-flex rounded-md border border-white/25 bg-white/10 px-3 py-1 text-sm font-semibold">Cổng {portalName}</span>
          <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight lg:text-4xl">{heading}</h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-blue-50/90">{supporting}</p>
          <ul className="mt-8 space-y-4">
            {highlights.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm font-medium text-white/95">
                <Icon className="size-5 shrink-0 text-blue-200" aria-hidden="true" />{text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative z-10 text-xs text-blue-100/75">CampusJob · Cơ hội nghề nghiệp dành cho cộng đồng sinh viên</div>
      </section>

      <section className="flex min-h-[100svh] flex-col bg-card">
        <header className="flex h-16 items-center justify-between border-b border-border px-5 sm:px-8 md:justify-end">
          <Link href="/" aria-label="CampusJob - Trang chủ" className="inline-flex items-center gap-2 text-foreground no-underline md:hidden"><Brand labelClassName="text-base font-bold tracking-tight" /></Link>
          <ThemeToggle />
        </header>
        <div className="flex flex-1 items-start justify-center overflow-y-auto px-5 py-8 sm:items-center sm:px-8 sm:py-12">
          <div className="w-full max-w-[440px]">{children}</div>
        </div>
      </section>
    </main>
  );
}
