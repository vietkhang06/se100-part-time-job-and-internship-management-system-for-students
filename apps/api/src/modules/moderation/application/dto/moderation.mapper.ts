import { ModerationDecisionDto, ModerationItemDetailDto, ModerationItemDto } from '@campusjob/contracts';
import { ModerationDecisionEntity, ModerationItemEntity } from '../../domain/entities/moderation-item.entity';

export function toItemDto(item: ModerationItemEntity): ModerationItemDto {
  return {
    maMucKiemDuyet: item.maMucKiemDuyet,
    loaiDoiTuong: item.loaiDoiTuong,
    maDoiTuong: item.maDoiTuong,
    vongDuyet: item.vongDuyet,
    trangThai: item.trangThai,
    tomTat: item.tomTat,
    maNguoiGui: item.maNguoiGui,
    maNguoiPhuTrach: item.maNguoiPhuTrach,
    thoiDiemPhanCong: item.thoiDiemPhanCong ? item.thoiDiemPhanCong.toISOString() : null,
    thoiDiemXepHang: item.thoiDiemXepHang.toISOString(),
    thoiDiemQuyetDinh: item.thoiDiemQuyetDinh ? item.thoiDiemQuyetDinh.toISOString() : null,
  };
}

export function toDecisionDto(d: ModerationDecisionEntity): ModerationDecisionDto {
  return {
    maLuotDuyet: d.maLuotDuyet,
    ketQua: d.ketQua,
    lyDo: d.lyDo,
    hanhDongDeXuat: d.hanhDongDeXuat,
    maNguoiDuyet: d.maNguoiDuyet,
    thoiDiem: d.thoiDiem.toISOString(),
    daDongBoDoiTuong: d.isTargetSynced(),
  };
}

export function toItemDetailDto(
  item: ModerationItemEntity,
  decisions: ModerationDecisionEntity[],
): ModerationItemDetailDto {
  return { ...toItemDto(item), decisions: decisions.map(toDecisionDto) };
}
