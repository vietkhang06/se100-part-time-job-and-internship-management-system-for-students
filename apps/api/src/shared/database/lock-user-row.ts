import { Prisma } from '@prisma/client';

export async function lockUserRow(tx: Prisma.TransactionClient, maTaiKhoan: string): Promise<void> {
  await tx.$queryRaw`SELECT "maTaiKhoan" FROM "User" WHERE "maTaiKhoan" = ${maTaiKhoan} FOR UPDATE`;
}
