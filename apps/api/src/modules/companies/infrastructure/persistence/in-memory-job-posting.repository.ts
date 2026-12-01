import { Injectable } from '@nestjs/common';
import { JobStatus } from '@campusjob/contracts';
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
export class InMemoryJobPostingRepository
  implements IJobPostingRepository, IJobBranchUsageChecker
{
  private jobs: Map<string, JobPostingEntity> = new Map();
  private idCounter = 1;

  async create(data: CreateJobPostingData): Promise<JobPostingEntity> {
    const id = `job-${this.idCounter++}`;
    const entity = new JobPostingEntity({
      maTin: id,
      maDoanhNghiep: data.maDoanhNghiep,
      maChiNhanh: data.maChiNhanh,
      tieuDe: data.tieuDe,
      moTa: data.moTa,
      nganhNghe: data.nganhNghe,
      loaiCongViec: data.loaiCongViec,
      kyNangYeuCau: data.kyNangYeuCau,
      soLuongTuyen: data.soLuongTuyen,
      mucLuongHienThi: data.mucLuongHienThi,
      luongToiThieu: data.luongToiThieu,
      luongToiDa: data.luongToiDa,
      luongThoaThuan: data.luongThoaThuan,
      lichLamViec: data.lichLamViec,
      quyenLoi: data.quyenLoi,
      hanNop: data.hanNop,
      trangThai: data.trangThai ?? JobStatus.PENDING_APPROVAL,
      lyDoTuChoi: data.lyDoTuChoi ?? null,
      thoiDiemTuChoi: data.thoiDiemTuChoi ?? null,
      biAnKiemDuyet: data.biAnKiemDuyet ?? false,
      soLuotXem: 0,
      thoiDiemTao: new Date(),
      thoiDiemCapNhat: new Date(),
    });
    this.jobs.set(id, entity);
    return entity;
  }

  async findById(id: string): Promise<JobPostingEntity | null> {
    const job = this.jobs.get(id);
    return job ? new JobPostingEntity(job) : null;
  }

  async findByCompanyId(
    maDoanhNghiep: string,
    options?: { status?: JobStatus; page?: number; limit?: number },
  ): Promise<{ jobs: JobPostingEntity[]; total: number }> {
    let matched = Array.from(this.jobs.values()).filter(
      (j) => j.maDoanhNghiep === maDoanhNghiep,
    );

    if (options?.status) {
      matched = matched.filter((j) => j.trangThai === options.status);
    }

    matched.sort((a, b) => b.thoiDiemTao.getTime() - a.thoiDiemTao.getTime());

    const total = matched.length;
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 20;
    const skip = (page - 1) * limit;
    const paged = matched.slice(skip, skip + limit);

    return {
      jobs: paged.map((j) => new JobPostingEntity(j)),
      total,
    };
  }

  async update(id: string, data: UpdateJobPostingData): Promise<JobPostingEntity> {
    const existing = this.jobs.get(id);
    if (!existing) {
      throw new Error(`JobPosting ${id} not found`);
    }

    const updated = new JobPostingEntity({
      maTin: existing.maTin,
      maDoanhNghiep: existing.maDoanhNghiep,
      maChiNhanh: data.maChiNhanh ?? existing.maChiNhanh,
      tieuDe: data.tieuDe ?? existing.tieuDe,
      moTa: data.moTa ?? existing.moTa,
      nganhNghe: data.nganhNghe ?? existing.nganhNghe,
      loaiCongViec: data.loaiCongViec ?? existing.loaiCongViec,
      kyNangYeuCau: data.kyNangYeuCau ?? existing.kyNangYeuCau,
      soLuongTuyen: data.soLuongTuyen ?? existing.soLuongTuyen,
      mucLuongHienThi: data.mucLuongHienThi !== undefined ? data.mucLuongHienThi : existing.mucLuongHienThi,
      luongToiThieu: data.luongToiThieu !== undefined ? data.luongToiThieu : existing.luongToiThieu,
      luongToiDa: data.luongToiDa !== undefined ? data.luongToiDa : existing.luongToiDa,
      luongThoaThuan: data.luongThoaThuan !== undefined ? data.luongThoaThuan : existing.luongThoaThuan,
      lichLamViec: data.lichLamViec !== undefined ? data.lichLamViec : existing.lichLamViec,
      quyenLoi: data.quyenLoi !== undefined ? data.quyenLoi : existing.quyenLoi,
      hanNop: data.hanNop ?? existing.hanNop,
      trangThai: data.trangThai ?? existing.trangThai,
      lyDoTuChoi: data.lyDoTuChoi !== undefined ? data.lyDoTuChoi : existing.lyDoTuChoi,
      thoiDiemTuChoi: data.thoiDiemTuChoi !== undefined ? data.thoiDiemTuChoi : existing.thoiDiemTuChoi,
      biAnKiemDuyet: data.biAnKiemDuyet !== undefined ? data.biAnKiemDuyet : existing.biAnKiemDuyet,
      soLuotXem: existing.soLuotXem,
      thoiDiemTao: existing.thoiDiemTao,
      thoiDiemCapNhat: new Date(),
    });

    this.jobs.set(id, updated);
    return updated;
  }

  async countByBranchId(maChiNhanh: string): Promise<number> {
    return Array.from(this.jobs.values()).filter((j) => j.maChiNhanh === maChiNhanh).length;
  }

  // IJobBranchUsageChecker implementation
  async isBranchInUse(maChiNhanh: string): Promise<boolean> {
    const count = await this.countByBranchId(maChiNhanh);
    return count > 0;
  }

  async assertBranchBelongsToCompany(maChiNhanh: string, maDoanhNghiep: string): Promise<void> {
    // Verified by repository / use case
  }

  async searchPublic(
    options: SearchPublicJobsOptions,
  ): Promise<{ jobs: PublicJobWithDetails[]; total: number }> {
    const now = new Date();
    let matched = Array.from(this.jobs.values()).filter((j) => {
      if (j.trangThai !== JobStatus.OPEN) return false;
      if (j.hanNop.getTime() <= now.getTime()) return false;
      if (j.biAnKiemDuyet) return false;
      if (options.keyword) {
        const kw = options.keyword.toLowerCase();
        const matchTitle = j.tieuDe.toLowerCase().includes(kw);
        const matchDesc = j.moTa.toLowerCase().includes(kw);
        if (!matchTitle && !matchDesc) return false;
      }
      if (options.nganhNghe && j.nganhNghe.toLowerCase() !== options.nganhNghe.toLowerCase()) {
        return false;
      }
      if (options.loaiCongViec && j.loaiCongViec !== options.loaiCongViec) {
        return false;
      }
      if (options.lichLamViec) {
        if (!j.lichLamViec || !j.lichLamViec.toLowerCase().includes(options.lichLamViec.toLowerCase())) {
          return false;
        }
      }
      if (options.luongToiThieu !== undefined) {
        if (!j.luongThoaThuan) {
          if (j.luongToiDa !== null && j.luongToiDa < options.luongToiThieu) return false;
          if (j.luongToiThieu !== null && j.luongToiThieu < options.luongToiThieu && j.luongToiDa === null) return false;
        }
      }
      if (options.luongToiDa !== undefined) {
        if (!j.luongThoaThuan) {
          if (j.luongToiThieu !== null && j.luongToiThieu > options.luongToiDa) return false;
        }
      }
      return true;
    });

    matched.sort((a, b) => {
      const timeDiff = b.thoiDiemTao.getTime() - a.thoiDiemTao.getTime();
      if (timeDiff !== 0) return timeDiff;
      return b.maTin.localeCompare(a.maTin);
    });

    const total = matched.length;
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const skip = (page - 1) * limit;
    const paged = matched.slice(skip, skip + limit);

    return {
      jobs: paged.map((j) => ({
        job: new JobPostingEntity(j),
        tenDoanhNghiep: 'Test Company',
        duongDanLogoDoanhNghiep: null,
        thanhPhoChiNhanh: 'Ho Chi Minh',
        tenChiNhanh: 'Headquarter',
      })),
      total,
    };
  }

  async findPublicById(id: string): Promise<PublicJobWithDetails | null> {
    const job = this.jobs.get(id);
    if (!job) return null;

    const now = new Date();
    if (job.hanNop.getTime() <= now.getTime()) {
      if (job.trangThai !== JobStatus.CLOSED) {
        await this.update(job.maTin, { trangThai: JobStatus.CLOSED });
      }
      return null;
    }

    if (job.trangThai !== JobStatus.OPEN || job.biAnKiemDuyet) {
      return null;
    }

    return {
      job: new JobPostingEntity(job),
      tenDoanhNghiep: 'Test Company',
      duongDanLogoDoanhNghiep: null,
      thanhPhoChiNhanh: 'Ho Chi Minh',
      tenChiNhanh: 'Headquarter',
    };
  }

  private views: Set<string> = new Set();

  async recordPublicView(maTin: string, khoaNguoiXem: string): Promise<boolean> {
    const job = this.jobs.get(maTin);
    if (!job) return false;
    const today = new Date().toISOString().slice(0, 10);
    const logKey = `${maTin}:${khoaNguoiXem}:${today}`;
    if (this.views.has(logKey)) {
      return false;
    }
    this.views.add(logKey);
    (job as any).soLuotXem = (job.soLuotXem || 0) + 1;
    return true;
  }

  async closeExpiredJobs(): Promise<number> {
    const now = new Date();
    let count = 0;
    for (const job of this.jobs.values()) {
      if (job.trangThai !== JobStatus.CLOSED && job.hanNop.getTime() < now.getTime()) {
        (job as any).trangThai = JobStatus.CLOSED;
        count++;
      }
    }
    return count;
  }

  async findExpiringJobs(
    now: Date,
    withinDays: number,
  ): Promise<JobPostingEntity[]> {
    const threshold = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000);
    const expiring: JobPostingEntity[] = [];
    for (const job of this.jobs.values()) {
      if (
        job.trangThai === JobStatus.OPEN &&
        job.hanNop.getTime() > now.getTime() &&
        job.hanNop.getTime() <= threshold.getTime()
      ) {
        expiring.push(new JobPostingEntity(job));
      }
    }
    return expiring;
  }

  async getAdminJobMetrics(): Promise<{
    totalJobs: number;
    totalViews: number;
    totalSaves: number;
    jobs: {
      maTin: string;
      tieuDe: string;
      maDoanhNghiep: string;
      tenDoanhNghiep: string;
      trangThai: JobStatus;
      soLuotXem: number;
      soLuotLuu: number;
    }[];
  }> {
    const all = Array.from(this.jobs.values());
    const totalJobs = all.length;
    const totalViews = all.reduce((sum, j) => sum + (j.soLuotXem || 0), 0);
    const jobs = all.map((j) => ({
      maTin: j.maTin,
      tieuDe: j.tieuDe,
      maDoanhNghiep: j.maDoanhNghiep,
      tenDoanhNghiep: 'Test Company',
      trangThai: j.trangThai,
      soLuotXem: j.soLuotXem || 0,
      soLuotLuu: 0,
    }));
    return {
      totalJobs,
      totalViews,
      totalSaves: 0,
      jobs,
    };
  }

  async getSingleJobMetrics(
    maTin: string,
  ): Promise<{
    maTin: string;
    tieuDe: string;
    maDoanhNghiep: string;
    tenDoanhNghiep: string;
    trangThai: JobStatus;
    soLuotXem: number;
    soLuotLuu: number;
  } | null> {
    const job = this.jobs.get(maTin);
    if (!job) return null;
    return {
      maTin: job.maTin,
      tieuDe: job.tieuDe,
      maDoanhNghiep: job.maDoanhNghiep,
      tenDoanhNghiep: 'Test Company',
      trangThai: job.trangThai,
      soLuotXem: job.soLuotXem || 0,
      soLuotLuu: 0,
    };
  }

  // Test helpers
  clear(): void {
    this.jobs.clear();
    this.idCounter = 1;
  }

  seed(entity: JobPostingEntity): void {
    this.jobs.set(entity.maTin, entity);
  }
}
