import { ICompanyBranchRepository } from '../../domain/repositories/company-branch.repository.interface';
import { CompanyBranchEntity } from '../../domain/entities/company-branch.entity';

export class InMemoryCompanyBranchRepository
  implements ICompanyBranchRepository
{
  public branches: Map<string, CompanyBranchEntity> = new Map();
  public inUseBranchIds: Set<string> = new Set();

  async findById(id: string): Promise<CompanyBranchEntity | null> {
    const found = this.branches.get(id);
    return found ? this.clone(found) : null;
  }

  async findByCompanyId(maDoanhNghiep: string): Promise<CompanyBranchEntity[]> {
    const list: CompanyBranchEntity[] = [];
    for (const b of this.branches.values()) {
      if (b.maDoanhNghiep === maDoanhNghiep) {
        list.push(this.clone(b));
      }
    }
    return list.sort(
      (a, b) => (b.laTruSoChinh ? 1 : 0) - (a.laTruSoChinh ? 1 : 0),
    );
  }

  async create(data: {
    maDoanhNghiep: string;
    tenChiNhanh: string;
    diaChi: string;
    phuongXa?: string | null;
    quanHuyen?: string | null;
    thanhPho: string;
    quocGia?: string;
    soDienThoai?: string | null;
    email?: string | null;
    viDo?: number | null;
    kinhDo?: number | null;
    laTruSoChinh?: boolean;
  }): Promise<CompanyBranchEntity> {
    const id = `branch-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const entity = new CompanyBranchEntity({
      maChiNhanh: id,
      maDoanhNghiep: data.maDoanhNghiep,
      tenChiNhanh: data.tenChiNhanh,
      diaChi: data.diaChi,
      phuongXa: data.phuongXa ?? null,
      quanHuyen: data.quanHuyen ?? null,
      thanhPho: data.thanhPho,
      quocGia: data.quocGia ?? 'Vietnam',
      soDienThoai: data.soDienThoai ?? null,
      email: data.email ?? null,
      viDo: data.viDo ?? null,
      kinhDo: data.kinhDo ?? null,
      laTruSoChinh: data.laTruSoChinh ?? false,
    });
    this.branches.set(id, entity);
    return this.clone(entity);
  }

  async save(branch: CompanyBranchEntity): Promise<CompanyBranchEntity> {
    this.branches.set(branch.maChiNhanh, this.clone(branch));
    return this.clone(branch);
  }

  async delete(id: string): Promise<void> {
    this.branches.delete(id);
  }

  async isBranchInUse(maChiNhanh: string): Promise<boolean> {
    return this.inUseBranchIds.has(maChiNhanh);
  }

  async unsetHeadquarter(maDoanhNghiep: string): Promise<void> {
    for (const b of this.branches.values()) {
      if (b.maDoanhNghiep === maDoanhNghiep && b.laTruSoChinh) {
        b.update({ laTruSoChinh: false });
      }
    }
  }

  private clone(entity: CompanyBranchEntity): CompanyBranchEntity {
    return new CompanyBranchEntity({
      maChiNhanh: entity.maChiNhanh,
      maDoanhNghiep: entity.maDoanhNghiep,
      tenChiNhanh: entity.tenChiNhanh,
      diaChi: entity.diaChi,
      phuongXa: entity.phuongXa,
      quanHuyen: entity.quanHuyen,
      thanhPho: entity.thanhPho,
      quocGia: entity.quocGia,
      soDienThoai: entity.soDienThoai,
      email: entity.email,
      viDo: entity.viDo,
      kinhDo: entity.kinhDo,
      laTruSoChinh: entity.laTruSoChinh,
      thoiDiemTao: entity.thoiDiemTao,
      thoiDiemCapNhat: entity.thoiDiemCapNhat,
    });
  }
}
