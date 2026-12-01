import { Injectable } from '@nestjs/common';
import type { Company } from '@prisma/client';
import { CompanyVerificationStatus, JobStatus } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ICompanyRepository,
  PublicCompanyWithDetails,
  SearchPublicCompaniesOptions,
} from '../../domain/repositories/company.repository.interface';
import { CompanyEntity } from '../../domain/entities/company.entity';
import { CompanyBranchEntity } from '../../domain/entities/company-branch.entity';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';

@Injectable()
export class PrismaCompanyRepository implements ICompanyRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: Company): CompanyEntity {
    return new CompanyEntity({
      maDoanhNghiep: raw.maDoanhNghiep,
      tenDoanhNghiep: raw.tenDoanhNghiep,
      tenPhapLy: raw.tenPhapLy,
      tenNguoiDaiDien: raw.tenNguoiDaiDien,
      maSoThue: raw.maSoThue,
      trangWeb: raw.trangWeb,
      linhVuc: raw.linhVuc,
      quyMoNhanSu: raw.quyMoNhanSu,
      moTa: raw.moTa,
      duongDanLogo: raw.duongDanLogo,
      emailLienHe: raw.emailLienHe,
      dienThoaiLienHe: raw.dienThoaiLienHe,
      diaChi: raw.diaChi,
      trangThaiXacThuc: raw.trangThaiXacThuc as CompanyVerificationStatus,
      thoiDiemTao: raw.thoiDiemTao,
      thoiDiemCapNhat: raw.thoiDiemCapNhat,
    });
  }

  async findById(id: string): Promise<CompanyEntity | null> {
    const row = await this.prisma.company.findUnique({
      where: { maDoanhNghiep: id },
    });
    return row ? this.toDomain(row) : null;
  }

  async findByTaxId(maSoThue: string): Promise<CompanyEntity | null> {
    const row = await this.prisma.company.findUnique({
      where: { maSoThue },
    });
    return row ? this.toDomain(row) : null;
  }

  async create(data: {
    tenDoanhNghiep: string;
    tenPhapLy?: string | null;
    tenNguoiDaiDien?: string | null;
    maSoThue: string;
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
    const created = await this.prisma.company.create({
      data: {
        tenDoanhNghiep: data.tenDoanhNghiep,
        tenPhapLy: data.tenPhapLy ?? null,
        tenNguoiDaiDien: data.tenNguoiDaiDien ?? null,
        maSoThue: data.maSoThue,
        trangWeb: data.trangWeb ?? null,
        linhVuc: data.linhVuc ?? null,
        quyMoNhanSu: data.quyMoNhanSu ?? null,
        moTa: data.moTa ?? null,
        duongDanLogo: data.duongDanLogo ?? null,
        emailLienHe: data.emailLienHe ?? null,
        dienThoaiLienHe: data.dienThoaiLienHe ?? null,
        diaChi: data.diaChi ?? null,
        trangThaiXacThuc:
          data.trangThaiXacThuc as CompanyVerificationStatus,
      },
    });
    return this.toDomain(created);
  }

  async save(company: CompanyEntity): Promise<CompanyEntity> {
    const updated = await this.prisma.company.update({
      where: { maDoanhNghiep: company.maDoanhNghiep },
      data: {
        tenDoanhNghiep: company.tenDoanhNghiep,
        tenPhapLy: company.tenPhapLy,
        tenNguoiDaiDien: company.tenNguoiDaiDien,
        trangWeb: company.trangWeb,
        linhVuc: company.linhVuc,
        quyMoNhanSu: company.quyMoNhanSu,
        moTa: company.moTa,
        duongDanLogo: company.duongDanLogo,
        emailLienHe: company.emailLienHe,
        dienThoaiLienHe: company.dienThoaiLienHe,
        diaChi: company.diaChi,
        trangThaiXacThuc: company.trangThaiXacThuc,
      },
    });
    return this.toDomain(updated);
  }

  /**
   * S5-M03-04: Danh sách doanh nghiệp đã được phê duyệt công khai (UC15)
   */
  async searchPublic(
    options: SearchPublicCompaniesOptions,
  ): Promise<{ companies: CompanyEntity[]; total: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const skip = (page - 1) * limit;

    const where: any = {
      trangThaiXacThuc: CompanyVerificationStatus.VERIFIED,
    };

    if (options.keyword) {
      where.OR = [
        { tenDoanhNghiep: { contains: options.keyword, mode: 'insensitive' } },
        { linhVuc: { contains: options.keyword, mode: 'insensitive' } },
        { moTa: { contains: options.keyword, mode: 'insensitive' } },
      ];
    }

    if (options.industry) {
      where.linhVuc = { equals: options.industry, mode: 'insensitive' };
    }

    if (options.thanhPho) {
      where.branches = {
        some: {
          thanhPho: { contains: options.thanhPho, mode: 'insensitive' },
        },
      };
    }

    const [rows, total] = await Promise.all([
      this.prisma.company.findMany({
        where,
        orderBy: [{ thoiDiemTao: 'desc' }, { maDoanhNghiep: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.company.count({ where }),
    ]);

    return {
      companies: rows.map((r) => this.toDomain(r)),
      total,
    };
  }

  /**
   * S5-M03-04: Chi tiết doanh nghiệp công khai kèm chi nhánh và tin đang tuyển (UC16)
   */
  async findPublicById(id: string): Promise<PublicCompanyWithDetails | null> {
    const row = await this.prisma.company.findUnique({
      where: { maDoanhNghiep: id },
      include: {
        branches: true,
        jobPostings: {
          where: {
            trangThai: JobStatus.OPEN as any,
            hanNop: { gt: new Date() },
            biAnKiemDuyet: false,
          },
          orderBy: [{ thoiDiemTao: 'desc' }, { maDoanhNghiep: 'desc' }],
        },
      },
    });

    if (!row || row.trangThaiXacThuc !== CompanyVerificationStatus.VERIFIED) {
      return null;
    }

    return {
      company: this.toDomain(row),
      branches: row.branches.map(
        (b) =>
          new CompanyBranchEntity({
            maChiNhanh: b.maChiNhanh,
            maDoanhNghiep: b.maDoanhNghiep,
            tenChiNhanh: b.tenChiNhanh,
            diaChi: b.diaChi,
            phuongXa: b.phuongXa,
            quanHuyen: b.quanHuyen,
            thanhPho: b.thanhPho,
            quocGia: b.quocGia,
            soDienThoai: b.soDienThoai,
            email: b.email,
            viDo: b.viDo,
            kinhDo: b.kinhDo,
            laTruSoChinh: b.laTruSoChinh,
            thoiDiemTao: b.thoiDiemTao,
            thoiDiemCapNhat: b.thoiDiemCapNhat,
          }),
      ),
      activeJobs: row.jobPostings.map(
        (j) =>
          new JobPostingEntity({
            maTin: j.maTin,
            maDoanhNghiep: j.maDoanhNghiep,
            maChiNhanh: j.maChiNhanh,
            tieuDe: j.tieuDe,
            moTa: j.moTa,
            nganhNghe: j.nganhNghe,
            loaiCongViec: j.loaiCongViec as any,
            kyNangYeuCau: j.kyNangYeuCau,
            soLuongTuyen: j.soLuongTuyen,
            mucLuongHienThi: j.mucLuongHienThi,
            luongToiThieu: j.luongToiThieu ? Number(j.luongToiThieu) : null,
            luongToiDa: j.luongToiDa ? Number(j.luongToiDa) : null,
            luongThoaThuan: j.luongThoaThuan,
            lichLamViec: j.lichLamViec,
            quyenLoi: j.quyenLoi,
            hanNop: j.hanNop,
            trangThai: j.trangThai as any,
            soLuotXem: j.soLuotXem,
            lyDoTuChoi: j.lyDoTuChoi,
            thoiDiemTuChoi: j.thoiDiemTuChoi,
            biAnKiemDuyet: j.biAnKiemDuyet,
            thoiDiemTao: j.thoiDiemTao,
            thoiDiemCapNhat: j.thoiDiemCapNhat,
          }),
      ),
    };
  }
}
