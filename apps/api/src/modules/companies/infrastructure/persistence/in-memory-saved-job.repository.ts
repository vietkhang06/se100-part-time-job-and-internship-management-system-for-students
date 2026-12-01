import { Injectable } from '@nestjs/common';
import { JobStatus } from '@campusjob/contracts';
import { SavedJobEntity } from '../../domain/entities/saved-job.entity';
import {
  ISavedJobRepository,
  SavedJobWithDetails,
} from '../../domain/repositories/saved-job.repository.interface';
import { InMemoryJobPostingRepository } from './in-memory-job-posting.repository';

@Injectable()
export class InMemorySavedJobRepository implements ISavedJobRepository {
  private savedJobs: Map<string, SavedJobEntity> = new Map();
  private jobRepo?: InMemoryJobPostingRepository;

  constructor(jobRepo?: InMemoryJobPostingRepository) {
    this.jobRepo = jobRepo;
  }

  async save(maTaiKhoanSinhVien: string, maTin: string): Promise<SavedJobEntity> {
    const key = `${maTaiKhoanSinhVien}:${maTin}`;
    const existing = this.savedJobs.get(key);
    if (existing) {
      return existing;
    }

    const entity = new SavedJobEntity({
      maTinDaLuu: `saved-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      maTaiKhoanSinhVien,
      maTin,
      thoiDiemLuu: new Date(),
    });

    this.savedJobs.set(key, entity);
    return entity;
  }

  async unsave(maTaiKhoanSinhVien: string, maTin: string): Promise<boolean> {
    const key = `${maTaiKhoanSinhVien}:${maTin}`;
    return this.savedJobs.delete(key);
  }

  async findByStudentId(
    maTaiKhoanSinhVien: string,
    options?: { page?: number; limit?: number },
  ): Promise<{ items: SavedJobWithDetails[]; total: number }> {
    const matched: SavedJobWithDetails[] = [];
    const now = new Date();

    for (const s of this.savedJobs.values()) {
      if (s.maTaiKhoanSinhVien !== maTaiKhoanSinhVien) continue;

      let isAvailable = true;
      let jobEntity = null;
      if (this.jobRepo) {
        const job = await this.jobRepo.findById(s.maTin);
        jobEntity = job;
        if (
          !job ||
          job.trangThai !== JobStatus.OPEN ||
          job.biAnKiemDuyet ||
          job.hanNop.getTime() <= now.getTime()
        ) {
          isAvailable = false;
        }
      }

      matched.push({
        savedJob: new SavedJobEntity({
          maTinDaLuu: s.maTinDaLuu,
          maTaiKhoanSinhVien: s.maTaiKhoanSinhVien,
          maTin: s.maTin,
          thoiDiemLuu: s.thoiDiemLuu,
          job: jobEntity,
        }),
        isAvailable,
        tenDoanhNghiep: 'Test Company',
        duongDanLogoDoanhNghiep: null,
        thanhPhoChiNhanh: 'Ho Chi Minh',
        tenChiNhanh: 'Headquarter',
      });
    }

    matched.sort(
      (a, b) => b.savedJob.thoiDiemLuu.getTime() - a.savedJob.thoiDiemLuu.getTime(),
    );

    const total = matched.length;
    const page = Math.max(1, options?.page ?? 1);
    const limit = Math.min(Math.max(1, options?.limit ?? 10), 50);
    const skip = (page - 1) * limit;
    const items = matched.slice(skip, skip + limit);

    return { items, total };
  }

  async findSavedJobIds(maTaiKhoanSinhVien: string): Promise<string[]> {
    const ids: string[] = [];
    for (const s of this.savedJobs.values()) {
      if (s.maTaiKhoanSinhVien === maTaiKhoanSinhVien) {
        ids.push(s.maTin);
      }
    }
    return ids;
  }

  async isSaved(maTaiKhoanSinhVien: string, maTin: string): Promise<boolean> {
    return this.savedJobs.has(`${maTaiKhoanSinhVien}:${maTin}`);
  }

  async countByJobId(maTin: string): Promise<number> {
    let count = 0;
    for (const s of this.savedJobs.values()) {
      if (s.maTin === maTin) count++;
    }
    return count;
  }

  async countByJobIds(danhSachMaTin: string[]): Promise<Record<string, number>> {
    const res: Record<string, number> = {};
    for (const id of danhSachMaTin) {
      res[id] = 0;
    }
    for (const s of this.savedJobs.values()) {
      if (res[s.maTin] !== undefined) {
        res[s.maTin]++;
      }
    }
    return res;
  }

  clear(): void {
    this.savedJobs.clear();
  }
}
