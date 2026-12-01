import {
  CompanyVerificationStatus,
  DocumentType,
} from '@campusjob/contracts';

export interface VerificationDocumentRecord {
  maTaiLieu: string;
  maHoSoXacThuc: string;
  maTep: string;
  loaiTaiLieu: DocumentType;
  thoiDiemTao: Date;
  fileAsset?: {
    maTep: string;
    tenGoc: string | null;
    loaiMime: string;
    kichThuocByte: number;
    thoiDiemTaiLen: Date;
  } | null;
}

export interface VerificationRecord {
  maHoSoXacThuc: string;
  maDoanhNghiep: string;
  maNguoiDuyet: string | null;
  trangThai: CompanyVerificationStatus;
  lyDoTuChoi: string | null;
  thoiDiemGuiDuyet: Date;
  thoiDiemDuyet: Date | null;
  thoiDiemTao: Date;
  thoiDiemCapNhat: Date;
  documents: VerificationDocumentRecord[];
}

export const COMPANY_VERIFICATION_REPOSITORY_TOKEN = Symbol(
  'COMPANY_VERIFICATION_REPOSITORY_TOKEN',
);

export interface ICompanyVerificationRepository {
  createVerification(data: {
    maDoanhNghiep: string;
    trangThai?: CompanyVerificationStatus;
    documents?: { maTep: string; loaiTaiLieu?: DocumentType }[];
  }): Promise<VerificationRecord>;
  findLatestByCompanyId(maDoanhNghiep: string): Promise<VerificationRecord | null>;
  findAllByCompanyId(maDoanhNghiep: string): Promise<VerificationRecord[]>;
  recordDecision(data: {
    maHoSoXacThuc: string;
    maNguoiDuyet: string;
    trangThai: CompanyVerificationStatus;
    lyDoTuChoi?: string | null;
  }): Promise<VerificationRecord>;
}
