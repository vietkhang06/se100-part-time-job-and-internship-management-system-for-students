import { CompanyBranchEntity } from '../entities/company-branch.entity';

export const COMPANY_BRANCH_REPOSITORY_TOKEN = Symbol(
  'COMPANY_BRANCH_REPOSITORY_TOKEN',
);

export interface ICompanyBranchRepository {
  findById(id: string): Promise<CompanyBranchEntity | null>;
  findByCompanyId(maDoanhNghiep: string): Promise<CompanyBranchEntity[]>;
  create(data: {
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
  }): Promise<CompanyBranchEntity>;
  save(branch: CompanyBranchEntity): Promise<CompanyBranchEntity>;
  delete(id: string): Promise<void>;
  isBranchInUse(maChiNhanh: string): Promise<boolean>;
  unsetHeadquarter(maDoanhNghiep: string): Promise<void>;
}
