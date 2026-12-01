import { CvEntity } from '../entities/cv.entity';
import {
  CertificationItemDto,
  EducationItemDto,
  ExperienceItemDto,
  ProjectItemDto,
} from '@campusjob/contracts';

export const CV_REPOSITORY_TOKEN = Symbol('CV_REPOSITORY_TOKEN');

export interface CreateCvData {
  maHoSo: string;
  tenCV: string;
  tomTat?: string | null;
  macDinh?: boolean;
  duongDanTep?: string | null;
  maTep?: string | null;
  kyNang?: string[];
  hocVan?: EducationItemDto[];
  kinhNghiem?: ExperienceItemDto[];
  duAn?: ProjectItemDto[];
  chungChi?: CertificationItemDto[];
}

export interface UpdateCvData {
  tenCV?: string;
  tomTat?: string | null;
  macDinh?: boolean;
  duongDanTep?: string | null;
  maTep?: string | null;
  kyNang?: string[];
  hocVan?: EducationItemDto[];
  kinhNghiem?: ExperienceItemDto[];
  duAn?: ProjectItemDto[];
  chungChi?: CertificationItemDto[];
}

export interface ICvRepository {
  findByStudentProfileId(maHoSo: string): Promise<CvEntity[]>;
  findById(id: string): Promise<CvEntity | null>;
  countByStudentProfileId(maHoSo: string): Promise<number>;
  create(data: CreateCvData): Promise<CvEntity>;
  update(id: string, data: UpdateCvData): Promise<CvEntity>;
  setDefault(maHoSo: string, maCV: string): Promise<void>;
  delete(id: string): Promise<void>;
  findDefaultByStudentProfileId(maHoSo: string): Promise<CvEntity | null>;
  findLatestByStudentProfileId(
    maHoSo: string,
    excludeId?: string,
  ): Promise<CvEntity | null>;
  isCvInUse(maCV: string): Promise<boolean>;
}
