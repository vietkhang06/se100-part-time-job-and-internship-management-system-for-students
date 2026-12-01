import { JobStatus, JobType } from '@campusjob/contracts';
import { JobPostingEntity } from '../entities/job-posting.entity';

export const JOB_POSTING_REPOSITORY_TOKEN = Symbol('JOB_POSTING_REPOSITORY_TOKEN');

export interface CreateJobPostingData {
  maDoanhNghiep: string;
  maChiNhanh: string;
  tieuDe: string;
  moTa: string;
  nganhNghe: string;
  loaiCongViec: JobType;
  kyNangYeuCau: string[];
  soLuongTuyen: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan?: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop: Date;
  trangThai?: JobStatus;
  lyDoTuChoi?: string | null;
  thoiDiemTuChoi?: Date | null;
  biAnKiemDuyet?: boolean;
}

export interface UpdateJobPostingData {
  maChiNhanh?: string;
  tieuDe?: string;
  moTa?: string;
  nganhNghe?: string;
  loaiCongViec?: JobType;
  kyNangYeuCau?: string[];
  soLuongTuyen?: number;
  mucLuongHienThi?: string | null;
  luongToiThieu?: number | null;
  luongToiDa?: number | null;
  luongThoaThuan?: boolean;
  lichLamViec?: string | null;
  quyenLoi?: string | null;
  hanNop?: Date;
  trangThai?: JobStatus;
  lyDoTuChoi?: string | null;
  thoiDiemTuChoi?: Date | null;
  biAnKiemDuyet?: boolean;
}

export interface SearchPublicJobsOptions {
  keyword?: string;
  nganhNghe?: string;
  thanhPho?: string;
  loaiCongViec?: JobType;
  luongToiThieu?: number;
  luongToiDa?: number;
  lichLamViec?: string;
  page?: number;
  limit?: number;
}

export interface PublicJobWithDetails {
  job: JobPostingEntity;
  tenDoanhNghiep: string;
  duongDanLogoDoanhNghiep?: string | null;
  thanhPhoChiNhanh: string;
  tenChiNhanh: string;
}

export interface IJobPostingRepository {
  create(data: CreateJobPostingData): Promise<JobPostingEntity>;
  findById(id: string): Promise<JobPostingEntity | null>;
  findByCompanyId(
    maDoanhNghiep: string,
    options?: { status?: JobStatus; page?: number; limit?: number },
  ): Promise<{ jobs: JobPostingEntity[]; total: number }>;
  update(id: string, data: UpdateJobPostingData): Promise<JobPostingEntity>;
  countByBranchId(maChiNhanh: string): Promise<number>;
  searchPublic(
    options: SearchPublicJobsOptions,
  ): Promise<{ jobs: PublicJobWithDetails[]; total: number }>;
  findPublicById(id: string): Promise<PublicJobWithDetails | null>;
  recordPublicView(maTin: string, khoaNguoiXem: string): Promise<boolean>;
  closeExpiredJobs(now?: Date): Promise<number>;
  findExpiringJobs(now: Date, withinDays: number): Promise<JobPostingEntity[]>;
  getAdminJobMetrics(): Promise<{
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
  }>;
  getSingleJobMetrics(maTin: string): Promise<{
    maTin: string;
    tieuDe: string;
    maDoanhNghiep: string;
    tenDoanhNghiep: string;
    trangThai: JobStatus;
    soLuotXem: number;
    soLuotLuu: number;
  } | null>;
}
