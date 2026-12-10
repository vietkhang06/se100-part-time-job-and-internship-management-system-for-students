'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CANONICAL_CITIES, normalizeCityQuery } from '@/lib/m03-labels';

const QUICK_FILTERS = [
  { label: 'Thực tập sinh', href: '/jobs?type=INTERNSHIP' },
  { label: 'Bán thời gian', href: '/jobs?type=PART_TIME' },
  { label: 'Toàn thời gian', href: '/jobs?type=FULL_TIME' },
  { label: 'Doanh nghiệp đã xác thực', href: '/companies' },
] as const;

/** Biểu mẫu tìm việc nhanh theo từ khóa và địa điểm tại Hero trang chủ (UI-M03-01). */
export function HeroSearchForm() {
  const router = useRouter();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const keyword = String(formData.get('keyword') ?? '').trim();
    const city = normalizeCityQuery(String(formData.get('city') ?? ''));
    const params = new URLSearchParams();
    if (keyword) params.set('keyword', keyword);
    if (city) params.set('city', city);
    const qs = params.toString();
    router.push(`/jobs${qs ? `?${qs}` : ''}`);
  };

  return (
    <div className="mx-auto mt-8 max-w-3xl space-y-4">
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Tìm kiếm việc làm sinh viên"
        className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-2.5 shadow-sm sm:flex-row sm:items-center"
      >
        <label htmlFor="hero-keyword" className="sr-only">
          Từ khóa công việc (tiêu đề, mô tả)
        </label>
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="hero-keyword"
            name="keyword"
            defaultValue=""
            placeholder="Tiêu đề hoặc mô tả công việc (VD: Thực tập Backend, Marketing...)"
            className="pl-9 border-transparent bg-transparent dark:border-transparent dark:bg-transparent focus-visible:ring-1"
          />
        </div>

        <div className="hidden h-7 w-px bg-border sm:block" aria-hidden="true" />

        <label htmlFor="hero-city" className="sr-only">
          Thành phố hoặc khu vực
        </label>
        <div className="relative flex-1 min-w-0 sm:max-w-[230px]">
          <MapPin
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="hero-city"
            name="city"
            list="hero-city-options"
            defaultValue=""
            placeholder="Thành phố (VD: TP. Hồ Chí Minh, Hà Nội)"
            className="pl-9 border-transparent bg-transparent dark:border-transparent dark:bg-transparent focus-visible:ring-1"
          />
          <datalist id="hero-city-options">
            {CANONICAL_CITIES.map((cityName) => (
              <option key={cityName} value={cityName} />
            ))}
          </datalist>
        </div>

        <Button type="submit" variant="primary" size="md" className="w-full sm:w-auto shrink-0">
          Tìm việc ngay
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <span className="text-muted-foreground">Gợi ý nhanh:</span>
        {QUICK_FILTERS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-full border border-border bg-card px-3 py-1 font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

