import { PublicReviewDto, ReviewDto, ReviewReplyDto } from '@campusjob/contracts';
import { ReviewEntity } from '../../domain/entities/review.entity';

function toReplyDto(review: ReviewEntity): ReviewReplyDto | null {
  return review.phanHoiDoanhNghiep
    ? { noiDung: review.phanHoiDoanhNghiep.noiDung, thoiDiemTao: review.phanHoiDoanhNghiep.thoiDiemTao.toISOString() }
    : null;
}

/** Góc nhìn của chính sinh viên đã viết đánh giá. */
export function toReviewDto(review: ReviewEntity): ReviewDto {
  return {
    maDanhGia: review.maDanhGia,
    maPhieu: review.maPhieu,
    maDoanhNghiep: review.maDoanhNghiep,
    soSao: review.soSao,
    noiDung: review.noiDung,
    cheDoHienThi: review.cheDoHienThi,
    thoiDiemTao: review.thoiDiemTao.toISOString(),
    phanHoiDoanhNghiep: toReplyDto(review),
  };
}

/** Dữ liệu công khai: ẩn danh người viết (không có studentId/tên), không lộ trạng thái ẩn. */
export function toPublicReviewDto(review: ReviewEntity): PublicReviewDto {
  return {
    maDanhGia: review.maDanhGia,
    soSao: review.soSao,
    noiDung: review.noiDung,
    thoiDiemTao: review.thoiDiemTao.toISOString(),
    phanHoiDoanhNghiep: toReplyDto(review),
  };
}
