import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  DocumentType,
  CompanyMemberDto,
  CompanyBranchDto,
  CompanyVerificationDto,
  CompanyVerificationDocumentDto,
  FileAssetStatus,
} from '@campusjob/contracts';

describe('Company Domain & Verification Contracts (W2-DB-03 Schema Integrity)', () => {
  describe('Company Domain Enums', () => {
    it('should define all expected CompanyMemberRole values', () => {
      expect(CompanyMemberRole.OWNER).toBe('OWNER');
      expect(CompanyMemberRole.ADMIN).toBe('ADMIN');
      expect(CompanyMemberRole.HR_MANAGER).toBe('HR_MANAGER');
      expect(CompanyMemberRole.RECRUITER).toBe('RECRUITER');
      expect(CompanyMemberRole.MEMBER).toBe('MEMBER');
    });

    it('should define all expected CompanyMemberStatus values', () => {
      expect(CompanyMemberStatus.ACTIVE).toBe('ACTIVE');
      expect(CompanyMemberStatus.INVITED).toBe('INVITED');
      expect(CompanyMemberStatus.SUSPENDED).toBe('SUSPENDED');
    });

    it('should define all expected CompanyVerificationStatus values', () => {
      expect(CompanyVerificationStatus.UNVERIFIED).toBe('UNVERIFIED');
      expect(CompanyVerificationStatus.PENDING_REVIEW).toBe('PENDING_REVIEW');
      expect(CompanyVerificationStatus.VERIFIED).toBe('VERIFIED');
      expect(CompanyVerificationStatus.REJECTED).toBe('REJECTED');
    });

    it('should define all expected DocumentType values', () => {
      expect(DocumentType.BUSINESS_LICENSE).toBe('BUSINESS_LICENSE');
      expect(DocumentType.TAX_REGISTRATION).toBe('TAX_REGISTRATION');
      expect(DocumentType.OPERATION_PERMIT).toBe('OPERATION_PERMIT');
      expect(DocumentType.OTHER).toBe('OTHER');
    });
  });

  describe('Company Model & Membership Independence (Many-to-Many)', () => {
    it('should support multiple memberships for a single user without restricting them to 1:1 ownership', () => {
      const maTaiKhoan = 'user-employer-1';

      const membershipCompanyA: CompanyMemberDto = {
        maThanhVien: 'mem-1',
        maDoanhNghiep: 'company-a',
        maTaiKhoan,
        vaiTro: CompanyMemberRole.OWNER,
        trangThai: CompanyMemberStatus.ACTIVE,
        thoiDiemThamGia: new Date().toISOString(),
        thoiDiemTao: new Date().toISOString(),
        thoiDiemCapNhat: new Date().toISOString(),
      };

      const membershipCompanyB: CompanyMemberDto = {
        maThanhVien: 'mem-2',
        maDoanhNghiep: 'company-b',
        maTaiKhoan,
        vaiTro: CompanyMemberRole.HR_MANAGER,
        trangThai: CompanyMemberStatus.ACTIVE,
        thoiDiemThamGia: new Date().toISOString(),
        thoiDiemTao: new Date().toISOString(),
        thoiDiemCapNhat: new Date().toISOString(),
      };

      expect(membershipCompanyA.maTaiKhoan).toBe(maTaiKhoan);
      expect(membershipCompanyB.maTaiKhoan).toBe(maTaiKhoan);
      expect(membershipCompanyA.maDoanhNghiep).not.toBe(membershipCompanyB.maDoanhNghiep);
    });

    it('should represent branches associated with parent company', () => {
      const branch: CompanyBranchDto = {
        maChiNhanh: 'branch-1',
        maDoanhNghiep: 'company-a',
        tenChiNhanh: 'Chi nhánh Quận 1',
        diaChi: '123 Nguyễn Huệ',
        phuongXa: 'Bến Nghé',
        quanHuyen: 'Quận 1',
        thanhPho: 'Hồ Chí Minh',
        quocGia: 'Vietnam',
        soDienThoai: '0281234567',
        email: 'hcm-branch@company.com',
        laTruSoChinh: true,
        thoiDiemTao: new Date().toISOString(),
        thoiDiemCapNhat: new Date().toISOString(),
      };

      expect(branch.maDoanhNghiep).toBe('company-a');
      expect(branch.thanhPho).toBe('Hồ Chí Minh');
      expect(branch.laTruSoChinh).toBe(true);
    });

    it('should represent company verification with document attachments linked to FileAsset', () => {
      const verificationDoc: CompanyVerificationDocumentDto = {
        maTaiLieu: 'doc-1',
        maHoSoXacThuc: 'verif-1',
        maTep: 'file-asset-uuid-1',
        loaiTaiLieu: DocumentType.BUSINESS_LICENSE,
        thoiDiemTao: new Date().toISOString(),
        fileAsset: {
          maTep: 'file-asset-uuid-1',
          maChuSoHuu: 'user-employer-1',
          tenGoc: 'giay_phep_kinh_doanh.pdf',
          loaiMime: 'application/pdf',
          kichThuocByte: 2048576,
          maBamSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          khoaLuuTru: '550e8400-e29b-41d4-a716-446655440000.pdf',
          trangThai: FileAssetStatus.PERMANENT,
          thoiDiemTaiLen: new Date().toISOString(),
          thoiDiemCapNhat: new Date().toISOString(),
        },
      };

      const verification: CompanyVerificationDto = {
        maHoSoXacThuc: 'verif-1',
        maDoanhNghiep: 'company-a',
        maNguoiDuyet: 'moderator-uuid',
        trangThai: CompanyVerificationStatus.VERIFIED,
        lyDoTuChoi: null,
        thoiDiemGuiDuyet: new Date().toISOString(),
        thoiDiemDuyet: new Date().toISOString(),
        thoiDiemTao: new Date().toISOString(),
        thoiDiemCapNhat: new Date().toISOString(),
      };

      expect(verification.maDoanhNghiep).toBe('company-a');
      expect(verification.trangThai).toBe(CompanyVerificationStatus.VERIFIED);
      expect(verificationDoc.maTep).toBe('file-asset-uuid-1');
      expect(verificationDoc.fileAsset?.khoaLuuTru).toBe('550e8400-e29b-41d4-a716-446655440000.pdf');
    });
  });
});
