import { Injectable } from '@nestjs/common';
import type { CompanyBranch } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ICompanyBranchRepository } from '../../domain/repositories/company-branch.repository.interface';
import { CompanyBranchEntity } from '../../domain/entities/company-branch.entity';

@Injectable()
export class PrismaCompanyBranchRepository
  implements ICompanyBranchRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: CompanyBranch): CompanyBranchEntity {
    return new CompanyBranchEntity({
      maChiNhanh: raw.maChiNhanh,
      maDoanhNghiep: raw.maDoanhNghiep,
      tenChiNhanh: raw.tenChiNhanh,
      diaChi: raw.diaChi,
      phuongXa: raw.phuongXa,
      quanHuyen: raw.quanHuyen,
      thanhPho: raw.thanhPho,
      quocGia: raw.quocGia,
      soDienThoai: raw.soDienThoai,
      email: raw.email,
      viDo: raw.viDo,
      kinhDo: raw.kinhDo,
      laTruSoChinh: raw.laTruSoChinh,
      thoiDiemTao: raw.thoiDiemTao,
      thoiDiemCapNhat: raw.thoiDiemCapNhat,
    });
  }

  async findById(id: string): Promise<CompanyBranchEntity | null> {
    const row = await this.prisma.companyBranch.findUnique({
      where: { maChiNhanh: id },
    });
    return row ? this.toDomain(row) : null;
  }

  async findByCompanyId(maDoanhNghiep: string): Promise<CompanyBranchEntity[]> {
    const rows = await this.prisma.companyBranch.findMany({
      where: { maDoanhNghiep },
      orderBy: [{ laTruSoChinh: 'desc' }, { thoiDiemTao: 'asc' }],
    });
    return rows.map((r) => this.toDomain(r));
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
    const created = await this.prisma.companyBranch.create({
      data: {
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
      },
    });
    return this.toDomain(created);
  }

  async save(branch: CompanyBranchEntity): Promise<CompanyBranchEntity> {
    const updated = await this.prisma.companyBranch.update({
      where: { maChiNhanh: branch.maChiNhanh },
      data: {
        tenChiNhanh: branch.tenChiNhanh,
        diaChi: branch.diaChi,
        phuongXa: branch.phuongXa,
        quanHuyen: branch.quanHuyen,
        thanhPho: branch.thanhPho,
        quocGia: branch.quocGia,
        soDienThoai: branch.soDienThoai,
        email: branch.email,
        viDo: branch.viDo,
        kinhDo: branch.kinhDo,
        laTruSoChinh: branch.laTruSoChinh,
      },
    });
    return this.toDomain(updated);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.companyBranch.delete({
      where: { maChiNhanh: id },
    });
  }

  async isBranchInUse(maChiNhanh: string): Promise<boolean> {
    // S4-M03-03: Kiểm tra ràng buộc tin tuyển dụng (JobPosting)
    const count = await this.prisma.jobPosting.count({
      where: { maChiNhanh },
    });
    return count > 0;
  }

  async unsetHeadquarter(maDoanhNghiep: string): Promise<void> {
    await this.prisma.companyBranch.updateMany({
      where: { maDoanhNghiep, laTruSoChinh: true },
      data: { laTruSoChinh: false },
    });
  }
}
