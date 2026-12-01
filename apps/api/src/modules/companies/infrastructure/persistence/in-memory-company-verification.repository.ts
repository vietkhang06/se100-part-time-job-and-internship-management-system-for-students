import {
  CompanyVerificationStatus,
  DocumentType,
} from '@campusjob/contracts';
import {
  ICompanyVerificationRepository,
  VerificationRecord,
} from '../../domain/repositories/company-verification.repository.interface';

export class InMemoryCompanyVerificationRepository
  implements ICompanyVerificationRepository
{
  public verifications: Map<string, VerificationRecord> = new Map();
  private seq = 0;

  async createVerification(data: {
    maDoanhNghiep: string;
    trangThai?: CompanyVerificationStatus;
    documents?: { maTep: string; loaiTaiLieu?: DocumentType }[];
  }): Promise<VerificationRecord> {
    const id = `verif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    this.seq++;
    const now = new Date(Date.now() + this.seq);
    const record: VerificationRecord = {
      maHoSoXacThuc: id,
      maDoanhNghiep: data.maDoanhNghiep,
      maNguoiDuyet: null,
      trangThai: data.trangThai ?? CompanyVerificationStatus.PENDING_REVIEW,
      lyDoTuChoi: null,
      thoiDiemGuiDuyet: now,
      thoiDiemDuyet: null,
      thoiDiemTao: now,
      thoiDiemCapNhat: now,
      documents: (data.documents ?? []).map((d, index) => ({
        maTaiLieu: `doc-${Date.now()}-${index}`,
        maHoSoXacThuc: id,
        maTep: d.maTep,
        loaiTaiLieu: d.loaiTaiLieu ?? DocumentType.BUSINESS_LICENSE,
        thoiDiemTao: now,
        fileAsset: {
          maTep: d.maTep,
          tenGoc: 'license.pdf',
          loaiMime: 'application/pdf',
          kichThuocByte: 1024,
          thoiDiemTaiLen: now,
        },
      })),
    };
    this.verifications.set(id, record);
    return record;
  }

  async findLatestByCompanyId(
    maDoanhNghiep: string,
  ): Promise<VerificationRecord | null> {
    const matching: VerificationRecord[] = [];
    for (const v of this.verifications.values()) {
      if (v.maDoanhNghiep === maDoanhNghiep) {
        matching.push(v);
      }
    }
    matching.sort(
      (a, b) => b.thoiDiemGuiDuyet.getTime() - a.thoiDiemGuiDuyet.getTime(),
    );
    return matching[0] ?? null;
  }

  async findAllByCompanyId(maDoanhNghiep: string): Promise<VerificationRecord[]> {
    const matching: VerificationRecord[] = [];
    for (const v of this.verifications.values()) {
      if (v.maDoanhNghiep === maDoanhNghiep) {
        matching.push(v);
      }
    }
    return matching.sort(
      (a, b) => b.thoiDiemGuiDuyet.getTime() - a.thoiDiemGuiDuyet.getTime(),
    );
  }

  async recordDecision(data: {
    maHoSoXacThuc: string;
    maNguoiDuyet: string;
    trangThai: CompanyVerificationStatus;
    lyDoTuChoi?: string | null;
  }): Promise<VerificationRecord> {
    const record = this.verifications.get(data.maHoSoXacThuc);
    if (!record) {
      throw new Error(`Verification record ${data.maHoSoXacThuc} not found`);
    }
    record.maNguoiDuyet = data.maNguoiDuyet;
    record.trangThai = data.trangThai;
    record.lyDoTuChoi = data.lyDoTuChoi ?? null;
    record.thoiDiemDuyet = new Date();
    record.thoiDiemCapNhat = new Date();
    this.verifications.set(record.maHoSoXacThuc, record);
    return record;
  }
}
