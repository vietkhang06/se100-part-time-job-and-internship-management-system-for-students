CREATE TABLE "ApplicationCvRevision" (
  "applicationId" TEXT PRIMARY KEY REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "previousCvId" TEXT NOT NULL,
  "previousSnapshot" JSONB NOT NULL,
  "replacedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
