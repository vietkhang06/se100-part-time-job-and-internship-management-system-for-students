import Link from 'next/link';
import { ArrowRight, Building2, Store, UserRound, UsersRound } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmployerType } from '@campusjob/contracts';

const options = [
  { type: EmployerType.INDIVIDUAL, slug: 'individual', title: 'Cá nhân tuyển dụng', detail: 'Tuyển người giúp việc, trông trẻ, gia sư, hỗ trợ sự kiện hoặc công việc theo ca.', icon: UserRound, note: 'Không cần mã số thuế' },
  { type: EmployerType.HOUSEHOLD_BUSINESS, slug: 'household', title: 'Hộ kinh doanh', detail: 'Dành cho cửa hàng, quán ăn, cơ sở dịch vụ và hộ kinh doanh gia đình.', icon: Store, note: 'Chỉ cần thông tin liên hệ' },
  { type: EmployerType.SMALL_BUSINESS, slug: 'small-business', title: 'Cơ sở / doanh nghiệp nhỏ', detail: 'Tuyển nhân sự bán thời gian hoặc thực tập mà chưa cần quy trình pháp lý doanh nghiệp lớn.', icon: UsersRound, note: 'Hồ sơ gọn nhẹ' },
  { type: EmployerType.COMPANY, slug: 'company', title: 'Doanh nghiệp', detail: 'Dành cho công ty cần xác minh pháp lý và xây dựng hồ sơ thương hiệu đầy đủ.', icon: Building2, note: 'Có xác minh doanh nghiệp' },
];

export default function EmployerRegisterPage() {
  return (
    <AuthShell portal="employer" mode="register">
      <div className="space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Bạn tuyển dụng với tư cách nào?</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">Chọn loại hồ sơ phù hợp. Mọi tin tuyển dụng đều được kiểm duyệt nội dung trước khi hiển thị.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {options.map(({ type, slug, title, detail, icon: Icon, note }) => (
            <Link key={type} href={`/register/employer/${slug}`} className="group rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Card className="h-full transition-all group-hover:border-primary/50 group-hover:shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-5" /></span>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">{note}</span>
                  </div>
                  <CardTitle className="pt-2 text-base">{title}</CardTitle>
                  <CardDescription className="leading-relaxed">{detail}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0"><span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Tiếp tục <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" /></span></CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
