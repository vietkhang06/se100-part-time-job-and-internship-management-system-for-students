'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { RoleGate } from '@/components/m05/role-gate';
import { MyReportsList } from '@/components/reports/my-reports-page';
import {
  REPORT_TARGETS_BY_ROLE,
  REPORT_UUID_PATTERN,
  ViolationReportForm,
} from '@/components/reports/violation-report-form';
import { useAuth } from '@/lib/auth-context';
import { getM05ErrorMessage } from '@/lib/m05-labels';
import { ReportTargetContextDto, resolveReportTargetContext } from '@/lib/reports-api';

type Tab = 'form' | 'sent';

const TABS: { id: Tab; label: string }[] = [
  { id: 'form', label: 'Gửi báo cáo' },
  { id: 'sent', label: 'Báo cáo đã gửi' },
];

const header = (
  <PageHeader
    title="Báo cáo vi phạm"
  />
);

function HubContent() {
  const params = useSearchParams();
  const { user } = useAuth();
  const role: string = user ? user.role : '';
  const allowedTypes = React.useMemo(() => REPORT_TARGETS_BY_ROLE[role] ?? [], [role]);

  const rawTargetType = params.get('targetType')?.trim() ?? '';
  const rawTargetId = params.get('targetId')?.trim() ?? '';
  const hasContextParams = Boolean(rawTargetType || rawTargetId);
  const hasValidContextFormat =
    Boolean(rawTargetType) &&
    Boolean(rawTargetId) &&
    allowedTypes.includes(rawTargetType) &&
    REPORT_UUID_PATTERN.test(rawTargetId);

  const [tab, setTab] = React.useState<Tab>(params.get('tab') === 'sent' ? 'sent' : 'form');
  const [submitted, setSubmitted] = React.useState(false);
  const [resolvedTarget, setResolvedTarget] = React.useState<ReportTargetContextDto | null>(null);
  const [resolving, setResolving] = React.useState(false);
  const [resolveError, setResolveError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSubmitted(false);
    setResolvedTarget(null);
    setResolveError(null);

    if (!hasContextParams || !hasValidContextFormat) {
      setResolving(false);
      return;
    }

    let cancelled = false;
    setResolving(true);
    resolveReportTargetContext(rawTargetType, rawTargetId)
      .then((dto) => {
        if (!cancelled) {
          setResolvedTarget(dto);
          setResolveError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setResolvedTarget(null);
          setResolveError(getM05ErrorMessage(err, 'Không thể xác thực đối tượng cần báo cáo.'));
        }
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasContextParams, hasValidContextFormat, rawTargetType, rawTargetId]);

  return (
    <div className="space-y-6">
      {header}

      <div role="tablist" aria-label="Báo cáo vi phạm" className="flex gap-1 border-b border-border">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab === item.id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Biểu mẫu được giữ nguyên (chỉ ẩn) khi chuyển tab để không mất nội dung đang nhập. */}
      <div className={tab === 'form' ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : 'hidden'}>
        {submitted ? (
          <Card className="space-y-4 p-6">
            <Alert variant="success" title="Đã gửi báo cáo">
              Cảm ơn bạn. Báo cáo sẽ được Kiểm duyệt viên thẩm tra; bạn có thể theo dõi trạng thái ở tab "Báo cáo đã
              gửi".
            </Alert>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => setTab('sent')}>
                Xem báo cáo đã gửi
              </Button>
            </div>
          </Card>
        ) : !hasContextParams ? (
          <Alert title="Chọn đối tượng từ ngữ cảnh">
            {role === 'EMPLOYER'
              ? 'Mở hồ sơ ứng viên hoặc đánh giá mà bạn được quyền xem, rồi chọn Báo cáo vi phạm tại đối tượng đó.'
              : 'Mở trang chi tiết doanh nghiệp, tin tuyển dụng hoặc đánh giá mà bạn muốn báo cáo, rồi nhấn nút Báo cáo vi phạm tại đó.'}
          </Alert>
        ) : !hasValidContextFormat ? (
          <Alert variant="destructive" title="Ngữ cảnh báo cáo không hợp lệ">
            Loại đối tượng hoặc mã đối tượng không hợp lệ với vai trò của bạn. Vui lòng mở lại từ trang chi tiết đối tượng.
          </Alert>
        ) : resolving ? (
          <Card className="flex justify-center p-8">
            <Spinner />
          </Card>
        ) : resolveError || !resolvedTarget ? (
          <Alert variant="destructive" title="Không thể mở biểu mẫu báo cáo">
            {resolveError ?? 'Không tìm thấy đối tượng cần báo cáo.'}
          </Alert>
        ) : (
          <Card className="p-6">
            <ViolationReportForm
              key={`${resolvedTarget.targetType}:${resolvedTarget.targetId}`}
              fixedTarget={resolvedTarget}
              allowedTypes={allowedTypes}
              onSubmitted={() => setSubmitted(true)}
            />
          </Card>
        )}
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Hỗ trợ báo cáo</h2>
          <details><summary className="cursor-pointer font-medium">Hướng dẫn sử dụng</summary><p className="mt-2">Mở trang đối tượng cần báo cáo, nhấn nút Báo cáo, nêu lý do cụ thể và kiểm tra nội dung trước khi gửi. Theo dõi kết quả tại Báo cáo đã gửi.</p></details>
          <details><summary className="cursor-pointer font-medium">Cách chọn đối tượng</summary><p className="mt-2">Dùng nút báo cáo trên trang chi tiết doanh nghiệp, tin tuyển dụng, hồ sơ ứng viên hoặc đánh giá. Hệ thống tự điền đúng đối tượng bạn đang xem.</p></details>
          <details><summary className="cursor-pointer font-medium">Xem ví dụ bằng chứng</summary><p className="mt-2">Dùng đường dẫn ảnh hoặc tài liệu mô tả hành vi vi phạm, tránh chứa thông tin cá nhân không liên quan. Tối đa 5 đường dẫn, nội dung từ 20 đến 2.000 ký tự.</p></details>
        </Card>
      </div>

      {tab === 'sent' && <MyReportsList />}
    </div>
  );
}

/**
 * Trang "Gửi báo cáo vi phạm" ở thanh bên (UC49 + UC48): tab "Gửi báo cáo" và tab "Báo cáo đã gửi".
 * Các trang khác có thể trỏ tới đây kèm `?targetType=...&targetId=<uuid>` để xác thực và điền sẵn đối tượng,
 * hoặc `?tab=sent` để mở thẳng danh sách báo cáo đã gửi.
 */
export function ReportsHubPage() {
  return (
    <RoleGate roles={['STUDENT', 'EMPLOYER']} header={header}>
      {/* useSearchParams cần Suspense để `next build` không báo lỗi prerender. */}
      <React.Suspense
        fallback={
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        }
      >
        <HubContent />
      </React.Suspense>
    </RoleGate>
  );
}
