import { CvDto, CvListItemDto } from '@campusjob/contracts';
import { CvEntity } from '../../domain/entities/cv.entity';

/** Maps CvEntity to full CvDto consistently across use cases. */
export function mapCvToDto(
  cv: CvEntity,
  maHoSo: string = cv.maHoSo,
  maTaiKhoan: string = cv.maTaiKhoan,
): CvDto {
  return {
    maCV: cv.maCV,
    maHoSo,
    maTaiKhoan,
    tenCV: cv.tenCV,
    tomTat: cv.tomTat,
    macDinh: cv.macDinh,
    duongDanTep: cv.duongDanTep,
    maTep: cv.maTep ?? null,
    fileAsset: cv.fileAsset ?? null,
    hocVan: cv.hocVan,
    kinhNghiem: cv.kinhNghiem,
    kyNang: cv.kyNang,
    duAn: cv.duAn,
    chungChi: cv.chungChi,
    thoiDiemTao: cv.thoiDiemTao.toISOString(),
    thoiDiemCapNhat: cv.thoiDiemCapNhat.toISOString(),
  };
}

/** Maps CvEntity to lightweight CvListItemDto for CV listing. */
export function mapCvToListItemDto(cv: CvEntity): CvListItemDto {
  return {
    maCV: cv.maCV,
    tenCV: cv.tenCV,
    macDinh: cv.macDinh,
    duongDanTep: cv.duongDanTep,
    maTep: cv.maTep ?? null,
    fileAsset: cv.fileAsset ?? null,
    kyNang: cv.kyNang,
    thoiDiemTao: cv.thoiDiemTao.toISOString(),
    thoiDiemCapNhat: cv.thoiDiemCapNhat.toISOString(),
  };
}

