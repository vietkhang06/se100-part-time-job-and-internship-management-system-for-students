-- Persist the company status and ownership of each sanction's side effects.
CREATE TABLE "CompanySuspension" (
    "sanctionId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "previousVerificationStatus" "CompanyVerificationStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "suspendedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liftedAt" TIMESTAMP(3),

    CONSTRAINT "CompanySuspension_pkey" PRIMARY KEY ("sanctionId")
);

CREATE UNIQUE INDEX "CompanySuspension_verificationId_key" ON "CompanySuspension"("verificationId");
CREATE INDEX "CompanySuspension_companyId_liftedAt_idx" ON "CompanySuspension"("companyId", "liftedAt");
-- At most one active company suspension; the company row is also locked by the adapter.
CREATE UNIQUE INDEX "CompanySuspension_one_active_per_company" ON "CompanySuspension"("companyId") WHERE "liftedAt" IS NULL;

ALTER TABLE "CompanySuspension" ADD CONSTRAINT "CompanySuspension_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanySuspension" ADD CONSTRAINT "CompanySuspension_verificationId_fkey"
    FOREIGN KEY ("verificationId") REFERENCES "CompanyVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill pre-upgrade active COMPANY_SUSPENSION sanctions so lifting works without
-- COMPANY_SUSPENSION_STATE_NOT_FOUND and never promotes unverified companies to VERIFIED.
WITH active_legacy AS (
    SELECT DISTINCT ON (s."targetId")
        s."id" AS "sanctionId",
        s."targetId" AS "companyId",
        s."reason",
        s."startsAt",
        s."imposedBy",
        ('[COMPANY_SUSPENSION:' || s."id" || '] ' || s."reason") AS "reasonTag",
        c."verificationStatus" AS "currentStatus",
        COALESCE(
            (
                SELECT cv."status"
                FROM "CompanyVerification" cv
                WHERE cv."companyId" = c."id"
                  AND cv."submittedAt" < s."startsAt"
                  AND (cv."rejectionReason" IS NULL OR cv."rejectionReason" NOT LIKE '[COMPANY_SUSPENSION:%')
                ORDER BY cv."submittedAt" DESC, cv."id" DESC
                LIMIT 1
            ),
            CASE
                WHEN c."verificationStatus" = 'VERIFIED' THEN 'VERIFIED'::"CompanyVerificationStatus"
                ELSE 'PENDING_REVIEW'::"CompanyVerificationStatus"
            END
        ) AS "previousVerificationStatus",
        (
            SELECT cv."id"
            FROM "CompanyVerification" cv
            WHERE cv."companyId" = c."id"
              AND cv."status" = 'REJECTED'::"CompanyVerificationStatus"
              AND cv."reviewedAt" IS NOT NULL
              AND cv."rejectionReason" = ('[COMPANY_SUSPENSION:' || s."id" || '] ' || s."reason")
            ORDER BY cv."submittedAt" DESC, cv."id" DESC
            LIMIT 1
        ) AS "existingVerificationId",
        (
            SELECT cv."reviewedAt"
            FROM "CompanyVerification" cv
            WHERE cv."companyId" = c."id"
              AND cv."status" = 'REJECTED'::"CompanyVerificationStatus"
              AND cv."reviewedAt" IS NOT NULL
              AND cv."rejectionReason" = ('[COMPANY_SUSPENSION:' || s."id" || '] ' || s."reason")
            ORDER BY cv."submittedAt" DESC, cv."id" DESC
            LIMIT 1
        ) AS "existingVerificationReviewedAt",
        (
            substr(md5('company_suspension_backfill:' || s."id"), 1, 8) || '-' ||
            substr(md5('company_suspension_backfill:' || s."id"), 9, 4) || '-4' ||
            substr(md5('company_suspension_backfill:' || s."id"), 13, 3) || '-8' ||
            substr(md5('company_suspension_backfill:' || s."id"), 16, 3) || '-' ||
            substr(md5('company_suspension_backfill:' || s."id"), 19, 12)
        ) AS "generatedVerificationId"
    FROM "Sanction" s
    INNER JOIN "Company" c ON c."id" = s."targetId"
    WHERE s."type" = 'COMPANY_SUSPENSION'
      AND s."targetType" = 'COMPANY'
      AND s."status" = 'ACTIVE'
      AND s."liftedAt" IS NULL
      AND (s."endsAt" IS NULL OR s."endsAt" > CURRENT_TIMESTAMP)
    ORDER BY s."targetId", s."startsAt" DESC, s."createdAt" DESC
),
inserted_verifications AS (
    INSERT INTO "CompanyVerification" (
        "id",
        "companyId",
        "reviewerId",
        "status",
        "rejectionReason",
        "submittedAt",
        "reviewedAt",
        "createdAt",
        "updatedAt"
    )
    SELECT
        al."generatedVerificationId",
        al."companyId",
        (SELECT u."id" FROM "User" u WHERE u."id" = al."imposedBy"),
        'REJECTED'::"CompanyVerificationStatus",
        al."reasonTag",
        al."startsAt",
        al."startsAt",
        al."startsAt",
        al."startsAt"
    FROM active_legacy al
    WHERE al."existingVerificationId" IS NULL
    ON CONFLICT ("id") DO NOTHING
    RETURNING "id"
)
INSERT INTO "CompanySuspension" (
    "sanctionId",
    "companyId",
    "verificationId",
    "previousVerificationStatus",
    "reason",
    "suspendedAt",
    "liftedAt"
)
SELECT
    al."sanctionId",
    al."companyId",
    COALESCE(al."existingVerificationId", al."generatedVerificationId"),
    al."previousVerificationStatus",
    al."reasonTag",
    COALESCE(al."existingVerificationReviewedAt", al."startsAt"),
    NULL
FROM active_legacy al
ON CONFLICT DO NOTHING;

UPDATE "Company" c
SET "verificationStatus" = 'REJECTED'::"CompanyVerificationStatus",
    "updatedAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
    SELECT 1
    FROM "CompanySuspension" cs
    WHERE cs."companyId" = c."id"
      AND cs."liftedAt" IS NULL
)
  AND c."verificationStatus" <> 'REJECTED'::"CompanyVerificationStatus";

-- Reconcile jobs hidden by legacy COMPANY_SUSPENSION (where per-job updates occurred after
-- the company/verification write) so lifting restores them without unhiding jobs independently
-- hidden by moderation.
UPDATE "JobPosting" j
SET "updatedAt" = cs."suspendedAt"
FROM "CompanySuspension" cs
WHERE cs."liftedAt" IS NULL
  AND j."companyId" = cs."companyId"
  AND j."status" = 'PAUSED'::"JobStatus"
  AND j."hiddenByModeration" = true
  AND j."rejectionReason" = cs."reason"
  AND j."updatedAt" <> cs."suspendedAt"
  AND NOT EXISTS (
      SELECT 1
      FROM "ModerationItem" mi
      INNER JOIN "ModerationDecision" md ON md."itemId" = mi."id"
      WHERE mi."targetType" = 'JOB'::"ModerationTargetType"
        AND mi."targetId" = j."id"
        AND md."decision" = 'HIDE'::"ModerationDecisionType"
        AND NOT EXISTS (
            SELECT 1
            FROM "ModerationItem" mi2
            INNER JOIN "ModerationDecision" md2 ON md2."itemId" = mi2."id"
            WHERE mi2."targetType" = 'JOB'::"ModerationTargetType"
              AND mi2."targetId" = j."id"
              AND md2."decision" IN ('APPROVE'::"ModerationDecisionType", 'RESTORE'::"ModerationDecisionType")
              AND md2."createdAt" > md."createdAt"
        )
  );
