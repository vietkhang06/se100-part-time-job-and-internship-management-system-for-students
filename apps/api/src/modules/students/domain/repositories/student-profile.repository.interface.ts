import { StudentProfileEntity } from '../entities/student-profile.entity';
import { JobSeekingStatus } from '@campusjob/contracts';

export const STUDENT_PROFILE_REPOSITORY_TOKEN = Symbol(
  'STUDENT_PROFILE_REPOSITORY_TOKEN',
);

export interface UpdateStudentProfileData {
  maSinhVien?: string | null;
  truong?: string | null;
  chuyenNganh?: string | null;
  namTotNghiep?: number | null;
  namHoc?: number | null;
  trangThaiTimViec?: JobSeekingStatus;
  gioiThieu?: string | null;
  kyNang?: string[];
}

export interface AvatarUpdateResult {
  previousAvatarFileAssetId: string | null;
  profile: StudentProfileEntity;
}

export interface IStudentProfileRepository {
  findById(id: string): Promise<StudentProfileEntity | null>;
  findByUserId(maTaiKhoan: string): Promise<StudentProfileEntity | null>;
  findAvatarFileAssetIdByUserId(maTaiKhoan: string): Promise<string | null>;
  findByVerifiedCampusEmail(emailTruong: string): Promise<StudentProfileEntity | null>;
  createOrFind(maTaiKhoan: string): Promise<StudentProfileEntity>;
  updateByUserId(
    maTaiKhoan: string,
    data: UpdateStudentProfileData,
  ): Promise<StudentProfileEntity>;
  updateAvatarByUserId(
    maTaiKhoan: string,
    maTepAnhDaiDien: string | null,
  ): Promise<AvatarUpdateResult>;
}
