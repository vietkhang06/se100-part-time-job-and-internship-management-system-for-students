import Image from 'next/image';
import { HomeCompanies } from '@/components/companies/home-companies';
import { HomeRoleLinks } from '@/components/layout/home-role-links';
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
        <StudentHomeLink />
        {/* Hero Section */}
        <section className="border-b border-border bg-gradient-to-b from-accent via-background to-background py-8 sm:py-14">
          <PageContainer className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-8">
            <div className="min-w-0 self-center">
              <h1 className="max-w-[18ch] text-3xl font-extrabold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:max-w-[14ch] lg:text-6xl">
                Tìm việc làm thêm &amp; thực tập <span className="text-primary">phù hợp với lịch học</span>
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Khám phá cơ hội từ doanh nghiệp, chuẩn bị CV và theo dõi hồ sơ ứng tuyển tại CampusJob.
              </p>

              <HeroSearchForm />
            </div>
            <figure className="relative aspect-[2.25] min-h-[138px] overflow-hidden rounded-2xl border-4 border-card bg-muted lg:aspect-auto lg:min-h-[290px]">
              <Image
                src="/campusjob-students.webp"
                alt="Nhóm sinh viên trao đổi và làm việc cùng nhau tại thư viện"
                fill
                priority
                sizes="(min-width: 1024px) 46vw, 100vw"
                className="object-cover object-[center_45%]"
              />
            </figure>
          </PageContainer>
        </section>

        <PageContainer className="space-y-10 py-8 sm:py-10">
          <RecentPublicJobs />
          <HomeCompanies />
          <HomeRoleLinks />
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
