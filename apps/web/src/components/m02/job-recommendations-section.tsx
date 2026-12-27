'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bookmark, MapPin, Sparkles } from 'lucide-react';
import type { JobRecommendationsResponseDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { saveJob, unsaveJob } from '@/lib/m03-api';
import type { DashboardSourceStatus } from '@/lib/m02-dashboard';
import { formatSalary } from '@/lib/m03-labels';

export interface JobRecommendationsSliceState {
  status: DashboardSourceStatus;
  data: JobRecommendationsResponseDto | null;
  error: string | null;
  stale: boolean;
}

interface JobRecommendationsSectionProps {
  slice: JobRecommendationsSliceState;
  savedJobIds: Set<string>;
  onSavedJobIdsChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onRetry: () => void;
}

export function JobRecommendationsSection({
  slice,
  savedJobIds,
  onSavedJobIdsChange,
  onRetry,
}: JobRecommendationsSectionProps) {
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const items = Array.isArray(slice.data?.items) ? slice.data.items : [];
  const hasPayload = slice.status === 'AVAILABLE' && slice.data !== null;

  const handleToggleSave = async (jobId: string) => {
    setSavingId(jobId);
    setSaveError(null);
    const isSaved = savedJobIds.has(jobId);
    try {
      if (isSaved) {
        await unsaveJob(jobId);
        onSavedJobIdsChange((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
      } else {
        await saveJob(jobId);
        onSavedJobIdsChange((prev) => {
          const next = new Set(prev);
          next.add(jobId);
          return next;
        });
      }
    } catch {
      setSaveError('Không thể cập nhật trạng thái lưu tin tuyển dụng.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section aria-labelledby="uc15-recommendations-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <h2 id="uc15-recommendations-heading" className="text-base font-semibold text-foreground">
            Gợi ý việc làm
          </h2>
          {hasPayload && slice.data?.mode && (
            <Badge variant={slice.data.mode === 'PERSONALIZED' ? 'success' : 'secondary'}>
              {slice.data.mode === 'PERSONALIZED'
                ? 'Cá nhân hóa theo CV mặc định'
                : 'Tin mới nhất'}
            </Badge>
          )}
        </div>
        <Link href="/jobs" className="text-xs font-medium text-primary hover:underline">
          Khám phá tất cả việc làm →
        </Link>
      </div>

      {hasPayload && slice.data?.advisoryNotice && (
        <Alert variant="info">{slice.data.advisoryNotice}</Alert>
      )}
      {hasPayload && slice.data?.ranking && (
        <p className="text-xs text-muted-foreground">
          {slice.data.ranking.mode === 'SEMANTIC_RERANK'
            ? 'Danh sách được sắp xếp lại bằng mô hình ngữ nghĩa; nhãn khớp kỹ năng vẫn là điểm theo quy tắc.'
            : 'Đang xếp hạng theo kỹ năng; không sử dụng mô hình AI cho kết quả này.'}
        </p>
      )}

      {saveError && <Alert variant="destructive">{saveError}</Alert>}

      {slice.stale && items.length > 0 && (
        <ErrorState
          title="Chưa cập nhật được gợi ý việc làm"
          message="Đang hiển thị danh sách đã tải trước đó."
          onRetry={onRetry}
        />
      )}

      {slice.status === 'LOADING' ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : slice.status === 'UNAVAILABLE' || (slice.stale && items.length === 0) ? (
        <ErrorState
          title="Không thể tải gợi ý việc làm"
          message={slice.error || 'Nguồn gợi ý tạm thời gặp sự cố.'}
          onRetry={onRetry}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Hiện chưa có tin tuyển dụng phù hợp"
          description="Hệ thống sẽ hiển thị tin phù hợp ngay khi có tin tuyển dụng công khai đang mở."
          actionLabel="Tìm việc làm"
          onAction={() => {
            window.location.href = '/jobs';
          }}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((item) => {
            const isSaved = savedJobIds.has(item.job.id);
            const isSaving = savingId === item.job.id;
            return (
              <Card key={item.job.id} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="text-base">
                        <Link
                          href={`/jobs/${encodeURIComponent(item.job.id)}`}
                          title={item.job.title}
                          className="line-clamp-2 hover:text-primary hover:underline"
                        >
                          {item.job.title}
                        </Link>
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {item.job.companyName || 'Doanh nghiệp'}
                        {item.job.branchCity ? ` · ${item.job.branchCity}` : ''}
                      </p>
                    </div>
                    <Badge variant={item.matchKind === 'PERSONALIZED' ? 'success' : 'outline'}>
                      {item.matchKind === 'PERSONALIZED'
                        ? `Khớp ${item.matchedRequiredCount}/${item.totalRequiredCount}`
                        : 'Mới nhất'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>
                      {formatSalary(
                        item.job.salaryMin,
                        item.job.salaryMax,
                        item.job.isSalaryNegotiable,
                      )}
                    </span>
                    {item.job.branchCity && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.job.branchCity}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {item.reasons.map((reason) => (
                      <Badge
                        key={`${item.job.id}-${reason.code}`}
                        variant={reason.code === 'RECENT_FALLBACK' ? 'secondary' : 'outline'}
                      >
                        {reason.label}
                      </Badge>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={isSaved ? 'secondary' : 'outline'}
                      disabled={isSaving}
                      onClick={() => void handleToggleSave(item.job.id)}
                    >
                      <Bookmark className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      {isSaved ? 'Đã lưu' : 'Lưu tin'}
                    </Button>
                    <Link
                      href={`/jobs/${encodeURIComponent(item.job.id)}`}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Xem &amp; Ứng tuyển →
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
