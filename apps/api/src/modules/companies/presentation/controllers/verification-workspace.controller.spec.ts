import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ForbiddenException } from '@nestjs/common';
import { CompanyErrorCode, UserRole } from '@campusjob/contracts';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { VerificationWorkspaceController } from './verification-workspace.controller';

const makeController = () => {
  const db = {
    companyVerificationDocument: { findUnique: jest.fn() },
    companyMember: { findFirst: jest.fn() },
  } as any;
  const storage = { read: jest.fn().mockResolvedValue(Buffer.from('pdf')) } as any;
  const controller = new VerificationWorkspaceController(
    db,
    {} as any,
    {} as any,
    storage,
  );
  return { controller, db, storage };
};

describe('VerificationWorkspaceController', () => {
  it('declares document downloads for Admin and Employer only', () => {
    const roles = Reflect.getMetadata(
      'roles',
      VerificationWorkspaceController.prototype.download,
    );
    expect(roles).toEqual([UserRole.EMPLOYER, UserRole.ADMIN]);
    expect(Reflect.getMetadata(GUARDS_METADATA, VerificationWorkspaceController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
  });

  it('allows an Admin to download without a company membership lookup', async () => {
    const { controller, db, storage } = makeController();
    db.companyVerificationDocument.findUnique.mockResolvedValue({
      fileAsset: { storageKey: 'private/license.pdf' },
      verification: { companyId: 'company-a' },
    });

    await controller.download('doc-a', 'admin-a', UserRole.ADMIN);

    expect(db.companyMember.findFirst).not.toHaveBeenCalled();
    expect(storage.read).toHaveBeenCalledWith('private/license.pdf');
  });

  it('allows an Employer with an active membership in the document company', async () => {
    const { controller, db } = makeController();
    db.companyVerificationDocument.findUnique.mockResolvedValue({
      fileAsset: { storageKey: 'private/license.pdf' },
      verification: { companyId: 'company-a' },
    });
    db.companyMember.findFirst.mockResolvedValue({ id: 'member-a' });

    await controller.download('doc-a', 'employer-a', UserRole.EMPLOYER);

    expect(db.companyMember.findFirst).toHaveBeenCalledWith({
      where: { companyId: 'company-a', userId: 'employer-a', status: 'ACTIVE' },
      select: { id: true },
    });
  });

  it('rejects roles outside Employer/Admin before looking up a document', async () => {
    const { controller, db } = makeController();
    await expect(
      controller.download('doc-a', 'student-a', UserRole.STUDENT),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.companyVerificationDocument.findUnique).not.toHaveBeenCalled();
  });

  it('rejects an Employer from another company with FORBIDDEN', async () => {
    const { controller, db } = makeController();
    db.companyVerificationDocument.findUnique.mockResolvedValue({
      fileAsset: { storageKey: 'private/license.pdf' },
      verification: { companyId: 'company-a' },
    });
    db.companyMember.findFirst.mockResolvedValue(null);

    try {
      await controller.download('doc-a', 'employer-b', UserRole.EMPLOYER);
      fail('Expected cross-company document access to be rejected');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getStatus()).toBe(403);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: CompanyErrorCode.FORBIDDEN,
      });
    }
  });
});
