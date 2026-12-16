import Link from 'next/link';
import { StudentHomeLink } from '@/components/layout/student-home-link';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { HeroSearchForm } from '@/components/jobs/hero-search-form';
import { RecentPublicJobs } from '@/components/jobs/recent-public-jobs';

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-border bg-gradient-to-b from-accent via-background to-background py-10 sm:py-16">
          <PageContainer className="text-center">
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl max-w-4xl mx-auto">
              Tìm việc làm thêm và thực tập <span className="text-primary">phù hợp với lịch học</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Khám phá cơ hội từ doanh nghiệp, chuẩn bị CV và theo dõi hồ sơ ứng tuyển tại CampusJob.
            </p>
            <HeroSearchForm />
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <StudentHomeLink />
              <Link
                href="/jobs"
                className="rounded-md border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
              >
                Xem toàn bộ việc làm
              </Link>
              <Link
                href="/companies"
                className="rounded-md border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
              >
                Khám phá doanh nghiệp
              </Link>
            </div>
          </PageContainer>
        </section>

        <PageContainer className="py-10">
          <RecentPublicJobs />
        </PageContainer>
      </main>

      <footer className="border-t border-border bg-card py-8 text-center text-sm text-muted-foreground">
        <PageContainer>
          <p>CampusJob — Nền tảng quản lý việc làm thêm & thực tập cho sinh viên &copy; 2026</p>
        </PageContainer>
      </footer>
    </div>
  );
}
