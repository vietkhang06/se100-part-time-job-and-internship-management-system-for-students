import * as React from 'react';
import Link from 'next/link';
import { IdentityImage } from '@/components/ui/identity-image';
import { MapPin, Globe, Briefcase, ArrowRight } from 'lucide-react';
import type { PublicCompanyDto } from '@campusjob/contracts';
import { Card, CardContent } from '@/components/ui/card';
import { VerifiedIndicator } from '@/components/ui/verified-indicator';

export interface CompanyCardProps {
  company: PublicCompanyDto;
}

export function CompanyCard({ company }: CompanyCardProps) {
  return (
    <Card className="group relative isolate z-0 flex h-full flex-col justify-between overflow-visible rounded-2xl border-primary/20 bg-gradient-to-br from-card via-card to-blue-50/70 p-0 shadow-sm transition duration-300 ease-out hover:z-20 hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_16px_36px_-24px_rgba(37,99,235,0.48)] motion-reduce:transform-none motion-reduce:transition-none dark:to-blue-950/20">
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl">
        <div className="absolute right-0 top-0 size-36 rounded-full bg-blue-400/10 blur-2xl transition duration-500 group-hover:bg-blue-400/20 motion-reduce:transition-none" />
      </div>
      <CardContent className="relative z-10 flex h-full flex-col justify-between gap-3.5 p-4">
        <div>
          {/* Header row: Name & Verified badge */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <IdentityImage name={company.name} src={company.logoUrl} className="size-10 rounded-lg shadow-sm ring-1 ring-primary/20" square />
              <div className="min-w-0">
                <Link
                  href={`/companies/${company.id}`}
                  className="line-clamp-1 font-bold text-base text-foreground no-underline transition-colors duration-200 hover:text-primary hover:no-underline"
                >
                  {company.name}
                </Link>
                {company.industry && (
                  <p className="text-xs text-muted-foreground">{company.industry}</p>
                )}
              </div>
            </div>

            <VerifiedIndicator />
          </div>

          {/* Description */}
          {company.description && (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground line-clamp-2">
              {company.description}
            </p>
          )}

          {/* Metadata */}
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
            {company.address && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100/80 px-2.5 py-1 text-blue-950 dark:bg-blue-950/60 dark:text-blue-100">
                <MapPin className="size-3 shrink-0 text-primary" />
                <span className="truncate max-w-[200px]">{company.address}</span>
              </span>
            )}
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-100/80 px-2.5 py-1 text-blue-950 no-underline transition duration-200 hover:bg-blue-200/80 hover:text-blue-950 hover:no-underline dark:bg-blue-950/60 dark:text-blue-100 dark:hover:bg-blue-900/70 dark:hover:text-blue-100"
              >
                <Globe className="size-3.5 shrink-0" />
                <span className="truncate max-w-[150px]">{company.website.replace(/^https?:\/\//, '')}</span>
              </a>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-primary/10 pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Briefcase className="w-3.5 h-3.5" />
            Xem các vị trí tuyển dụng
          </span>
          <Link
            href={`/companies/${company.id}`}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 font-semibold text-primary-foreground no-underline shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:no-underline hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none"
          >
            Chi tiết <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
