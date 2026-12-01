import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ReviewVisibility } from '@campusjob/contracts';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ReviewEntity } from '../../domain/entities/review.entity';
import {
  CreateReviewData,
  IReviewRepository,
  ReviewSummary,
} from '../../domain/repositories/review.repository.interface';

@Injectable()
export class PrismaReviewRepository implements IReviewRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: Prisma.ReviewGetPayload<{ include: { phanHoiDoanhNghiep: true } }>): ReviewEntity {
    return new ReviewEntity({
      maDanhGia: raw.maDanhGia,
      maPhieu: raw.maPhieu,
      maTaiKhoanSinhVien: raw.maTaiKhoanSinhVien,
      maDoanhNghiep: raw.maDoanhNghiep,
      soSao: raw.soSao,
      noiDung: raw.noiDung ?? null,
      cheDoHienThi: raw.cheDoHienThi as ReviewVisibility,
      thoiDiemTao: raw.thoiDiemTao,
      phanHoiDoanhNghiep: raw.phanHoiDoanhNghiep
        ? { maNhaTuyenDung: raw.phanHoiDoanhNghiep.maNhaTuyenDung, noiDung: raw.phanHoiDoanhNghiep.noiDung, thoiDiemTao: raw.phanHoiDoanhNghiep.thoiDiemTao }
        : null,
    });
  }

  async create(data: CreateReviewData): Promise<{ review: ReviewEntity | null; duplicate: boolean }> {
    try {
      const raw = await this.prisma.review.create({
        data: {
          maPhieu: data.maPhieu,
          maTaiKhoanSinhVien: data.maTaiKhoanSinhVien,
          maDoanhNghiep: data.maDoanhNghiep,
          soSao: data.soSao,
          noiDung: data.noiDung,
        },
        include: { phanHoiDoanhNghiep: true },
      });
      return { review: this.toDomain(raw), duplicate: false };
    } catch (err: unknown) {
      // applicationId UNIQUE: mỗi hồ sơ ứng tuyển chỉ có một đánh giá, kể cả khi hai request chạy song song.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { review: null, duplicate: true };
      }
      throw err;
    }
  }

  async findById(id: string): Promise<ReviewEntity | null> {
    const raw = await this.prisma.review.findUnique({ where: { maDanhGia: id }, include: { phanHoiDoanhNghiep: true } });
    return raw ? this.toDomain(raw) : null;
  }

  async listByStudent(
    maTaiKhoanSinhVien: string,
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const where = { maTaiKhoanSinhVien };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        include: { phanHoiDoanhNghiep: true },
        orderBy: [{ thoiDiemTao: 'desc' }, { maDanhGia: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async listVisibleByCompany(
    maDoanhNghiep: string,
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const where = { maDoanhNghiep, cheDoHienThi: ReviewVisibility.VISIBLE };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        include: { phanHoiDoanhNghiep: true },
        orderBy: [{ thoiDiemTao: 'desc' }, { maDoanhNghiep: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);
    return { items: rows.map((r) => this.toDomain(r)), total };
  }

  async summarizeVisibleByCompany(maDoanhNghiep: string): Promise<ReviewSummary> {
    const where = { maDoanhNghiep, cheDoHienThi: ReviewVisibility.VISIBLE };
    const grouped = await this.prisma.review.groupBy({
      by: ['soSao'],
      where,
      _count: { _all: true },
    });

    const distribution: ReviewSummary['distribution'] = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let total = 0;
    let sum = 0;
    for (const row of grouped) {
      const key = String(row.soSao) as keyof ReviewSummary['distribution'];
      if (key in distribution) distribution[key] = row._count._all;
      total += row._count._all;
      sum += row.soSao * row._count._all;
    }
    return { averageRating: total === 0 ? null : sum / total, totalReviews: total, distribution };
  }

  async createReply(data: {
    maDanhGia: string;
    maNhaTuyenDung: string;
    noiDung: string;
  }): Promise<{ created: boolean }> {
    try {
      await this.prisma.reviewReply.create({
        data: { maDanhGia: data.maDanhGia, maNhaTuyenDung: data.maNhaTuyenDung, noiDung: data.noiDung },
      });
      return { created: true };
    } catch (err: unknown) {
      // reviewId UNIQUE: chỉ một phản hồi cho mỗi đánh giá.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { created: false };
      }
      throw err;
    }
  }

  async setVisibility(id: string, cheDoHienThi: ReviewVisibility): Promise<boolean> {
    const result = await this.prisma.review.updateMany({ where: { maDanhGia: id }, data: { cheDoHienThi: cheDoHienThi } });
    return result.count === 1;
  }
}
