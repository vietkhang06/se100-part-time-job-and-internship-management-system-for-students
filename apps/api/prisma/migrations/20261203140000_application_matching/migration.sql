ALTER TABLE "Cv" ADD COLUMN "languages" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "JobPosting" ADD COLUMN "preferredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "ApplicationMatch" (
  "applicationId" TEXT PRIMARY KEY REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "input" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'PENDING_VECTOR',
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseUntil" TIMESTAMP(3),
  "leaseOwner" TEXT,
  "lastErrorCode" TEXT,
  "cvEmbedding" DOUBLE PRECISION[] NOT NULL DEFAULT ARRAY[]::DOUBLE PRECISION[],
  "jdEmbedding" DOUBLE PRECISION[] NOT NULL DEFAULT ARRAY[]::DOUBLE PRECISION[],
  "embeddingModel" TEXT,
  "modelDigest" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ApplicationMatch_state_check" CHECK ("state" IN ('PENDING_VECTOR','FALLBACK_USED','PGVECTOR_READY','INSUFFICIENT_DATA','INVALID_POLICY'))
);
CREATE INDEX "ApplicationMatch_state_nextAttemptAt_idx" ON "ApplicationMatch"("state", "nextAttemptAt");
