import { CompanyMemberRole, CompanyMemberStatus } from '@campusjob/contracts';
import { CompanyMemberEntity } from '../entities/company-member.entity';

export const COMPANY_MEMBER_REPOSITORY_TOKEN = Symbol(
  'COMPANY_MEMBER_REPOSITORY_TOKEN',
);

export interface CompanyMemberWithUser {
  member: CompanyMemberEntity;
  user: {
    email: string;
    hoTen: string;
  };
}

export interface ICompanyMemberRepository {
  findByCompanyAndUser(
    maDoanhNghiep: string,
    maTaiKhoan: string,
  ): Promise<CompanyMemberEntity | null>;
  findActiveByUserId(maTaiKhoan: string): Promise<CompanyMemberEntity | null>;
  findAllByUserId(maTaiKhoan: string): Promise<CompanyMemberEntity[]>;
  findActiveMembersByCompanyId(
    maDoanhNghiep: string,
  ): Promise<CompanyMemberWithUser[]>;
  create(data: {
    maDoanhNghiep: string;
    maTaiKhoan: string;
    vaiTro?: CompanyMemberRole;
    trangThai?: CompanyMemberStatus;
  }): Promise<CompanyMemberEntity>;
  save(member: CompanyMemberEntity): Promise<CompanyMemberEntity>;
}
