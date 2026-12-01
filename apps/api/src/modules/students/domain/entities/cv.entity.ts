import {
  CertificationItemDto,
  CvFileAssetSummaryDto,
  EducationItemDto,
  ExperienceItemDto,
  ProjectItemDto,
} from '@campusjob/contracts';

/**
 * Domain Entity đại diện cho CV của sinh viên (Module M02)
 */
export class CvEntity {
  constructor(
    public readonly maCV: string,
    public readonly maHoSo: string,
    public readonly maTaiKhoan: string,
    public readonly tenCV: string,
    public readonly tomTat: string | null = null,
    public readonly macDinh: boolean = false,
    public readonly duongDanTep: string | null = null,
    public readonly kyNang: string[] = [],
    public readonly hocVan: EducationItemDto[] = [],
    public readonly kinhNghiem: ExperienceItemDto[] = [],
    public readonly duAn: ProjectItemDto[] = [],
    public readonly chungChi: CertificationItemDto[] = [],
    public readonly thoiDiemTao: Date = new Date(),
    public readonly thoiDiemCapNhat: Date = new Date(),
    public readonly maTep: string | null = null,
    public readonly fileAsset: CvFileAssetSummaryDto | null = null,
  ) {}
}
