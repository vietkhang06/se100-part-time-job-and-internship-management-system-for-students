-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "avatarFileAssetId" TEXT,
ADD COLUMN     "studentCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_avatarFileAssetId_key" ON "StudentProfile"("avatarFileAssetId");

-- CreateIndex
CREATE INDEX "StudentProfile_studentCode_idx" ON "StudentProfile"("studentCode");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_avatarFileAssetId_fkey" FOREIGN KEY ("avatarFileAssetId") REFERENCES "FileAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
