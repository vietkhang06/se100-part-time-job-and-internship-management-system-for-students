import { ICompanyMemberRepository } from '../../domain/repositories/company-member.repository.interface';
import { CompanyMemberEntity } from '../../domain/entities/company-member.entity';
import { CompanyMemberRole, CompanyMemberStatus } from '@campusjob/contracts';
import { CompanyMemberWithUser } from '../../domain/repositories/company-member.repository.interface';

export class InMemoryCompanyMemberRepository
  implements ICompanyMemberRepository
{
  public members: Map<string, CompanyMemberEntity> = new Map();

  async findByCompanyAndUser(
    maDoanhNghiep: string,
    maTaiKhoan: string,
  ): Promise<CompanyMemberEntity | null> {
    for (const m of this.members.values()) {
      if (m.maDoanhNghiep === maDoanhNghiep && m.maTaiKhoan === maTaiKhoan) {
        return this.clone(m);
      }
    }
    return null;
  }

  async findActiveMembersByCompanyId(
    maDoanhNghiep: string,
  ): Promise<CompanyMemberWithUser[]> {
    const list: CompanyMemberWithUser[] = [];
    for (const m of this.members.values()) {
      if (m.maDoanhNghiep === maDoanhNghiep && m.trangThai === CompanyMemberStatus.ACTIVE) {
        list.push({
          member: this.clone(m),
          user: {
            email: `user-${m.maTaiKhoan}@example.com`,
            hoTen: `Member ${m.maTaiKhoan}`,
          },
        });
      }
    }
    return list;
  }

  async findActiveByUserId(maTaiKhoan: string): Promise<CompanyMemberEntity | null> {
    for (const m of this.members.values()) {
      if (m.maTaiKhoan === maTaiKhoan && m.trangThai === CompanyMemberStatus.ACTIVE) {
        return this.clone(m);
      }
    }
    return null;
  }

  async findAllByUserId(maTaiKhoan: string): Promise<CompanyMemberEntity[]> {
    const list: CompanyMemberEntity[] = [];
    for (const m of this.members.values()) {
      if (m.maTaiKhoan === maTaiKhoan) {
        list.push(this.clone(m));
      }
    }
    return list;
  }

  async create(data: {
    maDoanhNghiep: string;
    maTaiKhoan: string;
    vaiTro?: CompanyMemberRole;
    trangThai?: CompanyMemberStatus;
  }): Promise<CompanyMemberEntity> {
    const id = `member-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const entity = new CompanyMemberEntity({
      maThanhVien: id,
      maDoanhNghiep: data.maDoanhNghiep,
      maTaiKhoan: data.maTaiKhoan,
      vaiTro: data.vaiTro ?? CompanyMemberRole.MEMBER,
      trangThai: data.trangThai ?? CompanyMemberStatus.ACTIVE,
    });
    this.members.set(id, entity);
    return this.clone(entity);
  }

  async save(member: CompanyMemberEntity): Promise<CompanyMemberEntity> {
    this.members.set(member.maThanhVien, this.clone(member));
    return this.clone(member);
  }

  private clone(entity: CompanyMemberEntity): CompanyMemberEntity {
    return new CompanyMemberEntity({
      maThanhVien: entity.maThanhVien,
      maDoanhNghiep: entity.maDoanhNghiep,
      maTaiKhoan: entity.maTaiKhoan,
      vaiTro: entity.vaiTro,
      trangThai: entity.trangThai,
      thoiDiemThamGia: entity.thoiDiemThamGia,
      thoiDiemTao: entity.thoiDiemTao,
      thoiDiemCapNhat: entity.thoiDiemCapNhat,
    });
  }
}
