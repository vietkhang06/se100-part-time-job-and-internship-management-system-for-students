import { StudentProfileDto } from '@campusjob/contracts';
import { StudentProfileEntity } from '../../domain/entities/student-profile.entity';

/** Maps domain StudentProfileEntity to public StudentProfileDto. */
export function mapStudentProfileToDto(
  entity: StudentProfileEntity,
): StudentProfileDto {
  return {
    maHoSo: entity.maHoSo,
    maTaiKhoan: entity.maTaiKhoan,
    hoTen: entity.hoTen,
    email: entity.email,
    soDienThoai: entity.soDienThoai ?? null,
    maSinhVien: entity.maSinhVien ?? null,
    duongDanAnhDaiDien: entity.duongDanAnhDaiDien ?? null,
    truong: entity.truong ?? null,
    chuyenNganh: entity.chuyenNganh ?? null,
    namTotNghiep: entity.namTotNghiep ?? null,
    namHoc: entity.namHoc ?? null,
    trangThaiTimViec: entity.trangThaiTimViec,
    gioiThieu: entity.gioiThieu ?? null,
    kyNang: entity.kyNang,
    daXacMinhTruong: entity.daXacMinhTruong,
    emailTruong: entity.emailTruong ?? null,
    thoiDiemTao: entity.thoiDiemTao?.toISOString() ?? new Date().toISOString(),
    thoiDiemCapNhat: entity.thoiDiemCapNhat?.toISOString() ?? new Date().toISOString(),
  };
}

