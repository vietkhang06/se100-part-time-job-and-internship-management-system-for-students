'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { PublicCompanyDto } from '@campusjob/contracts';
import { CompanyCard } from '@/components/companies/company-card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { fetchPublicCompanies } from '@/lib/m03-api';

export function HomeCompanies() {
  const [companies, setCompanies] = useState<PublicCompanyDto[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchPublicCompanies({ limit: 3 }).then((result) => {
      if (active) setCompanies(result.companies ?? []);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section aria-labelledby="home-companies-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="home-companies-heading" className="text-2xl font-bold tracking-tight">Doanh nghiệp</h2>
        <Link href="/companies" className="rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold hover:text-primary">Xem doanh nghiệp</Link>
      </div>
      {failed ? <ErrorState message="Không tải được doanh nghiệp." onRetry={() => {
        setFailed(false);
        setAttempt((value) => value + 1);
      }} /> : !companies ? <Spinner aria-label="Đang tải doanh nghiệp" />
        : companies.length === 0 ? <EmptyState title="Chưa có doanh nghiệp công khai" description="Các hồ sơ doanh nghiệp công khai sẽ xuất hiện tại đây." />
          : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((company) => <CompanyCard key={company.id} company={company} />)}
          </div>}
    </section>
  );
}