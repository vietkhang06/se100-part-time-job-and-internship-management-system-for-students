import { CompanyVerificationStatus, EmployerType, JobStatus } from '@campusjob/contracts';
import { Prisma } from '@prisma/client';

/**
 * Serialize a public read/write with job transitions and company verification.
 * Lock the company first (shared readers), then the job; PostgreSQL UPDATEs of
 * either row wait until the public operation commits. Evaluate time after locks.
 */
export async function findLockedPublicJob(tx: Prisma.TransactionClient, jobId: string) {
  await tx.$queryRaw`
    SELECT c.id FROM "Company" c
    INNER JOIN "JobPosting" j ON j."companyId" = c.id
    WHERE j.id = ${jobId}
    FOR SHARE OF c
  `;
  await tx.$queryRaw`SELECT id FROM "JobPosting" WHERE id = ${jobId} FOR UPDATE`;

  const row = await tx.jobPosting.findUnique({
    where: { id: jobId },
    include: { company: true, branch: true },
  });
  if (!row) return null;

  const now = new Date();
  if (row.deadline.getTime() <= now.getTime()) {
    // Preserve the existing lazy expiry behavior, now protected against edits.
    if (row.status !== JobStatus.CLOSED) {
      await tx.jobPosting.update({
        where: { id: jobId },
        data: { status: JobStatus.CLOSED },
      });
    }
    return null;
  }
  if (
    row.status !== JobStatus.OPEN ||
    row.hiddenByModeration ||
    (row.company.verificationStatus !== CompanyVerificationStatus.VERIFIED &&
      ![EmployerType.INDIVIDUAL, EmployerType.HOUSEHOLD_BUSINESS, EmployerType.SMALL_BUSINESS].includes(row.company.employerType as EmployerType))
  ) {
    return null;
  }
  if (tx.companySuspension) {
    const activeSuspension = await tx.companySuspension.findFirst({
      where: { companyId: row.companyId, liftedAt: null },
      select: { sanctionId: true },
    });
    if (activeSuspension) {
      return null;
    }
  }
  return row;
}
