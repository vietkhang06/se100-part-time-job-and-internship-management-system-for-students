export interface StudentRecommendationProfile {
  major: string | null;
  skills: string[];
}

export interface StudentRecommendationProfileSource {
  /** The authenticated User.id. A missing profile is distinct from a profile without a CV. */
  findByUserId(userId: string): Promise<StudentRecommendationProfile | null>;
}

export const STUDENT_RECOMMENDATION_PROFILE_SOURCE = Symbol('STUDENT_RECOMMENDATION_PROFILE_SOURCE');
