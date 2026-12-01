import { JobSeekingStatus } from '@campusjob/contracts';

export class StudentProfileEntity {
  constructor(
    public readonly maHoSo: string,
    public readonly maTaiKhoan: string,
    public readonly hoTen: string,
    public readonly email: string,
    public readonly soDienThoai?: string | null,
    public readonly duongDanAnhDaiDien?: string | null,
    public readonly truong?: string | null,
    public readonly chuyenNganh?: string | null,
    public readonly namTotNghiep?: number | null,
    public readonly trangThaiTimViec: JobSeekingStatus = JobSeekingStatus.ACTIVELY_LOOKING,
    public readonly gioiThieu?: string | null,
    public readonly kyNang: string[] = [],
    public readonly daXacMinhTruong: boolean = false,
    public readonly emailTruong?: string | null,
    public readonly thoiDiemTao?: Date,
    public readonly thoiDiemCapNhat?: Date,
    public readonly maSinhVien?: string | null,
    public readonly namHoc?: number | null,
  ) {}
}
