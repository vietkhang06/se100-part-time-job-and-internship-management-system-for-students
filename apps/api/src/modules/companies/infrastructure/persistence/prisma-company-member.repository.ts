import { Injectable } from '@nestjs/common';
import type { CompanyMember } from '@prisma/client';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ICompanyMemberRepository } from '../../domain/repositories/company-member.repository.interface';
import { CompanyMemberEntity } from '../../domain/entities/company-member.entity';
import { CompanyMemberWithUser } from '../../domain/repositories/company-member.repository.interface';

@Injectable()
export class PrismaCompanyMemberRepository
  implements ICompanyMemberRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: CompanyMember): CompanyMemberEntity {
    return new CompanyMemberEntity({
      maThanhVien: raw.maThanhVien,
      maDoanhNghiep: raw.maDoanhNghiep,
      maTaiKhoan: raw.maTaiKhoan,
      vaiTro: raw.vaiTro as CompanyMemberRole,
      trangThai: raw.trangThai as CompanyMemberStatus,
      thoiDiemThamGia: raw.thoiDiemThamGia,
      thoiDiemTao: raw.thoiDiemTao,
      thoiDiemCapNhat: raw.thoiDiemCapNhat,
    });
  }

  async findByCompanyAndUser(
    maDoanhNghiep: string,
    maTaiKhoan: string,
  ): Promise<CompanyMemberEntity | null> {
    const row = await this.prisma.companyMember.findUnique({
      where: {
        maDoanhNghiep_maTaiKhoan: { maDoanhNghiep, maTaiKhoan },
      },
    });
    return row ? this.toDomain(row) : null;
  }

  async findActiveByUserId(maTaiKhoan: string): Promise<CompanyMemberEntity | null> {
    const row = await this.prisma.companyMember.findFirst({
      where: {
        maTaiKhoan,
        trangThai: CompanyMemberStatus.ACTIVE,
      },
    });
    return row ? this.toDomain(row) : null;
  }

  async findAllByUserId(maTaiKhoan: string): Promise<CompanyMemberEntity[]> {
    const rows = await this.prisma.companyMember.findMany({
      where: { maTaiKhoan },
    });
    return rows.map((r) => this.toDomain(r));
  }

  async findActiveMembersByCompanyId(
    maDoanhNghiep: string,
  ): Promise<CompanyMemberWithUser[]> {
    const rows = await this.prisma.companyMember.findMany({
      where: {
        maDoanhNghiep,
        trangThai: CompanyMemberStatus.ACTIVE,
      },
      include: {
        user: {
          select: { email: true, hoTen: true },
        },
      },
      orderBy: { thoiDiemTao: 'asc' },
    });

    return rows.map((r) => ({
      member: this.toDomain(r),
      user: {
        email: r.user.email,
        hoTen: r.user.hoTen,
      },
    }));
  }

  async create(data: {
    maDoanhNghiep: string;
    maTaiKhoan: string;
    vaiTro?: CompanyMemberRole;
    trangThai?: CompanyMemberStatus;
  }): Promise<CompanyMemberEntity> {
    const created = await this.prisma.companyMember.create({
      data: {
        maDoanhNghiep: data.maDoanhNghiep,
        maTaiKhoan: data.maTaiKhoan,
        vaiTro: data.vaiTro ?? CompanyMemberRole.MEMBER,
        trangThai: data.trangThai ?? CompanyMemberStatus.ACTIVE,
      },
    });
    return this.toDomain(created);
  }

  async save(member: CompanyMemberEntity): Promise<CompanyMemberEntity> {
    const updated = await this.prisma.companyMember.update({
      where: { maThanhVien: member.maThanhVien },
      data: {
        vaiTro: member.vaiTro,
        trangThai: member.trangThai,
      },
    });
    return this.toDomain(updated);
  }
}
