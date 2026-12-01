import { SavedJobEntity } from '../entities/saved-job.entity';

export const SAVED_JOB_REPOSITORY_TOKEN = Symbol('SAVED_JOB_REPOSITORY_TOKEN');

export interface SavedJobWithDetails {
  savedJob: SavedJobEntity;
  isAvailable: boolean;
  tenDoanhNghiep: string;
  duongDanLogoDoanhNghiep?: string | null;
  thanhPhoChiNhanh: string;
  tenChiNhanh: string;
}

export interface ISavedJobRepository {
  save(maTaiKhoanSinhVien: string, maTin: string): Promise<SavedJobEntity>;
  unsave(maTaiKhoanSinhVien: string, maTin: string): Promise<boolean>;
  findByStudentId(
    maTaiKhoanSinhVien: string,
    options?: { page?: number; limit?: number },
  ): Promise<{ items: SavedJobWithDetails[]; total: number }>;
  findSavedJobIds(maTaiKhoanSinhVien: string): Promise<string[]>;
  isSaved(maTaiKhoanSinhVien: string, maTin: string): Promise<boolean>;
  countByJobId(maTin: string): Promise<number>;
  countByJobIds(danhSachMaTin: string[]): Promise<Record<string, number>>;
}
