import { CompanyVerificationStatus, UserRole } from '@campusjob/contracts';
import { AdminCompanyQueryDto } from '../../application/dto/admin-company-query.dto';
import { AdminCompaniesController } from './admin-companies.controller';

const makeController = () => {
  const db = { company: { findMany: jest.fn(), count: jest.fn(), findUnique: jest.fn() } } as any;
  return { controller: new AdminCompaniesController(db), db };
};

describe('AdminCompaniesController', () => {
  it('restricts the controller to Admin and exposes deterministic paginated filtering', async () => {
    expect(Reflect.getMetadata('roles', AdminCompaniesController)).toEqual([UserRole.ADMIN]);
    const { controller, db } = makeController();
    const rows = [{ id: 'company-b' }];
    db.company.findMany.mockResolvedValue(rows);
    db.company.count.mockResolvedValue(41);

    const query = Object.assign(new AdminCompanyQueryDto(), {
      status: CompanyVerificationStatus.PENDING_REVIEW,
      keyword: '  Northwind  ',
      page: 3,
      limit: 10,
    });
    const result = await controller.list(query);

    expect(db.company.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        verificationStatus: CompanyVerificationStatus.PENDING_REVIEW,
        OR: [
          { name: { contains: 'Northwind', mode: 'insensitive' } },
          { taxId: { contains: 'Northwind', mode: 'insensitive' } },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: 20,
      take: 10,
    }));
    expect(result).toEqual({ items: rows, total: 41, page: 3, limit: 10, totalPages: 5 });
  });

  it('returns detail metadata and 404 for missing company', async () => {
    const { controller, db } = makeController();
    const company = { id: 'company-a', verifications: [], branches: [] };
    db.company.findUnique.mockResolvedValueOnce(company).mockResolvedValueOnce(null);

    await expect(controller.detail('company-a')).resolves.toEqual({ company });
    expect(db.company.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'company-a' },
      select: expect.objectContaining({ verifications: expect.any(Object), branches: expect.any(Object) }),
    }));
    await expect(controller.detail('missing')).rejects.toMatchObject({ status: 404 });
  });
});
