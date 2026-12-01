'use client';

import * as React from 'react';
import type { ViolationReportDetailDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { getReportForReview } from '@/lib/reports-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import {
  REPORT_STATUS_LABEL,
  REPORT_STATUS_VARIANT,
  VIOLATION_REASON_LABEL,
  VIOLATION_TARGET_LABEL,
  formatDateTime,
  isSafeHttpUrl,
} from '@/lib/m05-labels';

/** Nội dung báo cáo cho người thẩm tra/phán quyết: lý do, mô tả, bằng chứng (UC52, UC59). */
export function ReportDetailView({ report }: { report: ViolationReportDetailDto }) {
  return (
    <div className="space-y-3 rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{VIOLATION_TARGET_LABEL[report.loaiDoiTuong] ?? report.loaiDoiTuong}</Badge>
        <Badge variant={REPORT_STATUS_VARIANT[report.trangThai] ?? 'outline'}>
          {REPORT_STATUS_LABEL[report.trangThai] ?? report.trangThai}
        </Badge>
        <span className="font-medium">{VIOLATION_REASON_LABEL[report.loaiViPham] ?? report.loaiViPham}</span>
      </div>
      {report.tenDoiTuong && <p className="text-muted-foreground">Đối tượng: {report.tenDoiTuong}</p>}
      <p className="whitespace-pre-wrap break-words text-foreground">{report.noiDung}</p>

      <div>
        <p className="text-xs font-semibold text-foreground/80">Bằng chứng ({report.soMinhChung})</p>
        {report.minhChung.length === 0 ? (
          <p className="text-muted-foreground">Báo cáo chưa kèm bằng chứng.</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5">
            {report.minhChung.map((item) => (
              <li key={item.maMinhChung} className="break-all">
                {isSafeHttpUrl(item.duongDanThamChieu) ? (
                  <a href={item.duongDanThamChieu} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    {item.duongDanThamChieu}
                  </a>
                ) : (
                  <span>{item.duongDanThamChieu ?? '—'}</span>
                )}
                {item.ghiChu && <span className="text-muted-foreground"> — {item.ghiChu}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Gửi lúc {formatDateTime(report.thoiDiemGui)}
        {report.thoiDiemKiemDuyet ? ` · Thẩm tra lúc ${formatDateTime(report.thoiDiemKiemDuyet)}` : ''}
      </p>
    </div>
  );
}

/** Tải báo cáo theo id rồi hiển thị; dùng trong hộp chi tiết kiểm duyệt (UC52). */
export function ReportDetailLoader({ maBaoCao }: { maBaoCao: string }) {
  const load = React.useCallback(() => getReportForReview(maBaoCao), [maBaoCao]);
  const { data, isLoading, error } = useAsyncResource(load, true, 'Không thể tải nội dung báo cáo.');

  if (isLoading && !data) {
    return (
      <div className="flex justify-center py-4">
        <Spinner />
      </div>
    );
  }
  if (error) {
    return <Alert variant="destructive">{error}</Alert>;
  }
  return data ? <ReportDetailView report={data} /> : null;
}
