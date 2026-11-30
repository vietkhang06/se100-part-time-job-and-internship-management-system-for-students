import { StudentProfileEntity } from '../entities/student-profile.entity';
import { JobSeekingStatus } from '@campusjob/contracts';

export const STUDENT_PROFILE_REPOSITORY_TOKEN = Symbol(
  'STUDENT_PROFILE_REPOSITORY_TOKEN',
);

export interface UpdateStudentProfileData {
  university?: string | null;
  major?: string | null;
  graduationYear?: number | null;
  jobSeekingStatus?: JobSeekingStatus;
  bio?: string | null;
  skills?: string[];
}

export interface IStudentProfileRepository {
  findById(id: string): Promise<StudentProfileEntity | null>;
  findByUserId(userId: string): Promise<StudentProfileEntity | null>;
  findByVerifiedCampusEmail(campusEmail: string): Promise<StudentProfileEntity | null>;
  createOrFind(userId: string): Promise<StudentProfileEntity>;
  updateByUserId(
    userId: string,
    data: UpdateStudentProfileData,
  ): Promise<StudentProfileEntity>;
}
