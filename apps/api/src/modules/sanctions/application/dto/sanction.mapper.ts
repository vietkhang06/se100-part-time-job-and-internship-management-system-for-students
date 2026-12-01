import { SanctionDetailDto, SanctionDto } from '@campusjob/contracts';
import { SanctionEntity, SanctionEventProps } from '../../domain/entities/sanction.entity';

export function toSanctionDto(s: SanctionEntity, now: Date = new Date()): SanctionDto {
  return {
    maCheTai: s.maCheTai,
    maBaoCao: s.maBaoCao,
    loaiDoiTuong: s.loaiDoiTuong,
    maDoiTuong: s.maDoiTuong,
    loaiCheTai: s.loaiCheTai,
    trangThai: s.effectiveStatus(now),
    lyDo: s.lyDo,
    thoiGianApDung: s.thoiGianApDung.toISOString(),
    thoiDiemHetHan: s.thoiDiemHetHan ? s.thoiDiemHetHan.toISOString() : null,
    maNguoiQuyetDinh: s.maNguoiQuyetDinh,
    thoiDiemThuHoi: s.thoiDiemThuHoi ? s.thoiDiemThuHoi.toISOString() : null,
    lyDoThuHoi: s.lyDoThuHoi,
    thoiDiemTao: s.thoiDiemTao.toISOString(),
  };
}

export function toSanctionDetailDto(
  s: SanctionEntity,
  events: SanctionEventProps[],
  now: Date = new Date(),
): SanctionDetailDto {
  return {
    ...toSanctionDto(s, now),
    events: events.map((e) => ({
      maSuKien: e.maSuKien,
      hanhDong: e.hanhDong,
      maNguoiThucHien: e.maNguoiThucHien,
      ghiChu: e.ghiChu,
      thoiDiemTao: e.thoiDiemTao.toISOString(),
    })),
  };
}
