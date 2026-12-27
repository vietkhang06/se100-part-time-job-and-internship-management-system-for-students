import * as React from 'react';
import Link from 'next/link';
import { IdentityImage } from '@/components/ui/identity-image';
import { Bookmark, MapPin, Clock, DollarSign, BriefcaseBusiness, CalendarDays, Code2, ArrowRight } from 'lucide-react';
import type { PublicJobPostingDto } from '@campusjob/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { VerifiedIndicator } from '@/components/ui/verified-indicator';
import { JOB_TYPE_MAP, formatSalary } from '@/lib/m03-labels';

export interface JobCardProps {
  job: PublicJobPostingDto;
  detailHref?: string;
  isSaved?: boolean;
  onToggleSave?: (jobId: string) => void;
  isSaving?: boolean;
  isStudent?: boolean;
  onApply?: (job: PublicJobPostingDto) => void;
  applicationAction?: React.ReactNode;
  isApplying?: boolean;
  onAuthRequired?: (action: 'save') => void;
}

export function JobCard({
  job,
  detailHref,
  isSaved = false,
  onToggleSave,
  isSaving = false,
  isStudent = false,
  onApply,
  applicationAction,
  isApplying = false,
  onAuthRequired,
}: JobCardProps) {
  const targetDetailHref = detailHref || `/jobs/${job.id}`;
  const salaryText = formatSalary(
    job.salaryMin,
    job.salaryMax,
    job.isSalaryNegotiable,
  );

  const deadlineFormatted = job.deadline
    ? new Date(job.deadline).toLocaleDateString('vi-VN')
    : null;

  return (
    <Card className="group relative isolate z-0 flex h-full flex-col justify-between overflow-visible rounded-2xl border-primary/20 bg-gradient-to-br from-card via-card to-blue-50/70 p-0 shadow-sm transition duration-300 ease-out hover:z-20 hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_16px_36px_-24px_rgba(37,99,235,0.48)] motion-reduce:transform-none motion-reduce:transition-none dark:to-blue-950/20">
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl">
        <div className="absolute right-0 top-0 size-36 rounded-full bg-blue-400/10 blur-2xl transition duration-500 group-hover:bg-blue-400/20 motion-reduce:transition-none" />
      </div>
      <CardContent className="relative z-10 flex h-full flex-col justify-between gap-3.5 p-4">
        <div>
          {/* Top row: Company & Save button */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5 text-xs text-muted-foreground">
              <IdentityImage name={job.companyName || 'Doanh nghiệp'} src={job.companyLogoUrl} className="size-9 rounded-lg shadow-sm ring-1 ring-primary/20" square />
              <span
                className="min-w-0 truncate font-semibold text-foreground"
                title={job.companyName || 'Doanh nghiệp'}
              >
                {job.companyName || 'Doanh nghiệp'}
              </span>
              <VerifiedIndicator />
            </div>

            {isStudent ? (
              <Button
                variant={isSaved ? 'primary' : 'outline'}
                size="sm"
                className="h-8 shrink-0 gap-1.5 rounded-lg border-primary/20 bg-white/80 px-2.5 text-xs shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-blue-50 hover:shadow-md dark:bg-slate-900/70 dark:hover:bg-blue-950/40 motion-reduce:transform-none motion-reduce:transition-none"
                onClick={() => onToggleSave?.(job.id)}
                disabled={isSaving}
                aria-label={isSaved ? 'Bỏ lưu tin' : 'Lưu tin tuyển dụng'}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                <span className="hidden sm:inline">{isSaved ? 'Đã lưu' : 'Lưu tin'}</span>
              </Button>
            ) : onAuthRequired ? (
              <button
                type="button"
                title="Đăng nhập để lưu tin"
                aria-label="Lưu tin — cần đăng nhập"
                onClick={() => onAuthRequired('save')}
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-primary/20 bg-white/80 px-2.5 text-xs font-medium text-muted-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-blue-50 hover:text-slate-950 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-blue-950/40 motion-reduce:transform-none motion-reduce:transition-none"
              >
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Lưu tin</span>
              </button>
            ) : (
              <Link
                href="/login"
                title="Đăng nhập với tài khoản sinh viên để lưu tin"
                aria-label="Đăng nhập để lưu tin"
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-primary/20 bg-white/80 px-2.5 text-xs font-medium text-muted-foreground no-underline shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-blue-50 hover:text-slate-950 hover:no-underline hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-blue-950/40 motion-reduce:transform-none motion-reduce:transition-none"
              >
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Lưu tin</span>
              </Link>
            )}
          </div>

          {/* Job Title */}
          <Link
            href={targetDetailHref}
            title={job.title}
            className="group mt-3 block no-underline hover:no-underline"
          >
            <h3 className="line-clamp-2 text-base font-bold leading-snug text-foreground no-underline transition-colors duration-200 group-hover:text-primary group-hover:no-underline sm:text-lg">
              {job.title}
            </h3>
          </Link>

          {/* Key metadata pills */}
          <div className="mt-3 flex min-h-12 flex-wrap content-start items-center gap-x-4 gap-y-2 text-xs text-muted-foreground sm:text-sm">
            {job.branchCity && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0 text-primary" />
                {job.branchCity}
              </span>
            )}
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-semibold text-primary">
              <DollarSign className="size-3.5 shrink-0" />
              {salaryText}
            </span>
            {deadlineFormatted && (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-amber-700 dark:text-amber-400">
                <Clock className="size-3.5 shrink-0" />
                Hạn: {deadlineFormatted}
              </span>
            )}
          </div>

          {/* Badges: Type & Arrangement */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge variant="secondary" className="gap-1 rounded-full border border-primary/10 bg-blue-100/80 px-2.5 py-1 text-[11px] font-medium text-blue-950 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-100">
              <BriefcaseBusiness className="size-3" aria-hidden="true" />
              {JOB_TYPE_MAP[job.type] || job.type}
            </Badge>
            {job.schedule && (
              <Badge variant="secondary" className="gap-1 rounded-full border border-primary/10 bg-blue-100/80 px-2.5 py-1 text-[11px] font-medium text-blue-950 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-100">
                <CalendarDays className="size-3" aria-hidden="true" />
                {job.schedule}
              </Badge>
            )}
            {job.industry && (
              <Badge variant="secondary" className="gap-1 rounded-full border border-primary/10 bg-blue-100/80 px-2.5 py-1 text-[11px] font-medium text-blue-950 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-100">
                <Code2 className="size-3" aria-hidden="true" />
                {job.industry}
              </Badge>
            )}
          </div>

          {/* Required Skills tags */}
          {job.skills && job.skills.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {job.skills.slice(0, 4).map((skill: string, idx: number) => (
                <span
                  key={idx}
                  className="rounded-md bg-secondary/70 px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground"
                >
                  {skill}
                </span>
              ))}
              {job.skills.length > 4 && (
                <span className="text-[10px] text-muted-foreground px-1 py-0.5">
                  +{job.skills.length - 4}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Card Footer: Detail Link */}
        {applicationAction ? (
          <div className="border-t border-primary/10 pt-3">{applicationAction}</div>
        ) : (
          <div className="flex items-center justify-between gap-3 border-t border-primary/10 pt-3 text-xs text-muted-foreground">
            <span>{job.branchName || 'Chi nhánh'}</span>
            <Link href={targetDetailHref} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 font-semibold text-primary-foreground no-underline shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:no-underline hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none">
              Xem chi tiết <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
        {!applicationAction && onApply && (
          <Button type="button" onClick={() => onApply(job)} isLoading={isApplying}>
            Ứng tuyển
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
