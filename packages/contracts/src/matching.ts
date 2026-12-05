export type MatchingCalculationStatus = 'PGVECTOR_READY' | 'PENDING_VECTOR' | 'FALLBACK_USED' |
  'INSUFFICIENT_DATA' | 'INVALID_POLICY' | 'INPUT_NOT_CAPTURED';
export interface MatchingFactorDto {
  name: 'R' | 'P' | 'E' | 'D' | 'J' | 'S';
  score: number;
  configuredWeight: number;
  effectiveWeight: number;
  weightedContribution: number;
  status: 'AVAILABLE' | 'MISSING_EVIDENCE' | 'NOT_APPLICABLE';
  calculationMethod: string;
  evidence: string[];
}
export interface MatchingResultDto {
  state: 'AVAILABLE' | 'PROVISIONAL' | 'UNAVAILABLE';
  calculationStatus: MatchingCalculationStatus;
  reason: string | null;
  value: number | null;
  evaluatedAt: string | null;
  coreScore: number | null;
  githubScore: number | null;
  overallScore: number | null;
  coreWeight: number;
  githubWeight: number;
  githubReason: 'NO_VERIFIED_GITHUB_SOURCE';
  classification: 'PHU_HOP' | 'CAN_NHAC' | 'KHONG_PHU_HOP' | 'CHUA_KHA_DUNG';
  factors: MatchingFactorDto[];
  required: { total: number; matched: number; missing: string[] };
  preferred: { total: number; matched: number; missing: string[] };
  trace: { snapshotId: string; cvVersion: string; jdVersion: string; policyVersion: string;
    algorithmVersion: string; aliasVersion: string; embeddingModel: string | null;
    modelDigest: string | null; dimension: number | null; semanticMethod: string } | null;
}
export interface MatchingRetryResponseDto {
  queued: boolean;
  workerEnabled: boolean;
}
