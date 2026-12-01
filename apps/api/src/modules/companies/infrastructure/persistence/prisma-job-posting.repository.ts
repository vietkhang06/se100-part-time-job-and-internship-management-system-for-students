import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CompanyVerificationStatus, JobStatus, JobType } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import {
  CreateJobPostingData,
  IJobPostingRepository,
  PublicJobWithDetails,
  SearchPublicJobsOptions,
  UpdateJobPostingData,
} from '../../domain/repositories/job-posting.repository.interface';
import { IJobBranchUsageChecker } from '../../domain/ports/job-branch-usage-checker.port';

@Injectable()
export class PrismaJobPostingRepository
  implements IJobPostingRepository, IJobBranchUsageChecker
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: any): JobPostingEntity {
    return new JobPostingEntity({
      maTin: raw.maTin,
      maDoanhNghiep: raw.maDoanhNghiep,
      maChiNhanh: raw.maChiNhanh,
      tieuDe: raw.tieuDe,
      moTa: raw.moTa,
      nganhNghe: raw.nganhNghe,
      loaiCongViec: raw.loaiCongViec as JobType,
      kyNangYeuCau: raw.kyNangYeuCau,
      soLuongTuyen: raw.soLuongTuyen,
      mucLuongHienThi: raw.mucLuongHienThi,
      luongToiThieu: raw.luongToiThieu ? Number(raw.luongToiThieu) : null,
      luongToiDa: raw.luongToiDa ? Number(raw.luongToiDa) : null,
      luongThoaThuan: raw.luongThoaThuan,
      lichLamViec: raw.lichLamViec,
      quyenLoi: raw.quyenLoi,
      hanNop: raw.hanNop,
      trangThai: raw.trangThai as JobStatus,
      soLuotXem: raw.soLuotXem,
      lyDoTuChoi: raw.lyDoTuChoi ?? null,
      thoiDiemTuChoi: raw.thoiDiemTuChoi ?? null,
      biAnKiemDuyet: raw.biAnKiemDuyet ?? false,
      thoiDiemTao: raw.thoiDiemTao,
      thoiDiemCapNhat: raw.thoiDiemCapNhat,
    });
  }

  async create(data: CreateJobPostingData): Promise<JobPostingEntity> {
    const row = await this.prisma.jobPosting.create({
      data: {
        maDoanhNghiep: data.maDoanhNghiep,
        maChiNhanh: data.maChiNhanh,
        tieuDe: data.tieuDe,
        moTa: data.moTa,
        nganhNghe: data.nganhNghe,
        loaiCongViec: data.loaiCongViec as any,
        kyNangYeuCau: data.kyNangYeuCau,
        soLuongTuyen: data.soLuongTuyen,
        mucLuongHienThi: data.mucLuongHienThi ?? null,
        luongToiThieu: data.luongToiThieu !== undefined && data.luongToiThieu !== null ? new Prisma.Decimal(data.luongToiThieu) : null,
        luongToiDa: data.luongToiDa !== undefined && data.luongToiDa !== null ? new Prisma.Decimal(data.luongToiDa) : null,
        luongThoaThuan: data.luongThoaThuan ?? false,
        lichLamViec: data.lichLamViec ?? null,
        quyenLoi: data.quyenLoi ?? null,
        hanNop: data.hanNop,
        trangThai: (data.trangThai ?? JobStatus.PENDING_APPROVAL) as any,
        soLuotXem: 0,
        lyDoTuChoi: data.lyDoTuChoi ?? null,
        thoiDiemTuChoi: data.thoiDiemTuChoi ?? null,
        biAnKiemDuyet: data.biAnKiemDuyet ?? false,
      },
    });
    return this.toDomain(row);
  }

  async findById(id: string): Promise<JobPostingEntity | null> {
    const row = await this.prisma.jobPosting.findUnique({
      where: { maTin: id },
    });
    return row ? this.toDomain(row) : null;
  }

  async findByCompanyId(
    maDoanhNghiep: string,
    options?: { status?: JobStatus; page?: number; limit?: number },
  ): Promise<{ jobs: JobPostingEntity[]; total: number }> {
    const where: any = { maDoanhNghiep };
    if (options?.status) {
      where.status = options.status;
    }

    const page = options?.page ?? 1;
    const limit = options?.limit ?? 20;
    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      this.prisma.jobPosting.findMany({
        where,
        orderBy: { thoiDiemTao: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.jobPosting.count({ where }),
    ]);

    return {
      jobs: rows.map((r) => this.toDomain(r)),
      total,
    };
  }

  async update(id: string, data: UpdateJobPostingData): Promise<JobPostingEntity> {
    const updateData: any = {};
    if (data.maChiNhanh !== undefined) updateData.maChiNhanh = data.maChiNhanh;
    if (data.tieuDe !== undefined) updateData.tieuDe = data.tieuDe;
    if (data.moTa !== undefined) updateData.moTa = data.moTa;
    if (data.nganhNghe !== undefined) updateData.nganhNghe = data.nganhNghe;
    if (data.loaiCongViec !== undefined) updateData.loaiCongViec = data.loaiCongViec;
    if (data.kyNangYeuCau !== undefined) updateData.kyNangYeuCau = data.kyNangYeuCau;
    if (data.soLuongTuyen !== undefined) updateData.soLuongTuyen = data.soLuongTuyen;
    if (data.mucLuongHienThi !== undefined) updateData.mucLuongHienThi = data.mucLuongHienThi;
    if (data.luongToiThieu !== undefined) {
      updateData.luongToiThieu = data.luongToiThieu !== null ? new Prisma.Decimal(data.luongToiThieu) : null;
    }
    if (data.luongToiDa !== undefined) {
      updateData.luongToiDa = data.luongToiDa !== null ? new Prisma.Decimal(data.luongToiDa) : null;
    }
    if (data.luongThoaThuan !== undefined) updateData.luongThoaThuan = data.luongThoaThuan;
    if (data.lichLamViec !== undefined) updateData.lichLamViec = data.lichLamViec;
    if (data.quyenLoi !== undefined) updateData.quyenLoi = data.quyenLoi;
    if (data.hanNop !== undefined) updateData.hanNop = data.hanNop;
    if (data.trangThai !== undefined) updateData.trangThai = data.trangThai;
    if (data.lyDoTuChoi !== undefined) updateData.lyDoTuChoi = data.lyDoTuChoi;
    if (data.thoiDiemTuChoi !== undefined) updateData.thoiDiemTuChoi = data.thoiDiemTuChoi;
    if (data.biAnKiemDuyet !== undefined) updateData.biAnKiemDuyet = data.biAnKiemDuyet;

    const row = await this.prisma.jobPosting.update({
      where: { maTin: id },
      data: updateData,
    });
    return this.toDomain(row);
  }

  async countByBranchId(maChiNhanh: string): Promise<number> {
    return this.prisma.jobPosting.count({
      where: { maChiNhanh },
    });
  }

  // IJobBranchUsageChecker implementation
  async isBranchInUse(maChiNhanh: string): Promise<boolean> {
    const count = await this.countByBranchId(maChiNhanh);
    return count > 0;
  }

  async assertBranchBelongsToCompany(maChiNhanh: string, maDoanhNghiep: string): Promise<void> {
    const count = await this.prisma.companyBranch.count({
      where: { maChiNhanh, maDoanhNghiep },
    });
    if (count === 0) {
      throw new Error(`Chi nhánh ${maChiNhanh} không thuộc doanh nghiệp ${maDoanhNghiep}`);
    }
  }

  /**
   * S5-M03-03: Tìm kiếm tin tuyển dụng công khai với Shared Visibility Predicate
   */
  async searchPublic(
    options: SearchPublicJobsOptions,
  ): Promise<{ jobs: PublicJobWithDetails[]; total: number }> {
    const now = new Date();
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const skip = (page - 1) * limit;

    const where: Prisma.JobPostingWhereInput = {
      trangThai: JobStatus.OPEN as any,
      hanNop: { gt: now },
      biAnKiemDuyet: false,
      company: {
        trangThaiXacThuc: CompanyVerificationStatus.VERIFIED as any,
      },
    };

    if (options.keyword) {
      where.OR = [
        { tieuDe: { contains: options.keyword, mode: 'insensitive' } },
        { moTa: { contains: options.keyword, mode: 'insensitive' } },
      ];
    }

    if (options.nganhNghe) {
      where.nganhNghe = { equals: options.nganhNghe, mode: 'insensitive' };
    }

    if (options.loaiCongViec) {
      where.loaiCongViec = options.loaiCongViec as any;
    }

    if (options.thanhPho) {
      where.branch = {
        thanhPho: { contains: options.thanhPho, mode: 'insensitive' },
      };
    }

    if (options.lichLamViec) {
      where.lichLamViec = { contains: options.lichLamViec, mode: 'insensitive' };
    }

    const andConditions: Prisma.JobPostingWhereInput[] = [];

    if (options.luongToiThieu !== undefined) {
      andConditions.push({
        OR: [
          { luongThoaThuan: true },
          { luongToiDa: { gte: new Prisma.Decimal(options.luongToiThieu) } },
          { luongToiThieu: { gte: new Prisma.Decimal(options.luongToiThieu) } },
        ],
      });
    }

    if (options.luongToiDa !== undefined) {
      andConditions.push({
        OR: [
          { luongThoaThuan: true },
          { luongToiThieu: { lte: new Prisma.Decimal(options.luongToiDa) } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [rows, total] = await Promise.all([
      this.prisma.jobPosting.findMany({
        where,
        include: {
          company: true,
          branch: true,
        },
        orderBy: [{ thoiDiemTao: 'desc' }, { maTin: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.jobPosting.count({ where }),
    ]);

    return {
      jobs: rows.map((r) => ({
        job: this.toDomain(r),
        tenDoanhNghiep: r.company?.tenDoanhNghiep ?? 'Unknown Company',
        duongDanLogoDoanhNghiep: r.company?.duongDanLogo ?? null,
        thanhPhoChiNhanh: r.branch?.thanhPho ?? '',
        tenChiNhanh: r.branch?.tenChiNhanh ?? '',
      })),
      total,
    };
  }

  /**
   * S5-M03-03: Chi tiết tin tuyển dụng công khai (404 nếu không đủ điều kiện công khai)
   */
  async findPublicById(id: string): Promise<PublicJobWithDetails | null> {
    const row = await this.prisma.jobPosting.findUnique({
      where: { maTin: id },
      include: {
        company: true,
        branch: true,
      },
    });

    if (!row) return null;

    const now = new Date();
    if (row.hanNop.getTime() <= now.getTime()) {
      if (row.trangThai !== JobStatus.CLOSED) {
        await this.prisma.jobPosting.update({
          where: { maTin: id },
          data: { trangThai: JobStatus.CLOSED as any },
        });
      }
      return null;
    }

    if (
      row.trangThai !== JobStatus.OPEN ||
      row.biAnKiemDuyet ||
      row.company?.trangThaiXacThuc !== CompanyVerificationStatus.VERIFIED
    ) {
      return null;
    }

    return {
      job: this.toDomain(row),
      tenDoanhNghiep: row.company?.tenDoanhNghiep ?? 'Unknown Company',
      duongDanLogoDoanhNghiep: row.company?.duongDanLogo ?? null,
      thanhPhoChiNhanh: row.branch?.thanhPho ?? '',
      tenChiNhanh: row.branch?.tenChiNhanh ?? '',
    };
  }

  async recordPublicView(maTin: string, khoaNguoiXem: string): Promise<boolean> {
    const ngayXem = new Date().toISOString().slice(0, 10);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.jobViewLog.create({
          data: {
            maTin,
            khoaNguoiXem,
            ngayXem,
          },
        });
        await tx.jobPosting.update({
          where: { maTin: maTin },
          data: {
            soLuotXem: { increment: 1 },
          },
        });
      });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return false;
      }
      return false;
    }
  }

  async closeExpiredJobs(now: Date = new Date()): Promise<number> {
    const result = await this.prisma.jobPosting.updateMany({
      where: {
        trangThai: { not: JobStatus.CLOSED as any },
        hanNop: { lt: now },
      },
      data: {
        trangThai: JobStatus.CLOSED as any,
      },
    });
    return result.count;
  }

  async findExpiringJobs(now: Date, withinDays: number): Promise<JobPostingEntity[]> {
    const upperLimit = new Date(now.getTime() + withinDays * 24 * 3600 * 1000);
    const rows = await this.prisma.jobPosting.findMany({
      where: {
        trangThai: JobStatus.OPEN as any,
        hanNop: {
          gt: now,
          lte: upperLimit,
        },
      },
      orderBy: { hanNop: 'asc' },
    });
    return rows.map((r) => this.toDomain(r));
  }

  async getAdminJobMetrics(): Promise<{
    totalJobs: number;
    totalViews: number;
    totalSaves: number;
    jobs: Array<{
      maTin: string;
      tieuDe: string;
      maDoanhNghiep: string;
      tenDoanhNghiep: string;
      trangThai: JobStatus;
      soLuotXem: number;
      soLuotLuu: number;
    }>;
  }> {
    const [rows, savedCounts] = await Promise.all([
      this.prisma.jobPosting.findMany({
        include: {
          company: true,
          _count: {
            select: { savedJobs: true },
          },
        },
        orderBy: [{ thoiDiemTao: 'desc' }, { maTin: 'desc' }],
      }),
      this.prisma.savedJob.count(),
    ]);

    let totalViews = 0;
    const jobs = rows.map((r) => {
      totalViews += r.soLuotXem;
      return {
        maTin: r.maTin,
        tieuDe: r.tieuDe,
        maDoanhNghiep: r.maDoanhNghiep,
        tenDoanhNghiep: r.company?.tenDoanhNghiep ?? 'Unknown Company',
        trangThai: r.trangThai as JobStatus,
        soLuotXem: r.soLuotXem,
        soLuotLuu: r._count.savedJobs,
      };
    });

    return {
      totalJobs: rows.length,
      totalViews,
      totalSaves: savedCounts,
      jobs,
    };
  }

  async getSingleJobMetrics(maTin: string): Promise<{
    maTin: string;
    tieuDe: string;
    maDoanhNghiep: string;
    tenDoanhNghiep: string;
    trangThai: JobStatus;
    soLuotXem: number;
    soLuotLuu: number;
  } | null> {
    const row = await this.prisma.jobPosting.findUnique({
      where: { maTin: maTin },
      include: {
        company: true,
        _count: {
          select: { savedJobs: true },
        },
      },
    });

    if (!row) return null;

    return {
      maTin: row.maTin,
      tieuDe: row.tieuDe,
      maDoanhNghiep: row.maDoanhNghiep,
      tenDoanhNghiep: row.company?.tenDoanhNghiep ?? 'Unknown Company',
      trangThai: row.trangThai as JobStatus,
      soLuotXem: row.soLuotXem,
      soLuotLuu: row._count.savedJobs,
    };
  }
}
