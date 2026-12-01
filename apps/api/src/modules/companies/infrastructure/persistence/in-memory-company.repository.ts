import {
  ICompanyRepository,
  PublicCompanyWithDetails,
  SearchPublicCompaniesOptions,
} from '../../domain/repositories/company.repository.interface';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { CompanyVerificationStatus } from '@campusjob/contracts';

export class InMemoryCompanyRepository implements ICompanyRepository {
  public companies: Map<string, CompanyEntity> = new Map();

  async findById(id: string): Promise<CompanyEntity | null> {
    const found = this.companies.get(id);
    return found ? this.clone(found) : null;
  }

  async findByTaxId(maSoThue: string): Promise<CompanyEntity | null> {
    for (const c of this.companies.values()) {
      if (c.maSoThue === maSoThue) {
        return this.clone(c);
      }
    }
    return null;
  }

  async save(company: CompanyEntity): Promise<CompanyEntity> {
    this.companies.set(company.maDoanhNghiep, this.clone(company));
    return this.clone(company);
  }

  async create(data: {
    tenDoanhNghiep: string;
    maSoThue: string;
    tenPhapLy?: string | null;
    tenNguoiDaiDien?: string | null;
    trangWeb?: string | null;
    linhVuc?: string | null;
    quyMoNhanSu?: string | null;
    moTa?: string | null;
    duongDanLogo?: string | null;
    emailLienHe?: string | null;
    dienThoaiLienHe?: string | null;
    diaChi?: string | null;
    trangThaiXacThuc: string;
  }): Promise<CompanyEntity> {
    const id = `company-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const entity = new CompanyEntity({
      maDoanhNghiep: id,
      tenDoanhNghiep: data.tenDoanhNghiep,
      maSoThue: data.maSoThue,
      tenPhapLy: data.tenPhapLy ?? null,
      tenNguoiDaiDien: data.tenNguoiDaiDien ?? null,
      trangWeb: data.trangWeb ?? null,
      linhVuc: data.linhVuc ?? null,
      quyMoNhanSu: data.quyMoNhanSu ?? null,
      moTa: data.moTa ?? null,
      duongDanLogo: data.duongDanLogo ?? null,
      emailLienHe: data.emailLienHe ?? null,
      dienThoaiLienHe: data.dienThoaiLienHe ?? null,
      diaChi: data.diaChi ?? null,
      trangThaiXacThuc: data.trangThaiXacThuc as CompanyVerificationStatus,
    });
    this.companies.set(id, entity);
    return this.clone(entity);
  }

  async searchPublic(
    options: SearchPublicCompaniesOptions,
  ): Promise<{ companies: CompanyEntity[]; total: number }> {
    let matched = Array.from(this.companies.values()).filter((c) => {
      if (c.trangThaiXacThuc !== CompanyVerificationStatus.VERIFIED) return false;
      if (options.keyword) {
        const kw = options.keyword.toLowerCase();
        const inName = c.tenDoanhNghiep.toLowerCase().includes(kw);
        const inInd = c.linhVuc?.toLowerCase().includes(kw) ?? false;
        const inDesc = c.moTa?.toLowerCase().includes(kw) ?? false;
        if (!inName && !inInd && !inDesc) return false;
      }
      if (options.industry && c.linhVuc?.toLowerCase() !== options.industry.toLowerCase()) {
        return false;
      }
      return true;
    });

    matched.sort((a, b) => {
      const timeDiff = b.thoiDiemTao.getTime() - a.thoiDiemTao.getTime();
      if (timeDiff !== 0) return timeDiff;
      return b.maDoanhNghiep.localeCompare(a.maDoanhNghiep);
    });

    const total = matched.length;
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const skip = (page - 1) * limit;
    const paged = matched.slice(skip, skip + limit);

    return {
      companies: paged.map((c) => this.clone(c)),
      total,
    };
  }

  async findPublicById(id: string): Promise<PublicCompanyWithDetails | null> {
    const found = this.companies.get(id);
    if (!found || found.trangThaiXacThuc !== CompanyVerificationStatus.VERIFIED) {
      return null;
    }

    return {
      company: this.clone(found),
      branches: [],
      activeJobs: [],
    };
  }

  clear(): void {
    this.companies.clear();
  }

  private clone(entity: CompanyEntity): CompanyEntity {
    return new CompanyEntity({
      maDoanhNghiep: entity.maDoanhNghiep,
      tenDoanhNghiep: entity.tenDoanhNghiep,
      tenPhapLy: entity.tenPhapLy,
      tenNguoiDaiDien: entity.tenNguoiDaiDien,
      maSoThue: entity.maSoThue,
      trangWeb: entity.trangWeb,
      linhVuc: entity.linhVuc,
      quyMoNhanSu: entity.quyMoNhanSu,
      moTa: entity.moTa,
      duongDanLogo: entity.duongDanLogo,
      emailLienHe: entity.emailLienHe,
      dienThoaiLienHe: entity.dienThoaiLienHe,
      diaChi: entity.diaChi,
      trangThaiXacThuc: entity.trangThaiXacThuc,
      thoiDiemTao: entity.thoiDiemTao,
      thoiDiemCapNhat: entity.thoiDiemCapNhat,
    });
  }
}
