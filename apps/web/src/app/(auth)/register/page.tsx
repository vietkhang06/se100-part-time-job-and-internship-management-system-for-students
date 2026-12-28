import Link from 'next/link';
import { Building2, GraduationCap, ArrowRight } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function RegisterPage() {
  return (
    <AuthShell mode="choice">
      <div className="space-y-7">
        <header className="space-y-2">
          <p className="text-sm font-semibold text-primary">Bắt đầu cùng CampusJob</p>
          <h1 className="text-3xl font-bold tracking-tight">Bạn tham gia với vai trò nào?</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">Chọn cổng phù hợp. Bạn sẽ tạo tài khoản riêng cho ứng viên hoặc người phụ trách tuyển dụng.</p>
        </header>
        <div className="grid gap-4">
          <Link href="/register/student" className="group rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Card className="h-full border-border p-5 transition duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none">
              <CardHeader className="flex-row items-start gap-4 space-y-0 p-0">
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary dark:bg-blue-950/50"><GraduationCap className="size-6" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><CardTitle className="text-lg">Tôi muốn tìm việc</CardTitle><CardDescription className="mt-2 leading-relaxed">Tìm cơ hội thực tập và việc làm bán thời gian, xây dựng CV và ứng tuyển.</CardDescription></span>
                <ArrowRight className="mt-1 size-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
              </CardHeader>
              <span className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Đăng ký tài khoản ứng viên</span>
            </Card>
          </Link>
          <Link href="/register/employer" className="group rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Card className="h-full border-border p-5 transition duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none">
              <CardHeader className="flex-row items-start gap-4 space-y-0 p-0">
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-blue-50 text-primary dark:bg-blue-950/50"><Building2 className="size-6" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><CardTitle className="text-lg">Tôi muốn tuyển dụng</CardTitle><CardDescription className="mt-2 leading-relaxed">Đăng tin tuyển dụng, tìm ứng viên và quản lý quy trình tuyển dụng.</CardDescription></span>
                <ArrowRight className="mt-1 size-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
              </CardHeader>
              <span className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Đăng ký tài khoản doanh nghiệp</span>
            </Card>
          </Link>
        </div>
        <p className="text-center text-sm text-muted-foreground">Đã có tài khoản? <Link href="/login" className="font-semibold text-primary">Đăng nhập</Link></p>
      </div>
    </AuthShell>
  );
}
