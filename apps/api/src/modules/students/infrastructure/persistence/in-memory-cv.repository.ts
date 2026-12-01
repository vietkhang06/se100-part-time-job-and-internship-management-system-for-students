import { Injectable } from '@nestjs/common';
import {
  CreateCvData,
  ICvRepository,
  UpdateCvData,
} from '../../domain/repositories/cv.repository.interface';
import { CvEntity } from '../../domain/entities/cv.entity';

/**
 * In-memory CV Repository hỗ trợ kiểm thử và tích hợp Contract-First song song
 */
@Injectable()
export class InMemoryCvRepository implements ICvRepository {
  private readonly store: Map<string, CvEntity> = new Map();

  constructor() {
    this.seedDefaults();
  }

  seedDefaults(): void {
    // 1. CV mẫu để sinh viên test thử nghiệm UC38
    this.store.set(
      'cv-sample-test',
      new CvEntity(
        'cv-sample-test',
        'default-student-profile',
        'default-user-id',
        'CV Lập trình viên Backend NestJS (Mẫu thử nghiệm UC38)',
        'Đam mê phát triển microservices và kiến trúc phần mềm sạch',
        true,
        'https://storage.campusjob.vn/cvs/sample-backend.pdf',
        ['NestJS', 'TypeScript', 'PostgreSQL', 'Docker'],
        [
          {
            school: 'Đại học Bách Khoa TP.HCM',
            chuyenNganh: 'Khoa học Máy tính',
            startDate: '2021-09',
            endDate: '2025-06',
            gpa: '3.6/4.0',
          },
        ],
        [
          {
            company: 'FPT Software',
            position: 'Backend Intern',
            startDate: '2024-06',
            endDate: '2024-12',
            description: 'Xây dựng API dịch vụ tuyển dụng',
          },
        ],
        [
          {
            name: 'CampusJob System',
            vaiTro: 'Backend Developer',
            startDate: '2024-01',
            endDate: '2024-05',
            description: 'Hệ thống việc làm thêm sinh viên',
          },
        ],
        [],
        new Date('2026-02-01'),
        new Date('2026-02-15'),
      ),
    );

    // 2. CV của sinh viên khác (Dùng để kiểm thử bảo mật Anti-IDOR)
    this.store.set(
      'cv-alien-forbidden',
      new CvEntity(
        'cv-alien-forbidden',
        'other-stranger-student-profile-id',
        'stranger-user-id',
        'CV của người khác (Bảo mật Anti-IDOR)',
        'Hồ sơ bảo mật của sinh viên khác',
        false,
        null,
        ['Python', 'Machine Learning'],
        [],
        [],
        [],
        [],
        new Date('2026-03-01'),
        new Date('2026-03-01'),
      ),
    );
  }

  ensureSampleForProfile(profileId: string): void {
    const existing = this.store.get('cv-sample-test');
    if (existing) {
      this.store.set(
        'cv-sample-test',
        new CvEntity(
          existing.maCV,
          profileId,
          existing.maTaiKhoan,
          existing.tenCV,
          existing.tomTat,
          existing.macDinh,
          existing.duongDanTep,
          existing.kyNang,
          existing.hocVan,
          existing.kinhNghiem,
          existing.duAn,
          existing.chungChi,
          existing.thoiDiemTao,
          existing.thoiDiemCapNhat,
          existing.maTep ?? null,
        ),
      );
    }
  }

  async findById(id: string): Promise<CvEntity | null> {
    return this.store.get(id) ?? null;
  }

  async findByStudentProfileId(maHoSo: string): Promise<CvEntity[]> {
    return Array.from(this.store.values()).filter(
      (cv) => cv.maHoSo === maHoSo,
    );
  }

  async countByStudentProfileId(maHoSo: string): Promise<number> {
    return (await this.findByStudentProfileId(maHoSo)).length;
  }

  async create(data: CreateCvData): Promise<CvEntity> {
    const cv = new CvEntity(
      `cv-${Date.now()}`,
      data.maHoSo,
      'user-id',
      data.tenCV,
      data.tomTat,
      data.macDinh ?? false,
      data.duongDanTep,
      data.kyNang ?? [],
      data.hocVan ?? [],
      data.kinhNghiem ?? [],
      data.duAn ?? [],
      data.chungChi ?? [],
      new Date(),
      new Date(),
      data.maTep ?? null,
    );
    this.store.set(cv.maCV, cv);
    return cv;
  }

  async update(id: string, data: UpdateCvData): Promise<CvEntity> {
    const existing = await this.findById(id);
    if (!existing) throw new Error('CV not found');
    const updated = new CvEntity(
      existing.maCV,
      existing.maHoSo,
      existing.maTaiKhoan,
      data.tenCV ?? existing.tenCV,
      data.tomTat ?? existing.tomTat,
      data.macDinh ?? existing.macDinh,
      data.duongDanTep ?? existing.duongDanTep,
      data.kyNang ?? existing.kyNang,
      data.hocVan ?? existing.hocVan,
      data.kinhNghiem ?? existing.kinhNghiem,
      data.duAn ?? existing.duAn,
      data.chungChi ?? existing.chungChi,
      existing.thoiDiemTao,
      new Date(),
      data.maTep !== undefined ? data.maTep : (existing.maTep ?? null),
    );
    this.store.set(id, updated);
    return updated;
  }

  async setDefault(maHoSo: string, maCV: string): Promise<void> {
    for (const [id, cv] of this.store.entries()) {
      if (cv.maHoSo === maHoSo) {
        this.store.set(
          id,
          new CvEntity(
            cv.maCV,
            cv.maHoSo,
            cv.maTaiKhoan,
            cv.tenCV,
            cv.tomTat,
            cv.maCV === maCV,
            cv.duongDanTep,
            cv.kyNang,
            cv.hocVan,
            cv.kinhNghiem,
            cv.duAn,
            cv.chungChi,
            cv.thoiDiemTao,
            cv.thoiDiemCapNhat,
            cv.maTep ?? null,
          ),
        );
      }
    }
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }

  async findDefaultByStudentProfileId(maHoSo: string): Promise<CvEntity | null> {
    return (
      Array.from(this.store.values()).find(
        (cv) => cv.maHoSo === maHoSo && cv.macDinh,
      ) ?? null
    );
  }

  async findLatestByStudentProfileId(
    maHoSo: string,
    excludeId?: string,
  ): Promise<CvEntity | null> {
    const list = Array.from(this.store.values())
      .filter((cv) => cv.maHoSo === maHoSo && cv.maCV !== excludeId)
      .sort((a, b) => b.thoiDiemCapNhat.getTime() - a.thoiDiemCapNhat.getTime());
    return list[0] ?? null;
  }

  async isCvInUse(maCV: string): Promise<boolean> {
    void maCV;
    return false;
  }

  save(cv: CvEntity): void {
    this.store.set(cv.maCV, cv);
  }

  clear(): void {
    this.store.clear();
  }
}
