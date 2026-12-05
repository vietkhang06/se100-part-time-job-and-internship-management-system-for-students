-- The partial unique index from 20261016100000 already prevents two defaults.
-- Repair profiles with CVs but no default before deploying serialized CV writes.
BEGIN;
LOCK TABLE "Cv" IN SHARE ROW EXCLUSIVE MODE;

WITH ranked AS (
  SELECT "id", "studentProfileId",
         ROW_NUMBER() OVER (
           PARTITION BY "studentProfileId"
           ORDER BY "updatedAt" DESC, "id" ASC
         ) AS rn
  FROM "Cv"
  WHERE "studentProfileId" IN (
    SELECT "studentProfileId"
    FROM "Cv"
    GROUP BY "studentProfileId"
    HAVING COUNT(*) FILTER (WHERE "isDefault" = true) = 0
  )
)
UPDATE "Cv" SET "isDefault" = true
WHERE "id" IN (SELECT "id" FROM ranked WHERE rn = 1);

COMMIT;
