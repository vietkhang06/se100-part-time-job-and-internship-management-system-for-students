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
