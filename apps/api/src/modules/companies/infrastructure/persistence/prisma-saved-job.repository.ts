import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  CompanyVerificationStatus,
  JobStatus,
  JobType,
} from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { SavedJobEntity } from '../../domain/entities/saved-job.entity';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import {
  ISavedJobRepository,
  SavedJobWithDetails,
} from '../../domain/repositories/saved-job.repository.interface';

@Injectable()
export class PrismaSavedJobRepository implements ISavedJobRepository {
  constructor(private readonly prisma: PrismaService) {}

  async save(maTaiKhoanSinhVien: string, maTin: string): Promise<SavedJobEntity> {
    const existing = await this.prisma.savedJob.findUnique({
      where: {
        maTaiKhoanSinhVien_maTin: { maTaiKhoanSinhVien, maTin },
      },
    });

    if (existing) {
      return new SavedJobEntity({
        maTinDaLuu: existing.maTinDaLuu,
        maTaiKhoanSinhVien: existing.maTaiKhoanSinhVien,
        maTin: existing.maTin,
        thoiDiemLuu: existing.thoiDiemLuu,
      });
    }

    try {
      const created = await this.prisma.savedJob.create({
        data: {
          maTaiKhoanSinhVien,
          maTin,
        },
      });

      return new SavedJobEntity({
        maTinDaLuu: created.maTinDaLuu,
        maTaiKhoanSinhVien: created.maTaiKhoanSinhVien,
        maTin: created.maTin,
        thoiDiemLuu: created.thoiDiemLuu,
      });
    } catch (err: any) {
      // Concurrency protection: if created concurrently, return existing
      if (err?.code === 'P2002') {
        const row = await this.prisma.savedJob.findUnique({
          where: { maTaiKhoanSinhVien_maTin: { maTaiKhoanSinhVien, maTin } },
        });
        if (row) {
          return new SavedJobEntity({
            maTinDaLuu: row.maTinDaLuu,
            maTaiKhoanSinhVien: row.maTaiKhoanSinhVien,
            maTin: row.maTin,
            thoiDiemLuu: row.thoiDiemLuu,
          });
        }
      }
      throw err;
    }
  }

  async unsave(maTaiKhoanSinhVien: string, maTin: string): Promise<boolean> {
    try {
      await this.prisma.savedJob.delete({
        where: {
          maTaiKhoanSinhVien_maTin: { maTaiKhoanSinhVien, maTin },
        },
      });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2025') {
        // Record to delete does not exist -> idempotent success
        return false;
      }
      throw err;
    }
  }

  async findByStudentId(
    maTaiKhoanSinhVien: string,
    options?: { page?: number; limit?: number },
  ): Promise<{ items: SavedJobWithDetails[]; total: number }> {
    const page = Math.max(1, options?.page ?? 1);
    const limit = Math.min(Math.max(1, options?.limit ?? 10), 50);
    const skip = (page - 1) * limit;

    const where = { maTaiKhoanSinhVien };

    const [rows, total] = await Promise.all([
      this.prisma.savedJob.findMany({
        where,
        include: {
          job: {
            include: {
              company: true,
              branch: true,
            },
          },
        },
        orderBy: [{ thoiDiemLuu: 'desc' }, { maTinDaLuu: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.savedJob.count({ where }),
    ]);

    const now = new Date();

    const items: SavedJobWithDetails[] = rows.map((r) => {
      const j = r.job;
      const isAvailable =
        j.trangThai === (JobStatus.OPEN as any) &&
        j.hanNop.getTime() > now.getTime() &&
        !j.biAnKiemDuyet &&
        j.company?.trangThaiXacThuc ===
          (CompanyVerificationStatus.VERIFIED as any);

      const jobEntity = new JobPostingEntity({
        maTin: j.maTin,
        maDoanhNghiep: j.maDoanhNghiep,
        maChiNhanh: j.maChiNhanh,
        tieuDe: j.tieuDe,
        moTa: j.moTa,
        nganhNghe: j.nganhNghe,
        loaiCongViec: j.loaiCongViec as JobType,
        kyNangYeuCau: j.kyNangYeuCau,
        soLuongTuyen: j.soLuongTuyen,
        mucLuongHienThi: j.mucLuongHienThi,
        luongToiThieu: j.luongToiThieu ? Number(j.luongToiThieu) : null,
        luongToiDa: j.luongToiDa ? Number(j.luongToiDa) : null,
        luongThoaThuan: j.luongThoaThuan,
        lichLamViec: j.lichLamViec,
        quyenLoi: j.quyenLoi,
        hanNop: j.hanNop,
        trangThai: j.trangThai as JobStatus,
        soLuotXem: j.soLuotXem,
        lyDoTuChoi: null, // sanitize
        thoiDiemTuChoi: null, // sanitize
        biAnKiemDuyet: false, // sanitize
        thoiDiemTao: j.thoiDiemTao,
        thoiDiemCapNhat: j.thoiDiemCapNhat,
      });

      const savedEntity = new SavedJobEntity({
        maTinDaLuu: r.maTinDaLuu,
        maTaiKhoanSinhVien: r.maTaiKhoanSinhVien,
        maTin: r.maTin,
        thoiDiemLuu: r.thoiDiemLuu,
        job: jobEntity,
      });

      return {
        savedJob: savedEntity,
        isAvailable,
        tenDoanhNghiep: j.company?.tenDoanhNghiep ?? 'Unknown Company',
        duongDanLogoDoanhNghiep: j.company?.duongDanLogo ?? null,
        thanhPhoChiNhanh: j.branch?.thanhPho ?? '',
        tenChiNhanh: j.branch?.tenChiNhanh ?? '',
      };
    });

    return { items, total };
  }

  async findSavedJobIds(maTaiKhoanSinhVien: string): Promise<string[]> {
    const rows = await this.prisma.savedJob.findMany({
      where: { maTaiKhoanSinhVien },
      select: { maTin: true },
      orderBy: { thoiDiemLuu: 'desc' },
    });
    return rows.map((r) => r.maTin);
  }

  async isSaved(maTaiKhoanSinhVien: string, maTin: string): Promise<boolean> {
    const count = await this.prisma.savedJob.count({
      where: { maTaiKhoanSinhVien, maTin },
    });
    return count > 0;
  }

  async countByJobId(maTin: string): Promise<number> {
    return this.prisma.savedJob.count({
      where: { maTin },
    });
  }

  async countByJobIds(danhSachMaTin: string[]): Promise<Record<string, number>> {
    if (danhSachMaTin.length === 0) return {};

    const groups = await this.prisma.savedJob.groupBy({
      by: ['maTin'],
      where: {
        maTin: { in: danhSachMaTin },
      },
      _count: {
        maTinDaLuu: true,
      },
    });

    const result: Record<string, number> = {};
    danhSachMaTin.forEach((id) => {
      result[id] = 0;
    });
    groups.forEach((g) => {
      result[g.maTin] = g._count.maTinDaLuu;
    });

    return result;
  }
}
