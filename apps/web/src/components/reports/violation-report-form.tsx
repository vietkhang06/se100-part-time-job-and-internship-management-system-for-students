'use client';

import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  createReport,
  isValidReportTargetContext,
  REPORT_TARGETS_BY_ROLE,
  REPORT_UUID_PATTERN,
  type ReportTargetContext,
} from '@/lib/reports-api';
import {
  VIOLATION_REASON_LABEL,
  VIOLATION_TARGET_LABEL,
  getM05ErrorMessage,
} from '@/lib/m05-labels';

const DESCRIPTION_MIN = 20;
const DESCRIPTION_MAX = 2000;
const MAX_EVIDENCE = 5;

export {
  isValidReportTargetContext,
  REPORT_TARGETS_BY_ROLE,
  REPORT_UUID_PATTERN,
  type ReportTargetContext,
};

export interface ViolationReportFormProps {
  /** Đối tượng cố định được truyền từ ngữ cảnh (không cho phép nhập hoặc sửa UUID thủ công). */
  fixedTarget?: ReportTargetContext;
  /** Các loại đối tượng vai trò hiện tại được phép báo cáo. */
  allowedTypes?: string[];
  onSubmitted?: () => void;
  onCancel?: () => void;
}

interface FormErrors {
  reason?: string;
  description?: string;
  evidence?: string;
  form?: string;
}

/** Biểu mẫu báo cáo vi phạm theo ngữ cảnh (UC49), dùng cho cả hộp thoại nhúng lẫn trang báo cáo. */
export function ViolationReportForm({
  fixedTarget,
  allowedTypes = [],
  onSubmitted,
  onCancel,
}: ViolationReportFormProps) {
  const [reason, setReason] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [evidenceUrls, setEvidenceUrls] = React.useState<string[]>([]);
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const submittingRef = React.useRef(false);
  const sessionIdRef = React.useRef(0);
  const targetKey = fixedTarget ? `${fixedTarget.targetType}:${fixedTarget.targetId}` : '';

  React.useEffect(() => {
    sessionIdRef.current += 1;
    setReason('');
    setDescription('');
    setEvidenceUrls([]);
    setErrors({});
    setIsSubmitting(false);
    submittingRef.current = false;
    return () => {
      sessionIdRef.current += 1;
    };
  }, [targetKey]);

  if (!isValidReportTargetContext(fixedTarget, allowedTypes)) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive" title="Ngữ cảnh báo cáo không hợp lệ">
          Không xác định được đối tượng hợp lệ để báo cáo. Vui lòng mở trang chi tiết của đối tượng cần báo cáo và nhấn nút Báo cáo vi phạm tại đó.
        </Alert>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Đóng
          </Button>
        )}
      </div>
    );
  }

  const targetTypeLabel = VIOLATION_TARGET_LABEL[fixedTarget.targetType] ?? fixedTarget.targetType;
  const targetDisplayName = fixedTarget.targetLabel?.trim() || targetTypeLabel;

  const validate = (): boolean => {
    const next: FormErrors = {};
    if (!reason) next.reason = 'Vui lòng chọn lý do báo cáo.';
    const text = description.trim();
    if (text.length < DESCRIPTION_MIN) {
      next.description = `Mô tả chi tiết cần ít nhất ${DESCRIPTION_MIN} ký tự (không tính khoảng trắng thừa).`;
    } else if (text.length > DESCRIPTION_MAX) {
      next.description = `Mô tả chi tiết tối đa ${DESCRIPTION_MAX} ký tự.`;
    }
    const filled = evidenceUrls.map((u) => u.trim()).filter(Boolean);
    if (filled.some((u) => !/^https?:\/\/\S+$/i.test(u))) {
      next.evidence = 'Bằng chứng phải là đường dẫn bắt đầu bằng http:// hoặc https://.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || isSubmitting || !validate()) return;

    const submittedSession = sessionIdRef.current;
    const submittedTarget = {
      targetType: fixedTarget.targetType,
      targetId: fixedTarget.targetId,
    };

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrors((prev) => ({ ...prev, form: undefined }));
    try {
      const evidence = evidenceUrls
        .map((u) => u.trim())
        .filter(Boolean)
        .map((url) => ({ url }));
      await createReport({
        targetType: submittedTarget.targetType,
        targetId: submittedTarget.targetId,
        reason,
        description: description.trim(),
        evidence: evidence.length > 0 ? evidence : undefined,
      });
      if (sessionIdRef.current !== submittedSession) return;
      onSubmitted?.();
    } catch (error) {
      if (sessionIdRef.current !== submittedSession) return;
      setErrors({ form: getM05ErrorMessage(error, 'Không thể gửi báo cáo. Vui lòng thử lại.') });
    } finally {
      if (sessionIdRef.current === submittedSession) {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      {errors.form && <Alert variant="destructive">{errors.form}</Alert>}

      <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm" data-testid="report-target-context">
        <p className="text-xs font-medium text-muted-foreground">Đối tượng bị báo cáo ({targetTypeLabel})</p>
        <p className="mt-0.5 font-semibold text-foreground break-words">{targetDisplayName}</p>
      </div>

      <Select
        label="Lý do *"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={errors.reason}
        disabled={isSubmitting}
        options={[
          { label: '-- Chọn lý do --', value: '' },
          ...Object.entries(VIOLATION_REASON_LABEL).map(([value, label]) => ({ label, value })),
        ]}
      />

      <Textarea
        label={`Mô tả chi tiết (tối thiểu ${DESCRIPTION_MIN} ký tự) *`}
        placeholder="Nêu rõ sự việc, thời điểm và thiệt hại (nếu có)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        error={errors.description}
        disabled={isSubmitting}
        maxLength={DESCRIPTION_MAX}
      />

      <div className="space-y-2">
        <p className="text-xs font-semibold text-foreground/80">
          Bằng chứng (đường dẫn, tối đa {MAX_EVIDENCE}, không bắt buộc)
        </p>
        {evidenceUrls.map((url, index) => (
          <div key={index} className="flex items-start gap-2">
            <Input
              aria-label={`Bằng chứng ${index + 1}`}
              placeholder="https://..."
              value={url}
              onChange={(e) =>
                setEvidenceUrls((list) => list.map((item, i) => (i === index ? e.target.value : item)))
              }
              disabled={isSubmitting}
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEvidenceUrls((list) => list.filter((_, i) => i !== index))}
              disabled={isSubmitting}
            >
              Xóa
            </Button>
          </div>
        ))}
        {errors.evidence && <p className="text-xs text-destructive">{errors.evidence}</p>}
        {evidenceUrls.length < MAX_EVIDENCE && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEvidenceUrls((list) => [...list, ''])}
            disabled={isSubmitting}
          >
            Thêm bằng chứng
          </Button>
        )}
        <p className="text-xs text-muted-foreground">Chưa hỗ trợ tải tệp lên; hãy dán đường dẫn tới ảnh/tài liệu.</p>
      </div>

      <div className="flex gap-2">
        <Button type="submit" isLoading={isSubmitting} disabled={isSubmitting}>
          Gửi báo cáo
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Hủy
          </Button>
        )}
      </div>
    </form>
  );
}
