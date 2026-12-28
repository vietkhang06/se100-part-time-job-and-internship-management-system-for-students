CREATE TYPE "BranchStatus" AS ENUM ('ACTIVE', 'PAUSED');

ALTER TABLE "CompanyBranch"
ADD COLUMN "status" "BranchStatus" NOT NULL DEFAULT 'ACTIVE';
