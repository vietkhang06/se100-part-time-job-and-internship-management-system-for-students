# Đồng nhất tên thuộc tính CampusJob theo ERD

Bản nguồn kiểm tra: commit nền `0c9c3c554787069ee5ff6127764f654627f3e1dc` của `main`; nhánh chứa thay đổi: `database`. Ngày kiểm tra: 02/12/2026.

Bản ERD dùng: [CampusJob_ERD_16ThucThe.dbml](CampusJob_ERD_16ThucThe.dbml), sao chép nguyên văn từ file người dùng cung cấp. Đếm trực tiếp: **16 bảng, 134 thuộc tính, 27 Ref**. SHA-256: `076eb218a5ab8d25a19a2d0fcde425310e29b81a256655329ada311fa33d67b8`.

## Phạm vi và trạng thái

Tên thuộc tính nghiệp vụ đang triển khai được đổi qua Prisma → repository/domain → DTO/API → contract dùng chung → frontend và fixture/test. Ví dụ: `fullName → hoTen`, `companySize → quyMoNhanSu`, `title → tenCV/tieuDe`, `salaryMin → luongToiThieu`, `rating → soSao`. Các trường ngoài ERD được đổi theo đúng ý nghĩa hiện có, không dùng tên ERD cho dữ liệu khác nghĩa. `namHoc` được bổ sung riêng; `graduationYear` đổi thành `namTotNghiep` và giữ nguyên dữ liệu.

Đây là thay đổi hợp đồng API và tên cột, **không phải kết luận schema đã khớp toàn bộ ERD**. Không đổi nhãn một ID tài khoản thành ID hồ sơ, hoặc một mã FileAsset thành khóa lưu trữ. Các khác biệt về cấu trúc, dữ liệu và nghiệp vụ được ghi rõ bên dưới.

Tên class/model kỹ thuật, đường dẫn endpoint và các khóa thuộc giao thức/thư viện (`body`, HTTP `status`, JWT `sub`, HTML `type`...) giữ theo giao thức tương ứng; chúng không phải thuộc tính thực thể ERD.

Tên bảng vật lý, tên constraint/index, giá trị enum, các khóa kỹ thuật của phân trang/xác thực và cấu trúc JSON tự do ngoài danh sách thuộc tính ERD không được coi là tên thuộc tính ERD. Lịch sử migration và script kiểm chứng migration cũ giữ tên cột tại thời điểm lịch sử tương ứng.

Migration mới: [20261201000000_align_erd_vietnamese_fields/migration.sql](../../apps/api/prisma/migrations/20261201000000_align_erd_vietnamese_fields/migration.sql). Chỉ thêm migration trong source, chưa áp dụng lên DB nào. Migration dùng RENAME COLUMN, giữ tên constraint/index cũ qua `map`, thêm `namHoc` nullable, chuyển khóa JSON cũ trong bản chụp CV/sự kiện/nhật ký. Không sửa lịch sử migration cũ, không seed/reset/xóa bảng.

**Chưa xác minh runtime** cho các cột sau đổi tên. Không dùng tình trạng migration/số lượng bản ghi trong báo cáo cũ để xác nhận DB hiện tại. Code mới phải đi cùng migration; chạy trên DB chưa đổi tên cột sẽ lỗi truy vấn.

## Đối chiếu đủ 134 thuộc tính

“Tên khớp” chỉ xác nhận tên trường hiện có trong Prisma. Cột ID hiện vẫn là TEXT với UUID dạng chuỗi; DateTime giữ kiểu thời gian cũ; enum và các ràng buộc đang có được giữ nguyên. Không suy ra UUID native/timestamptz/CHECK của ERD đã được áp đầy đủ.

### TàiKhoản (10 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maTaiKhoan` | [`User.maTaiKhoan`](../../apps/api/prisma/schema.prisma#L62) | Tên khớp; thực tế: `String     @id(map: "User_pkey") @default(uuid())`. |
| `email` | [`User.email`](../../apps/api/prisma/schema.prisma#L64) | Tên khớp; thực tế: `String     @unique(map: "User_email_key")`. |
| `matKhauBam` | [`User.matKhauBam`](../../apps/api/prisma/schema.prisma#L65) | Tên khớp; thực tế: `String`. |
| `hoTen` | [`User.hoTen`](../../apps/api/prisma/schema.prisma#L66) | Tên khớp; thực tế: `String`. |
| `soDienThoai` | [`User.soDienThoai`](../../apps/api/prisma/schema.prisma#L67) | Tên khớp; thực tế: `String?`. |
| `vaiTro` | [`User.vaiTro`](../../apps/api/prisma/schema.prisma#L68) | Tên khớp; thực tế: `UserRole`. |
| `trangThai` | [`User.trangThai`](../../apps/api/prisma/schema.prisma#L71) | Tên khớp; thực tế: `UserStatus @default(PENDING_VERIFICATION)`. |
| `thoiDiemXacMinhEmail` | [`User.thoiDiemXacMinhEmail`](../../apps/api/prisma/schema.prisma#L72) | Tên khớp; thực tế: `DateTime?`. |
| `maDoanhNghiep` | `CompanyMember.maDoanhNghiep → Company.maDoanhNghiep` | Lưu khác: thành viên doanh nghiệp qua bảng phụ, không có User.maDoanhNghiep. |
| `thoiDiemTao` | [`User.thoiDiemTao`](../../apps/api/prisma/schema.prisma#L73) | Tên khớp; thực tế: `DateTime   @default(now())`. |

### HồSơSinhViên (7 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maHoSo` | [`StudentProfile.maHoSo`](../../apps/api/prisma/schema.prisma#L91) | Tên khớp; thực tế: `String           @id(map: "StudentProfile_pkey") @default(uuid())`. |
| `maTaiKhoan` | [`StudentProfile.maTaiKhoan`](../../apps/api/prisma/schema.prisma#L93) | Tên khớp; thực tế: `String           @unique(map: "StudentProfile_userId_key")`. |
| `truong` | [`StudentProfile.truong`](../../apps/api/prisma/schema.prisma#L98) | Tên khớp; thực tế: `String?`. |
| `chuyenNganh` | [`StudentProfile.chuyenNganh`](../../apps/api/prisma/schema.prisma#L99) | Tên khớp; thực tế: `String?`. |
| `namHoc` | [`StudentProfile.namHoc`](../../apps/api/prisma/schema.prisma#L101) | Tên khớp; thực tế: `Int?             @db.SmallInt`. |
| `trangThaiTimViec` | [`StudentProfile.trangThaiTimViec`](../../apps/api/prisma/schema.prisma#L102) | Tên khớp; thực tế: `JobSeekingStatus @default(ACTIVELY_LOOKING)`. |
| `khoaAnhDaiDien` | `StudentProfile.maTepAnhDaiDien → FileAsset.maTep → FileAsset.khoaLuuTru` | Lưu khác: mã tệp và khóa lưu trữ khác nhau; API trả đường dẫn ảnh. |

### CV (7 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maCV` | [`Cv.maCV`](../../apps/api/prisma/schema.prisma#L330) | Tên khớp; thực tế: `String         @id(map: "Cv_pkey") @default(uuid())`. |
| `maHoSo` | [`Cv.maHoSo`](../../apps/api/prisma/schema.prisma#L332) | Tên khớp; thực tế: `String`. |
| `tenCV` | [`Cv.tenCV`](../../apps/api/prisma/schema.prisma#L334) | Tên khớp; thực tế: `String`. |
| `noiDung` | `Cv.tomTat / kyNang / hocVan / kinhNghiem / duAn / chungChi` | Lưu khác: nhiều cột và JSON thành phần; chưa gom thành một noiDung. |
| `khoaTepCV` | `Cv.maTep → FileAsset.maTep → FileAsset.khoaLuuTru` | Lưu khác: FK mã tệp, không đổi nhãn mã tệp thành khóa lưu trữ. |
| `macDinh` | [`Cv.macDinh`](../../apps/api/prisma/schema.prisma#L336) | Tên khớp; thực tế: `Boolean        @default(false)`. |
| `thoiDiemCapNhat` | [`Cv.thoiDiemCapNhat`](../../apps/api/prisma/schema.prisma#L346) | Tên khớp; thực tế: `DateTime       @updatedAt`. |

### BảnChụpCV (5 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maBanChup` | `Application.banChupCV.maBanChup` | Lưu khác: khóa trong JSON, chưa có bảng riêng/PK SQL. |
| `maCV` | `Application.banChupCV.maCV` | Lưu khác: khóa trong JSON, chưa có FK SQL. |
| `noiDungTaiThoiDiemNop` | `Application.banChupCV.{hoTen,email,soDienThoai,tenCV,tomTat,hocVan,kinhNghiem,kyNang,duAn,chungChi}` | Lưu khác: nội dung đóng băng trong JSON, chưa có khóa gom noiDungTaiThoiDiemNop. |
| `khoaTepTaiThoiDiemNop` | `Application.banChupCV.maTep → FileAsset.khoaLuuTru` | Lưu khác: giữ tham chiếu tệp; chưa có thuộc tính khóa lưu trữ trực tiếp. |
| `thoiDiemTao` | `Application.banChupCV.thoiDiemTao` | Lưu khác: chuỗi ISO trong JSON, không phải cột timestamptz. |

### DoanhNghiệp (13 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maDoanhNghiep` | [`Company.maDoanhNghiep`](../../apps/api/prisma/schema.prisma#L443) | Tên khớp; thực tế: `String                    @id(map: "Company_pkey") @default(uuid())`. |
| `tenDoanhNghiep` | [`Company.tenDoanhNghiep`](../../apps/api/prisma/schema.prisma#L445) | Tên khớp; thực tế: `String`. |
| `maSoThue` | [`Company.maSoThue`](../../apps/api/prisma/schema.prisma#L447) | Tên khớp; thực tế: `String                    @unique(map: "Company_taxId_key")`. |
| `diaChi` | [`Company.diaChi`](../../apps/api/prisma/schema.prisma#L455) | Tên khớp; thực tế: `String?`. |
| `emailLienHe` | [`Company.emailLienHe`](../../apps/api/prisma/schema.prisma#L453) | Tên khớp; thực tế: `String?`. |
| `dienThoaiLienHe` | [`Company.dienThoaiLienHe`](../../apps/api/prisma/schema.prisma#L454) | Tên khớp; thực tế: `String?`. |
| `trangWeb` | [`Company.trangWeb`](../../apps/api/prisma/schema.prisma#L448) | Tên khớp; thực tế: `String?`. |
| `linhVuc` | [`Company.linhVuc`](../../apps/api/prisma/schema.prisma#L449) | Tên khớp; thực tế: `String?`. |
| `quyMoNhanSu` | [`Company.quyMoNhanSu`](../../apps/api/prisma/schema.prisma#L450) | Tên khớp; thực tế: `String?`. |
| `tenNguoiDaiDien` | [`Company.tenNguoiDaiDien`](../../apps/api/prisma/schema.prisma#L464) | Tên khớp; thực tế: `String?`. |
| `khoaTepGiayPhep` | `Company.verifications → CompanyVerification.documents → CompanyVerificationDocument.maTep → FileAsset.khoaLuuTru` | Lưu khác: nhiều hồ sơ/tài liệu xác thực; không phải một cột duy nhất. |
| `trangThaiXacThuc` | [`Company.trangThaiXacThuc`](../../apps/api/prisma/schema.prisma#L456) | Tên khớp; thực tế: `CompanyVerificationStatus @default(UNVERIFIED)`. |
| `thoiDiemTao` | [`Company.thoiDiemTao`](../../apps/api/prisma/schema.prisma#L457) | Tên khớp; thực tế: `DateTime                  @default(now())`. |

### ChiNhánh (7 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maChiNhanh` | [`CompanyBranch.maChiNhanh`](../../apps/api/prisma/schema.prisma#L490) | Tên khớp; thực tế: `String   @id(map: "CompanyBranch_pkey") @default(uuid())`. |
| `maDoanhNghiep` | [`CompanyBranch.maDoanhNghiep`](../../apps/api/prisma/schema.prisma#L492) | Tên khớp; thực tế: `String`. |
| `tenChiNhanh` | [`CompanyBranch.tenChiNhanh`](../../apps/api/prisma/schema.prisma#L493) | Tên khớp; thực tế: `String`. |
| `diaChi` | [`CompanyBranch.diaChi`](../../apps/api/prisma/schema.prisma#L494) | Tên khớp; thực tế: `String`. |
| `thanhPho` | [`CompanyBranch.thanhPho`](../../apps/api/prisma/schema.prisma#L497) | Tên khớp; thực tế: `String`. |
| `viDo` | [`CompanyBranch.viDo`](../../apps/api/prisma/schema.prisma#L501) | Tên khớp; thực tế: `Float?`. |
| `kinhDo` | [`CompanyBranch.kinhDo`](../../apps/api/prisma/schema.prisma#L502) | Tên khớp; thực tế: `Float?`. |

### TinTuyểnDụng (19 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maTin` | [`JobPosting.maTin`](../../apps/api/prisma/schema.prisma#L796) | Tên khớp; thực tế: `String    @id(map: "JobPosting_pkey") @default(uuid())`. |
| `maDoanhNghiep` | [`JobPosting.maDoanhNghiep`](../../apps/api/prisma/schema.prisma#L798) | Tên khớp; thực tế: `String`. |
| `maChiNhanh` | [`JobPosting.maChiNhanh`](../../apps/api/prisma/schema.prisma#L799) | Tên khớp; thực tế: `String`. |
| `tieuDe` | [`JobPosting.tieuDe`](../../apps/api/prisma/schema.prisma#L800) | Tên khớp; thực tế: `String`. |
| `moTa` | [`JobPosting.moTa`](../../apps/api/prisma/schema.prisma#L801) | Tên khớp; thực tế: `String`. |
| `nganhNghe` | [`JobPosting.nganhNghe`](../../apps/api/prisma/schema.prisma#L802) | Tên khớp; thực tế: `String`. |
| `loaiCongViec` | [`JobPosting.loaiCongViec`](../../apps/api/prisma/schema.prisma#L803) | Tên khớp; thực tế: `JobType`. |
| `hinhThucLamViec` | — | Chưa có trường tương ứng. |
| `kyNangYeuCau` | [`JobPosting.kyNangYeuCau`](../../apps/api/prisma/schema.prisma#L804) | Tên khớp; thực tế: `String[]  @default([])`. |
| `lichLamViec` | [`JobPosting.lichLamViec`](../../apps/api/prisma/schema.prisma#L810) | Tên khớp; thực tế: `String?`. |
| `quyenLoi` | [`JobPosting.quyenLoi`](../../apps/api/prisma/schema.prisma#L811) | Tên khớp; thực tế: `String?`. |
| `luongToiThieu` | [`JobPosting.luongToiThieu`](../../apps/api/prisma/schema.prisma#L807) | Tên khớp; thực tế: `Decimal?  @db.Decimal(12, 2)`. |
| `luongToiDa` | [`JobPosting.luongToiDa`](../../apps/api/prisma/schema.prisma#L808) | Tên khớp; thực tế: `Decimal?  @db.Decimal(12, 2)`. |
| `soLuongTuyen` | [`JobPosting.soLuongTuyen`](../../apps/api/prisma/schema.prisma#L805) | Tên khớp; thực tế: `Int`. |
| `trangThai` | [`JobPosting.trangThai`](../../apps/api/prisma/schema.prisma#L813) | Tên khớp; thực tế: `JobStatus @default(PENDING_APPROVAL)`. |
| `thoiDiemTao` | [`JobPosting.thoiDiemTao`](../../apps/api/prisma/schema.prisma#L818) | Tên khớp; thực tế: `DateTime  @default(now())`. |
| `thoiDiemGuiDuyet` | — | Chưa có trường tương ứng. |
| `thoiDiemCongKhai` | — | Chưa có trường tương ứng. |
| `hanNop` | [`JobPosting.hanNop`](../../apps/api/prisma/schema.prisma#L812) | Tên khớp; thực tế: `DateTime`. |

### TinĐãLưu (3 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `chuSoHuu` | `SavedJob.maTaiKhoanSinhVien` | Khác đích ID: hiện là User.maTaiKhoan, không phải StudentProfile.maHoSo. |
| `maTin` | [`SavedJob.maTin`](../../apps/api/prisma/schema.prisma#L851) | Tên khớp; thực tế: `String`. |
| `thoiDiemLuu` | [`SavedJob.thoiDiemLuu`](../../apps/api/prisma/schema.prisma#L853) | Tên khớp; thực tế: `DateTime   @default(now())`. |

### PhiếuỨngTuyển (7 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maPhieu` | [`Application.maPhieu`](../../apps/api/prisma/schema.prisma#L244) | Tên khớp; thực tế: `String                     @id(map: "Application_pkey") @default(uuid())`. |
| `maHoSo` | `Application.maTaiKhoanSinhVien` | Khác đích ID: hiện là User.maTaiKhoan; chưa chuyển sang FK hồ sơ. |
| `maTin` | [`Application.maTin`](../../apps/api/prisma/schema.prisma#L247) | Tên khớp; thực tế: `String`. |
| `maBanChup` | `Application.banChupCV.maBanChup` | Lưu khác: JSON; chưa có maBanChup UNIQUE/FK ở SQL. |
| `ngayNop` | [`Application.ngayNop`](../../apps/api/prisma/schema.prisma#L253) | Tên khớp; thực tế: `DateTime                   @default(now())`. |
| `trangThai` | [`Application.trangThai`](../../apps/api/prisma/schema.prisma#L251) | Tên khớp; thực tế: `ApplicationStatus          @default(SUBMITTED)`. |
| `thuGioiThieu` | [`Application.thuGioiThieu`](../../apps/api/prisma/schema.prisma#L250) | Tên khớp; thực tế: `String?`. |

### PhỏngVấn (12 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maPhongVan` | [`Interview.maPhongVan`](../../apps/api/prisma/schema.prisma#L276) | Tên khớp; thực tế: `String                  @id(map: "Interview_pkey") @default(uuid())`. |
| `maPhieu` | [`Interview.maPhieu`](../../apps/api/prisma/schema.prisma#L278) | Tên khớp; thực tế: `String`. |
| `maNguoiMoi` | `ApplicationStatusHistory.maNguoiThucHien / M04EventOutbox.maNguoiThucHien` | Chưa có trường riêng trên Interview. |
| `thoiGian` | [`Interview.thoiGian`](../../apps/api/prisma/schema.prisma#L280) | Tên khớp; thực tế: `DateTime`. |
| `hinhThuc` | [`Interview.hinhThuc`](../../apps/api/prisma/schema.prisma#L281) | Tên khớp; thực tế: `InterviewMode`. |
| `diaDiem` | `Interview.diaDiemHoacLienKet, hinhThuc = ONSITE` | Lưu khác: chung cột với liên kết online. |
| `lienKetThamGia` | `Interview.diaDiemHoacLienKet, hinhThuc = ONLINE` | Lưu khác: chung cột với địa điểm. |
| `loiNhan` | [`Interview.loiNhan`](../../apps/api/prisma/schema.prisma#L283) | Tên khớp; thực tế: `String?`. |
| `trangThai` | `Interview.thoiDiemXacNhan / ketQua; Application.trangThai` | Chưa có trường trạng thái phỏng vấn riêng. |
| `phanHoi` | `Interview.thoiDiemXacNhan / InterviewChangeRequest` | Lưu khác: xác nhận/yêu cầu đổi lịch; ketQua là kết quả tuyển dụng, không phải phản hồi sinh viên. |
| `thoiDiemDeXuatDoiLich` | `InterviewChangeRequest.thoiDiemDeXuatDoiLich` | Lưu ở bảng yêu cầu đổi lịch; giá trị là lịch mới được đề xuất. |
| `thoiDiemXacNhan` | [`Interview.thoiDiemXacNhan`](../../apps/api/prisma/schema.prisma#L284) | Tên khớp; thực tế: `DateTime?`. |

### ĐánhGiáDoanhNghiệp (7 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maDanhGia` | [`Review.maDanhGia`](../../apps/api/prisma/schema.prisma#L753) | Tên khớp; thực tế: `String           @id(map: "Review_pkey") @default(uuid())`. |
| `maPhieu` | [`Review.maPhieu`](../../apps/api/prisma/schema.prisma#L755) | Tên khớp; thực tế: `String           @unique(map: "Review_applicationId_key")`. |
| `soSao` | [`Review.soSao`](../../apps/api/prisma/schema.prisma#L758) | Tên khớp; thực tế: `Int`. |
| `noiDung` | [`Review.noiDung`](../../apps/api/prisma/schema.prisma#L759) | Tên khớp; thực tế: `String?`. |
| `phanHoiDoanhNghiep` | `Review.phanHoiDoanhNghiep → ReviewReply.noiDung` | Lưu khác: phản hồi có tác giả và thời điểm ở bảng phụ. |
| `thoiDiemTao` | [`Review.thoiDiemTao`](../../apps/api/prisma/schema.prisma#L761) | Tên khớp; thực tế: `DateTime         @default(now())`. |
| `thoiDiemAn` | `Review.cheDoHienThi / ModerationDecision` | Chưa có cột thời điểm ẩn riêng. |

### BáoCáoViPhạm (11 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maBaoCao` | [`ViolationReport.maBaoCao`](../../apps/api/prisma/schema.prisma#L650) | Tên khớp; thực tế: `String                @id(map: "ViolationReport_pkey") @default(uuid())`. |
| `maNguoiBaoCao` | [`ViolationReport.maNguoiBaoCao`](../../apps/api/prisma/schema.prisma#L652) | Tên khớp; thực tế: `String`. |
| `maHoSoBiBaoCao` | `ViolationReport.maDoiTuong khi loaiDoiTuong = STUDENT` | Khác đích ID: User.maTaiKhoan; chưa là FK hồ sơ. |
| `maDoanhNghiepBiBaoCao` | `ViolationReport.maDoiTuong khi loaiDoiTuong = COMPANY` | Lưu khác: đối tượng đa hình; không có FK riêng. |
| `maTinBiBaoCao` | `ViolationReport.maDoiTuong khi loaiDoiTuong = JOB` | Lưu khác: đối tượng đa hình; không có FK riêng. |
| `maDanhGiaBiBaoCao` | `ViolationReport.maDoiTuong khi loaiDoiTuong = REVIEW` | Lưu khác: đối tượng đa hình; không có FK riêng. |
| `loaiViPham` | [`ViolationReport.loaiViPham`](../../apps/api/prisma/schema.prisma#L656) | Tên khớp; thực tế: `ViolationReason`. |
| `noiDung` | [`ViolationReport.noiDung`](../../apps/api/prisma/schema.prisma#L657) | Tên khớp; thực tế: `String`. |
| `trangThai` | [`ViolationReport.trangThai`](../../apps/api/prisma/schema.prisma#L658) | Tên khớp; thực tế: `ViolationReportStatus @default(SUBMITTED)`. |
| `ketQuaXuLy` | `ModerationDecision.lyDo / Sanction.lyDo` | Chưa có trường kết quả xử lý riêng trên báo cáo. |
| `thoiDiemGui` | [`ViolationReport.thoiDiemGui`](../../apps/api/prisma/schema.prisma#L662) | Tên khớp; thực tế: `DateTime              @default(now())`. |

### MinhChứng (5 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maMinhChung` | [`ViolationEvidence.maMinhChung`](../../apps/api/prisma/schema.prisma#L672) | Tên khớp; thực tế: `String                @id(map: "ViolationEvidence_pkey") @default(uuid())`. |
| `maBaoCao` | [`ViolationEvidence.maBaoCao`](../../apps/api/prisma/schema.prisma#L674) | Tên khớp; thực tế: `String`. |
| `duongDanThamChieu` | [`ViolationEvidence.duongDanThamChieu`](../../apps/api/prisma/schema.prisma#L677) | Tên khớp; thực tế: `String?`. |
| `loaiTep` | `ViolationEvidence.loaiMinhChung = URL hoặc FILE` | Khác ý nghĩa: phân loại minh chứng, không phải MIME/loại tệp. |
| `thoiDiemTao` | [`ViolationEvidence.thoiDiemTao`](../../apps/api/prisma/schema.prisma#L681) | Tên khớp; thực tế: `DateTime              @default(now())`. |

### ChếTài (9 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maCheTai` | [`Sanction.maCheTai`](../../apps/api/prisma/schema.prisma#L708) | Tên khớp; thực tế: `String             @id(map: "Sanction_pkey") @default(uuid())`. |
| `maNguoiQuyetDinh` | [`Sanction.maNguoiQuyetDinh`](../../apps/api/prisma/schema.prisma#L718) | Tên khớp; thực tế: `String`. |
| `maHoSoBiXuLy` | `Sanction.maDoiTuong khi loaiDoiTuong = STUDENT` | Khác đích ID: User.maTaiKhoan, không phải StudentProfile.maHoSo. |
| `maDoanhNghiepBiXuLy` | `Sanction.maDoiTuong khi loaiDoiTuong = COMPANY` | Lưu khác: đối tượng đa hình; không có FK riêng. |
| `loaiCheTai` | [`Sanction.loaiCheTai`](../../apps/api/prisma/schema.prisma#L713) | Tên khớp; thực tế: `SanctionType`. |
| `lyDo` | [`Sanction.lyDo`](../../apps/api/prisma/schema.prisma#L715) | Tên khớp; thực tế: `String`. |
| `thoiGianApDung` | [`Sanction.thoiGianApDung`](../../apps/api/prisma/schema.prisma#L716) | Tên khớp; thực tế: `DateTime           @default(now())`. |
| `thoiDiemHetHan` | [`Sanction.thoiDiemHetHan`](../../apps/api/prisma/schema.prisma#L717) | Tên khớp; thực tế: `DateTime?`. |
| `thoiDiemThuHoi` | [`Sanction.thoiDiemThuHoi`](../../apps/api/prisma/schema.prisma#L720) | Tên khớp; thực tế: `DateTime?`. |

### ThôngBáo (6 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maThongBao` | [`Notification.maThongBao`](../../apps/api/prisma/schema.prisma#L201) | Tên khớp; thực tế: `String                  @id(map: "Notification_pkey") @default(uuid())`. |
| `maNguoiNhan` | [`Notification.maNguoiNhan`](../../apps/api/prisma/schema.prisma#L203) | Tên khớp; thực tế: `String`. |
| `loaiSuKien` | [`Notification.loaiSuKien`](../../apps/api/prisma/schema.prisma#L204) | Tên khớp; thực tế: `String`. |
| `noiDung` | [`Notification.noiDung`](../../apps/api/prisma/schema.prisma#L206) | Tên khớp; thực tế: `String`. |
| `thoiDiemTao` | [`Notification.thoiDiemTao`](../../apps/api/prisma/schema.prisma#L215) | Tên khớp; thực tế: `DateTime                @default(now())`. |
| `daDoc` | `NotificationDto.daDoc ← Notification.thoiDiemDoc != null` | Lưu khác: Boolean trả về API được tính từ thời điểm đọc. |

### LịchSửKiểmDuyệt (6 thuộc tính)

| Thuộc tính ERD | Source sau đổi tên | Kiểu/cách lưu và đánh giá |
|---|---|---|
| `maLuotDuyet` | [`ModerationDecision.maLuotDuyet`](../../apps/api/prisma/schema.prisma#L601) | Tên khớp; thực tế: `String                 @id(map: "ModerationDecision_pkey") @default(uuid())`. |
| `maTin` | `ModerationDecision.maMucKiemDuyet → ModerationItem.maDoiTuong khi loaiDoiTuong = JOB` | Lưu khác: lịch sử dùng chung cho tin, báo cáo và đánh giá; không có FK tin riêng. |
| `maNguoiDuyet` | [`ModerationDecision.maNguoiDuyet`](../../apps/api/prisma/schema.prisma#L608) | Tên khớp; thực tế: `String`. |
| `ketQua` | [`ModerationDecision.ketQua`](../../apps/api/prisma/schema.prisma#L605) | Tên khớp; thực tế: `ModerationDecisionType`. |
| `lyDo` | [`ModerationDecision.lyDo`](../../apps/api/prisma/schema.prisma#L606) | Tên khớp; thực tế: `String?`. |
| `thoiDiem` | [`ModerationDecision.thoiDiem`](../../apps/api/prisma/schema.prisma#L611) | Tên khớp; thực tế: `DateTime               @default(now())`. |

## Các khác biệt cần nhóm xử lý tiếp

| Ưu tiên | Việc cần làm | Tiêu chí hoàn thành / kiểm tra |
|---|---|---|
| P0 | Kiểm chứng migration đổi tên và chuyển JSON trên bản sao DB local/test tách biệt | Áp đủ lịch sử migration trên DB trống và nâng cấp bản sao có dữ liệu; đối chiếu catalog, constraint, JSON trước/sau; số bản ghi và giá trị nghiệp vụ giữ nguyên. Chưa thực hiện trong lượt này. |
| P0 | Đồng bộ bên gọi API bên ngoài repo | Body/query/response dùng contract mới; tên tiếng Anh cũ bị validation từ chối; chạy test đăng ký, hồ sơ, CV, công ty, đăng tin, lưu tin, ứng tuyển, phỏng vấn, báo cáo, đánh giá, chế tài và thông báo. |
| P1 | Chốt mô hình ID hồ sơ cho ứng tuyển/lưu tin/báo cáo/chế tài | Quyết định giữ FK User hay chuyển Profile; nếu chuyển phải backfill qua StudentProfile.maTaiKhoan, thêm FK và kiểm tra quyền sở hữu. Không chỉ đổi tên ID. |
| P1 | Chốt BảnChụpCV, nội dung CV và khóa tệp | Chọn giữ JSON/bảng phụ và cập nhật ERD, hoặc triển khai bảng snapshot độc lập cùng FK UNIQUE. Nội dung và tệp đã nộp không đổi khi CV được sửa/xóa. |
| P1 | Bổ sung thuộc tính nghiệp vụ chưa có | Tin: hinhThucLamViec, thoiDiemGuiDuyet, thoiDiemCongKhai; phỏng vấn: người mời, trạng thái/phản hồi và cách tách địa điểm/link; đánh giá: thời điểm ẩn; báo cáo: kết quả xử lý. Mỗi trường có DTO, ghi/đọc repository và UI tương ứng. |
| P1 | Ràng buộc SQL theo ERD | Kiểm tra UUID/timestamptz, decimal lương/địa tọa độ, UNIQUE/PK, FK đa hình, CHECK sao 1–5 và đích xử lý. Kiểm tra cả ghi trực tiếp SQL, không chỉ DTO. |
| P1 | Quan hệ báo cáo–chế tài và minh chứng | ERD N–N nhưng source maBaoCao UNIQUE trên Sanction. Chốt nghiệp vụ trước khi đổi; minh chứng URL/FILE không đồng nghĩa với MIME loaiTep. Kiểm tra không gắn tệp/báo cáo chéo người dùng. |
| P2 | Cập nhật các tài liệu API cũ và sơ đồ báo cáo | Lấy packages/contracts/src/index.ts cùng Prisma schema làm source hiện tại; ví dụ request/response và ERD phản ánh quyết định cấu trúc đã chốt. |

## Kiểm chứng trong source

Các kiểm tra dùng mock hoặc kiểm tra source; không khởi động API có lịch cleanup, không chạy integration test ghi dữ liệu lên PostgreSQL.

| Kiểm tra | Kết quả | Phạm vi |
|---|---|---|
| `pnpm typecheck` | Đạt | Contracts, backend và frontend. |
| Unit backend, bỏ các file có `integration` trong đường dẫn | 95 bộ / 751 test đạt sau lần kiểm tra lại | Lượt tổng: 94 bộ đạt, một test repository hồ sơ còn chạy bản trước khi chốt sửa ID. Chạy lại bộ repository với code đã sửa: 6/6 test đạt. Kết quả tổng hợp không còn test lỗi; không xác nhận SQL trên DB thật. |
| Unit frontend | 7 bộ / 46 test đạt | Bao gồm body tiếng Việt gửi từ client M04. |
| Test contract HTTP M04 dùng fixture adapter | 1 bộ / 7 test đạt | Gọi controller qua HTTP và kiểm tra quyền, validation, tham số truyền vào workflow; không dùng DB. |
| `pnpm lint` | 0 lỗi / 109 cảnh báo | Backend 108, frontend 1; chủ yếu `any` và biến chưa dùng. |
| `pnpm build` | Đạt | Contracts, NestJS backend và Next.js frontend; sinh 37 trang. |
| Prisma validate | Đạt | Dùng URL local giả chỉ để kiểm tra cú pháp schema; không kết nối PostgreSQL. |
| So khớp tĩnh migration | Đạt | 340 lệnh đổi tên trên 36 bảng; mọi cột nguồn tồn tại trong schema nền, cột đích khớp Prisma, không trùng cột, không DROP TABLE/COLUMN. |
| TypeScript fixture E2E | Đạt | Kiểm tra source test bằng `noEmit`; không thực thi test. Loại script lịch sử `verify-w2-skills-migration.ts` vì script chỉ kiểm chứng schema tại migration cũ. |
| Rà soát đổi khóa chính | Đạt | Đối chiếu các tham chiếu `.id` và khóa `id` cũ với model Prisma hiện tại; bổ sung assertion cho truy vấn hồ sơ sau khi cập nhật kỹ năng. |

Các kiểm tra trên không chứng minh migration SQL chạy thành công. **Chưa xác minh runtime**: chưa kiểm catalog, dữ liệu thực tế, trạng thái migration hoặc chạy toàn bộ E2E có PostgreSQL. Không có số lượng bản ghi thực tế được xác nhận trong lượt này. Tên cột trong báo cáo là tên sau khi áp migration mới, không phải khẳng định DB đang chạy đã đổi tên.

Các điểm truy vết tiêu biểu để kiểm tra contract mới:

- Hồ sơ: [`UpdateStudentProfileDto.namHoc`](../../apps/api/src/modules/students/application/dto/update-student-profile.dto.ts#L106) → [`PrismaStudentProfileRepository`](../../apps/api/src/modules/students/infrastructure/persistence/prisma-student-profile.repository.ts#L147); tách biệt `namTotNghiep`.
- Ứng tuyển: [`M04Controller.submit`](../../apps/api/src/modules/applications/presentation/m04.controller.ts#L23) lấy `maTaiKhoan` từ người đăng nhập, nhận `maCV`, `thuGioiThieu`; không nhận ID sinh viên tùy ý từ body.
- Phỏng vấn: [`InviteInterviewDto`](../../apps/api/src/modules/applications/presentation/m04.dto.ts#L15) cùng [test request frontend](../../apps/web/src/lib/m04-api.spec.ts) và [test controller](../../apps/api/src/modules/applications/presentation/m04.controller.spec.ts).
- Schema chuẩn của API hiện tại: [`packages/contracts/src/index.ts`](../../packages/contracts/src/index.ts). Tài liệu API lịch sử chưa phải đặc tả cho contract mới.
