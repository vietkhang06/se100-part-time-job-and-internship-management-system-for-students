import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModerationStatus, Prisma, UserRole, UserStatus } from '@prisma/client';
import { lockUserRow } from '../../../../shared/database/lock-user-row';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { ListAdminUsersQueryDto } from '../dto/admin-users.dto';

const accountSelect = {
  maTaiKhoan: true,
  email: true,
  hoTen: true,
  vaiTro: true,
  trangThai: true,
  thoiDiemXacMinhEmail: true,
  thoiDiemTao: true,
  thoiDiemCapNhat: true,
} satisfies Prisma.UserSelect;

const statusTransitions: Record<UserStatus, readonly UserStatus[]> = {
  [UserStatus.PENDING_VERIFICATION]: [],
  [UserStatus.ACTIVE]: [UserStatus.SUSPENDED, UserStatus.LOCKED],
  [UserStatus.SUSPENDED]: [UserStatus.ACTIVE, UserStatus.LOCKED],
  [UserStatus.LOCKED]: [],
};

@Injectable()
export class AdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListAdminUsersQueryDto) {
    const { vaiTro, trangThai: status, page, pageSize } = query;
    const search = query.search?.trim().replace(/[\\%_]/g, '\\$&');
    const where: Prisma.UserWhereInput = {
      vaiTro,
      trangThai: status,
      ...(search ? {
        OR: [
          { hoTen: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: accountSelect,
        orderBy: [{ thoiDiemTao: 'desc' }, { maTaiKhoan: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

    return { items, total, page, pageSize };
  }

  async detail(id: string) {
    const account = await this.prisma.user.findUnique({ where: { maTaiKhoan: id }, select: accountSelect });
    if (!account) throw new NotFoundException('User not found.');
    return account;
  }

  changeStatus(maNguoiThucHien: string, id: string, status: UserStatus) {
    return this.changeAccount(maNguoiThucHien, id, async (tx, account) => {
      if (account.trangThai === status) return account;
      if (!statusTransitions[account.trangThai].includes(status)) {
        throw new ConflictException('Invalid account status transition.');
      }

      const updated = await tx.user.update({
        where: { maTaiKhoan: id },
        data: {
          trangThai: status,
          ...(status !== UserStatus.ACTIVE ? { phienBanToken: { increment: 1 } } : {}),
        },
        select: accountSelect,
      });
      if (status !== UserStatus.ACTIVE) {
        await tx.authSession.updateMany({
          where: { maTaiKhoan: id, thoiDiemThuHoi: null },
          data: { thoiDiemThuHoi: new Date() },
        });
      }
      await tx.auditLog.create({
        data: {
          maNguoiThucHien,
          hanhDong: 'USER_STATUS_CHANGED',
          loaiThucThe: 'USER',
          maThucThe: id,
          duLieuBoSung: { trangThaiTruoc: account.trangThai, trangThaiSau: status },
        },
      });
      return updated;
    });
  }

  changeModeratorRole(maNguoiThucHien: string, id: string, enabled: boolean) {
    return this.changeAccount(maNguoiThucHien, id, async (tx, account) => {
      if (!enabled && account.vaiTro !== UserRole.MODERATOR) return account;
      if (enabled && account.vaiTro === UserRole.MODERATOR) return account;

      let vaiTro: UserRole;
      if (enabled) {
        if (account.trangThai !== UserStatus.ACTIVE) {
          throw new ConflictException('Only active accounts can become moderators.');
        }
        vaiTro = UserRole.MODERATOR;
      } else {
        const previous = await tx.user.findUniqueOrThrow({
          where: { maTaiKhoan: id },
          select: { vaiTroTruocKiemDuyet: true },
        });
        if (previous.vaiTroTruocKiemDuyet !== UserRole.STUDENT &&
            previous.vaiTroTruocKiemDuyet !== UserRole.EMPLOYER) {
          throw new ConflictException('Previous role must be verified before revocation.');
        }
        const assignment = await tx.moderationItem.findFirst({
          where: { maNguoiPhuTrach: id, trangThai: ModerationStatus.PENDING },
          select: { maMucKiemDuyet: true },
        });
        if (assignment) {
          throw new ConflictException('Reassign pending moderation items before revocation.');
        }
        vaiTro = previous.vaiTroTruocKiemDuyet;
      }

      const updated = await tx.user.update({
        where: { maTaiKhoan: id },
        data: { vaiTro, vaiTroTruocKiemDuyet: enabled ? account.vaiTro : null },
        select: accountSelect,
      });
      await tx.auditLog.create({
        data: {
          maNguoiThucHien,
          hanhDong: enabled ? 'MODERATOR_ROLE_GRANTED' : 'MODERATOR_ROLE_REVOKED',
          loaiThucThe: 'USER',
          maThucThe: id,
          duLieuBoSung: { vaiTroTruoc: account.vaiTro, vaiTroSau: vaiTro },
        },
      });
      return updated;
    });
  }

  private async changeAccount(
    maNguoiThucHien: string,
    id: string,
    change: (
      tx: Prisma.TransactionClient,
      account: Prisma.UserGetPayload<{ select: typeof accountSelect }>,
    ) => Promise<Prisma.UserGetPayload<{ select: typeof accountSelect }>>,
  ) {
    if (maNguoiThucHien === id) throw new ForbiddenException('You cannot manage your own account.');
    return this.prisma.$transaction(async (tx) => {
      // Serialize concurrent administrative changes to this account.
      await lockUserRow(tx, id);
      const account = await tx.user.findUnique({ where: { maTaiKhoan: id }, select: accountSelect });
      if (!account) throw new NotFoundException('User not found.');
      if (account.vaiTro === UserRole.ADMIN) {
        throw new ForbiddenException('Administrator accounts cannot be modified here.');
      }
      return change(tx, account);
    });
  }
}
