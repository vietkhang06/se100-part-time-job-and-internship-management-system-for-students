'use client';

import * as React from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Textarea } from '@/components/ui/textarea';
import { StarRatingInput } from '@/components/reviews/star-rating';
import { createReview } from '@/lib/reviews-api';
import { getM05ErrorMessage } from '@/lib/m05-labels';

const COMMENT_MAX = 2000;

export interface ReviewFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Hồ sơ ứng tuyển (đã có kết quả cuối) làm căn cứ đánh giá. */
  applicationId: string;
  companyName?: string;
  hadInterview?: boolean;
  onSubmitted?: () => void;
}

/**
 * Hộp thoại đánh giá trải nghiệm tuyển dụng (UC46). Nhúng vào trang Lịch sử ứng tuyển cho các hồ sơ đã có kết quả
 * cuối bằng cách truyền applicationId.
 */
export function ReviewFormDialog({ isOpen, onClose, applicationId, companyName, hadInterview = false, onSubmitted }: ReviewFormDialogProps) {
  const [rating, setRating] = React.useState(0);
  const [jobClarityRating, setJobClarityRating] = React.useState(0);
  const [communicationRating, setCommunicationRating] = React.useState(0);
  const [termsTransparencyRating, setTermsTransparencyRating] = React.useState(0);
  const [interviewExperienceRating, setInterviewExperienceRating] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [ratingError, setRatingError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setRating(0);
      setJobClarityRating(0);
      setCommunicationRating(0);
      setTermsTransparencyRating(0);
      setInterviewExperienceRating(0);
      setComment('');
      setRatingError(null);
      setFormError(null);
      setDone(false);
    }
  }, [isOpen]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (jobClarityRating < 1 || communicationRating < 1 || termsTransparencyRating < 1 || (hadInterview && interviewExperienceRating < 1)) {
      setRatingError('Vui lòng chấm điểm tổng thể và từng tiêu chí áp dụng.');
      return;
    }
    if (rating < 1) {
      setRatingError('Vui lòng chọn số sao.');
      return;
    }
    setRatingError(null);
    setFormError(null);
    setIsSubmitting(true);
    try {
      await createReview({ applicationId, rating, jobClarityRating, communicationRating, termsTransparencyRating,
        ...(hadInterview ? { interviewExperienceRating } : {}), comment: comment.trim() || undefined });
      setDone(true);
      onSubmitted?.();
    } catch (error) {
      setFormError(getM05ErrorMessage(error, 'Không thể gửi đánh giá. Vui lòng thử lại.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Đánh giá trải nghiệm tuyển dụng"
      description={companyName}
    >
      {done ? (
        <div className="space-y-4">
          <Alert variant="success" title="Đã gửi đánh giá">
            Cảm ơn bạn. Đánh giá sẽ hiển thị ẩn danh trên trang doanh nghiệp.
          </Alert>
          <Button type="button" onClick={onClose}>
            Đóng
          </Button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          {formError && <Alert variant="destructive">{formError}</Alert>}
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-foreground">Trải nghiệm tuyển dụng tổng thể</p>
            <StarRatingInput value={rating} onChange={setRating} disabled={isSubmitting} label="Điểm trải nghiệm tuyển dụng tổng thể" />
            {ratingError && <p className="text-xs text-destructive">{ratingError}</p>}
          </div>
          <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
            <div>
              <h3 className="font-semibold">Chấm theo trải nghiệm thực tế</h3>
              <p className="mt-1 text-sm text-muted-foreground">Đánh giá quá trình ứng tuyển, không phải môi trường làm việc sau khi được nhận.</p>
            </div>
            <RatingCriterion label="Tin tuyển dụng rõ ràng và đúng mô tả" value={jobClarityRating} onChange={setJobClarityRating} disabled={isSubmitting} />
            <RatingCriterion label="Giao tiếp và phản hồi của nhà tuyển dụng" value={communicationRating} onChange={setCommunicationRating} disabled={isSubmitting} />
            <RatingCriterion label="Minh bạch về lương, ca làm và điều kiện" value={termsTransparencyRating} onChange={setTermsTransparencyRating} disabled={isSubmitting} />
            {hadInterview && <RatingCriterion label="Tổ chức và trải nghiệm phỏng vấn" value={interviewExperienceRating} onChange={setInterviewExperienceRating} disabled={isSubmitting} />}
            <p className="text-xs text-muted-foreground">1 sao: rất chưa tốt · 5 sao: rất tốt</p>
          </div>
          <Textarea
            label="Nhận xét (không bắt buộc)"
            placeholder="Chia sẻ điều hữu ích về quá trình ứng tuyển. Tránh ghi tên, số điện thoại hoặc thông tin riêng tư của người khác."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            disabled={isSubmitting}
            maxLength={COMMENT_MAX}
          />
          <div className="flex gap-2">
            <Button type="submit" isLoading={isSubmitting}>
              Gửi đánh giá
            </Button>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Hủy
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function RatingCriterion({ label, value, onChange, disabled }: { label: string; value: number; onChange: (value: number) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-2">
        <StarRatingInput value={value} onChange={onChange} disabled={disabled} label={label} />
        <span className="w-8 text-right text-xs text-muted-foreground">{value ? `${value}/5` : '—'}</span>
      </div>
    </div>
  );
}
