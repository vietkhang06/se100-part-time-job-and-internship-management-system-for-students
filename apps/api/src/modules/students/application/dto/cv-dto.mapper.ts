import { CvDto, CvListItemDto } from '@campusjob/contracts';
import { CvEntity } from '../../domain/entities/cv.entity';

/** Maps CvEntity to full CvDto consistently across use cases. */
export function mapCvToDto(
  cv: CvEntity,
  studentId: string = cv.studentProfileId,
  userId: string = cv.userId,
): CvDto {
  return {
    id: cv.id,
    studentId,
    userId,
    title: cv.title,
    summary: cv.summary,
    isDefault: cv.isDefault,
    fileUrl: cv.fileUrl,
    fileAssetId: cv.fileAssetId ?? null,
    fileAsset: cv.fileAsset ?? null,
    educations: cv.educations,
    experiences: cv.experiences,
    skills: cv.skills,
    projects: cv.projects,
    certifications: cv.certifications,
    languages: cv.languages,
    createdAt: cv.createdAt.toISOString(),
    updatedAt: cv.updatedAt.toISOString(),
  };
}

/** Maps CvEntity to lightweight CvListItemDto for CV listing. */
export function mapCvToListItemDto(cv: CvEntity): CvListItemDto {
  return {
    id: cv.id,
    title: cv.title,
    isDefault: cv.isDefault,
    fileUrl: cv.fileUrl,
    fileAssetId: cv.fileAssetId ?? null,
    fileAsset: cv.fileAsset ?? null,
    skills: cv.skills,
    createdAt: cv.createdAt.toISOString(),
    updatedAt: cv.updatedAt.toISOString(),
  };
}

