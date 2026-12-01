import { ViolationReportDetailDto, ViolationReportDto } from '@campusjob/contracts';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';

export function toReportDto(r: ViolationReportEntity): ViolationReportDto {
  return {
    maBaoCao: r.maBaoCao,
    loaiDoiTuong: r.loaiDoiTuong,
    maDoiTuong: r.maDoiTuong,
    tenDoiTuong: r.tenDoiTuong,
    loaiViPham: r.loaiViPham,
    noiDung: r.noiDung,
    trangThai: r.trangThai,
    soMinhChung: r.minhChung.length,
    minhChung: r.minhChung.map((e) => ({ maMinhChung: e.maMinhChung, loaiMinhChung: e.loaiMinhChung, duongDanThamChieu: e.duongDanThamChieu, ghiChu: e.ghiChu })),
    thoiDiemGui: r.thoiDiemGui.toISOString(),
    thoiDiemKiemDuyet: r.thoiDiemKiemDuyet ? r.thoiDiemKiemDuyet.toISOString() : null,
    thoiDiemXuLy: r.thoiDiemXuLy ? r.thoiDiemXuLy.toISOString() : null,
  };
}

export function toReportDetailDto(r: ViolationReportEntity): ViolationReportDetailDto {
  return { ...toReportDto(r), maNguoiBaoCao: r.maNguoiBaoCao };
}
