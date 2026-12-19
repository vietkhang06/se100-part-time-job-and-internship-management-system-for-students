/**
 * Quy tắc đánh giá doanh nghiệp (C-18, DRAFT — UC45/UC46/UC47).
 *
 * "Chỉ được đánh giá sau trạng thái cuối": hồ sơ ứng tuyển phải kết thúc có kết quả.
 * Mặc định tính ACCEPTED và REJECTED; WITHDRAWN (sinh viên tự rút) KHÔNG được đánh giá.
 * Cần Lead/M04 xác nhận lại danh sách này (xem docs/api/REVIEW_API_CONTRACT.md).
 */
export const FINAL_APPLICATION_STATUSES: readonly string[] = ['ACCEPTED', 'REJECTED'];

export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_REPLY_LENGTH = 1000;

export function isFinalApplicationStatus(status: string): boolean {
  return FINAL_APPLICATION_STATUSES.includes(status);
}

export function isValidRating(rating: number): boolean {
  return Number.isInteger(rating) && rating >= MIN_RATING && rating <= MAX_RATING;
}

export const WARNING_MIN_VISIBLE_REVIEWS = 10;
export const WARNING_ONE_STAR_PERCENT_THRESHOLD = 30;

/**
 * Kiểm tra ngưỡng cảnh báo đánh giá 1 sao (FIN-M05-04):
 * - Có ít nhất 10 đánh giá công khai (VISIBLE, đã loại trừ đánh giá ẩn).
 * - Tỷ lệ đánh giá 1 sao vượt quá 30% (so sánh số nguyên chính xác: oneStarCount * 100 > visibleReviewCount * 30).
 * Lưu ý: Đây chỉ là điều kiện cảnh báo, KHÔNG tự động đình chỉ doanh nghiệp.
 */
export function isOneStarWarningThresholdMet(
  visibleReviewCount: number,
  visibleOneStarCount: number,
): boolean {
  if (!Number.isInteger(visibleReviewCount) || !Number.isInteger(visibleOneStarCount)) {
    return false;
  }
  if (
    visibleReviewCount < WARNING_MIN_VISIBLE_REVIEWS ||
    visibleOneStarCount < 0 ||
    visibleOneStarCount > visibleReviewCount
  ) {
    return false;
  }
  return visibleOneStarCount * 100 > visibleReviewCount * WARNING_ONE_STAR_PERCENT_THRESHOLD;
}
