# CampusJob — Đặc tả chuẩn Matching Score 1.0

Ngày chốt: 03/12/2026. Nguồn tham chiếu MidCV `e29244246ac272919e62cf93de2cef2736825e91`. Người dùng yêu cầu bổ sung và dùng tài liệu này làm chuẩn triển khai. Văn bản này thay trạng thái PENDING của đề xuất M04 cũ trong phạm vi dưới đây.

## 1. Phạm vi và các quyết định bổ sung

- Đánh giá mức phù hợp CV–JD, không phải xác suất được tuyển. HR quyết định cuối; không tự đổi trạng thái hồ sơ hoặc gửi từ chối dựa trên điểm.
- Core gồm đủ R/P/E/D/J/S theo tài liệu nguồn. Không sao chép gói trả phí, upload/LLM/extraction hay tài khoản của MidCV sang CampusJob.
- CampusJob dùng CV người dùng nhập/chỉnh sửa. Khi nộp, hành động chọn CV và nộp xác nhận bản chụp đó cho lần đánh giá; không tự gán trạng thái CONFIRMED cho file hoặc tạo quy trình DRAFT giả. Preview không xác nhận/nộp đơn và không ghi DB.
- GitHub chỉ được tính khi có nguồn xác minh OAuth/ownership và snapshot thật. CampusJob hiện chưa có nguồn đó: `githubScore=null`, `githubWeight=0`, `coreWeight=1`, lý do `NO_VERIFIED_GITHUB_SOURCE`. URL dự án không chứng minh ownership. Không dùng điểm 0 thay null.
- Hai thiếu sót nguồn được mô tả đúng: D là heuristic từ khóa, chưa đối chiếu cấp bằng/chuyên ngành; J tìm keyword trên toàn nội dung chuyên môn, chưa đánh giá riêng chất lượng dự án. Không quảng bá thành kiểm chứng năng lực.
- Không sửa thuật toán MidCV trong khi giữ cùng định danh. Phiên bản CampusJob riêng: `campusjob-midcv-1.0.0`; alias catalog được neo `campusjob-aliases-1`. Mọi thay đổi công thức/heuristic sau này cần tăng phiên bản.

## 2. Hợp đồng đầu vào và ánh xạ

| Trường | Kiểu / nguồn / quy tắc |
|---|---|
| `applicationId` | UUID của hồ sơ; preview chưa có ID |
| `snapshotId`, `originalCvId`, `studentId` | ID truy vết; studentId là User.id; không đưa vào scoring text |
| `cvVersion`, `jdVersion` | SHA-256 của nội dung chuyên môn chuẩn hóa thực sự dùng để chấm điểm, không dùng updatedAt hoặc ID nguồn thay phiên bản |
| CV `summary` | string/null; nội dung chuyên môn, không dùng tên/email/điện thoại |
| CV `skills` | string[]; chuẩn hóa tên/alias rõ ràng, bỏ trùng; không suy luận Java từ JavaScript |
| CV `experiences` | company, position, startDate/endDate/isCurrent, description; ngày YYYY-MM được giữ làm chứng cứ, v1 không tự cộng ngày thành số tháng |
| CV `educations` | school, major, degree tùy chọn, thời gian, description; GPA không cộng điểm trực tiếp |
| CV `projects` | name, role, description, thời gian; URL không tham gia scoring text |
| CV `certifications` | name, issuer, issueDate; chưa có xác minh thì không gán verified |
| CV `languages` | language/proficiency; thêm vào ngữ cảnh chuyên môn, không có trọng số ngoại ngữ thứ bảy |
| JD `title`, `description`, `industry` | string; description không rỗng để đánh giá; không đưa lương, địa chỉ, company ID vào điểm |
| JD `requiredSkills`, `preferredSkills` | string[]; `skills` hiện có là required; preferred là trường riêng; bỏ alias trùng, preferred trùng required chỉ tính ở required |
| `policy` | snapshot bất biến: version, algorithm, alias version, sáu trọng số và quy tắc GitHub; không đọc policy/JD mới khi xem hồ sơ cũ |

Nội dung được lấy theo allowlist các trường chuyên môn; bỏ ID, URL, file, metadata và thông tin liên hệ. Loại email, URL, số điện thoại và các dòng khai báo nhân khẩu học khỏi text. Không phân tích hộp thư, tuổi, giới tính, ảnh, địa chỉ để suy năng lực. Văn bản tự do không phải bằng cấp đã xác minh.

CV nguồn thiếu nhóm dữ liệu giữ []/null. CV không có nội dung chuyên môn hoặc JD rỗng: INSUFFICIENT_DATA, score null. Không biến thiếu minh chứng cho yêu cầu đã có thành NOT_APPLICABLE.

## 3. Sáu tiêu chí và công thức

Trọng số nguyên theo đơn vị 1/10000: R=3200, P=800, E=2500, D=1000, J=1000, S=1500. Tổng 10000. Score [0,100].

- R/P: 100 × số yêu cầu canonical khớp / số yêu cầu canonical duy nhất. Match có ranh giới từ, dùng alias rõ ràng; Java/JavaScript, C/C++, React/React Native riêng biệt. Không có yêu cầu của nhóm → NOT_APPLICABLE; có yêu cầu nhưng không khớp → 0/MISSING_EVIDENCE, giữ trọng số.
- E: nhận diện thời lượng nêu rõ trong mệnh đề có experience/kinh nghiệm và ngữ cảnh JD. Bỏ mệnh đề ưu tiên/nice-to-have/không yêu cầu. Dùng thời lượng đơn lớn nhất; không cộng khoảng ngày hoặc vai trò chồng lấn. `min(observedMonths,requiredMonths)/requiredMonths*100`. Không có requiredMonths hợp lệ → NOT_APPLICABLE; có required nhưng không có observed → 0/MISSING_EVIDENCE.
- D: giữ heuristic nguồn. JD có từ khóa degree/bachelor/master/university/đại học/thạc sĩ/kỹ sư: CV có bất kỳ nhóm từ khóa bằng →100; college/cao đẳng/certificate/chứng chỉ →50; thiếu →0. JD không yêu cầu: lần lượt 100/90/80 với text chuyên môn không rỗng. **Master JD + Bachelor CV vẫn có thể 100 trong v1; không phải bằng chứng đáp ứng cấp bằng.**
- J: tập keyword JD duy nhất, lowercase, tách whitespace và `,;.:()[]/-`, dài ≥3, bỏ stopword theo nguồn. Tỷ lệ keyword xuất hiện dạng substring trong toàn scoring text CV. Không có keyword →0; không tự đánh giá độ phức tạp code/đóng góp cá nhân.
- S: `clamp(cosine(CV_embedding,JD_embedding)*100,0,100)`. Final chỉ khi native PostgreSQL pgvector tính thành công trên hai vector hữu hạn, cùng model/digest, đúng dimension=1024 và đúng hash nội dung. Model mặc định bge-m3:latest; digest thực tế phải được lưu, không xem tag latest là revision bất biến.

Phân bổ lại: chỉ bỏ NOT_APPLICABLE. W là tổng trọng số các tiêu chí áp dụng; effectiveWeight=w/W, HALF_UP 4 số; S cân bằng phần dư để tổng đúng 1.0000. W=0 hoặc phần dư âm → UNAVAILABLE/INVALID_POLICY, không chia 0 hoặc trả điểm 0 giả. Điểm thành phần và contribution HALF_UP 2 số; Core là tổng contribution đã làm tròn, clamp [0,100]. Trọng số lưu đủ 4 số thập phân (JSON theo đơn vị nguyên hoặc giá trị chính xác), không lặp lỗi cột 2 số của MidCV.

Không có GitHub xác minh: Overall=Core, GitHub=null. Việc bổ sung nguồn GitHub cần chốt công thức, xác minh ownership và bằng chứng đầu vào trong một thay đổi riêng.

## 4. Trạng thái, null và dữ liệu lưu

| calculationStatus | state | Điểm và cách hiển thị |
|---|---|---|
| PGVECTOR_READY | AVAILABLE | Core/Overall/value có số; classification từ điểm cuối |
| PENDING_VECTOR | PROVISIONAL | Điểm tạm bằng text cosine nếu có; value=null, classification CHUA_KHA_DUNG; không gắn nhãn embedding hoàn tất |
| FALLBACK_USED | PROVISIONAL | Có vector thật nhưng SQL native không hoàn tất; điểm text tạm; lưu mã lỗi an toàn |
| INSUFFICIENT_DATA / INVALID_POLICY | UNAVAILABLE | Mọi điểm tổng null; lý do rõ, không diễn giải như 0 năng lực |
| INPUT_NOT_CAPTURED | UNAVAILABLE | Hồ sơ cũ không có JD/policy snapshot; không tự đọc JD hiện tại để chấm lại lịch sử |

Factor status: AVAILABLE / MISSING_EVIDENCE / NOT_APPLICABLE. Factor gồm name, score, configuredWeight, effectiveWeight, weightedContribution, status, calculationMethod, evidence lấy từ nguồn thật. Điểm 0 là kết quả hợp lệ chỉ khi đã đánh giá đủ điều kiện; null là chưa có kết quả.

Kết quả có applicationId, cvVersion/jdVersion/policyVersion/algorithmVersion/aliasVersion, snapshotId, coreScore/githubScore/overallScore, coreWeight/githubWeight, required/preferred tổng/khớp/thiếu, model/digest/dimension/method, evaluatedAt (UTC ISO của lần tính final; null khi chưa hoàn tất) và factor breakdown. Vector thô và input chuyên môn không được trả trong DTO điểm; CV snapshot chỉ theo quyền hiện có.

## 5. Lưu trữ và xử lý

- Tạo Application, CV snapshot và ApplicationMatch(input/policy/result tạm) trong cùng transaction. UNIQUE applicationId, FK cascade. Không sửa migration cũ; migration mới chỉ thêm field/bảng, không backfill điểm giả cho hồ sơ cũ.
- Worker local xử lý queue bền vững trong DB, lease có owner/expiry/CAS, timeout và retry hữu hạn. Không gọi embedding trong transaction giữ khóa. Không dùng LLM để chấm.
- Lưu vector/digest/hash đúng input để retry SQL không gọi lại embedding/model mới. Worker mất lease không được ghi; application rút không xử lý tiếp. Lỗi provider/SQL không làm mất đơn đã nộp.
- Model/endpoint cấu hình server-side. Không in secrets, nội dung CV hoặc token vào log. Không kết nối DB production khi kiểm thử.
- Sửa CV/JD nguồn không đổi input/result của hồ sơ đã nộp. Retry giữ cùng input/policy/model evidence; không tự dùng dữ liệu mới.

## 6. API, quyền và UI

- Preview theo cvId/jobId: kiểm tra ownership và tin hợp lệ; không ghi DB/Application/CV; GitHub luôn null. Trả hash phiên bản để client có thể phát hiện stale khi nộp.
- Student owner và Employer quản lý đúng tin đọc cùng kết quả đã lưu qua API chi tiết hồ sơ. Truy cập chéo trả 404/403 theo hợp đồng hiện hành.
- Danh sách mặc định giữ sort thời gian. Sort điểm: AVAILABLE trước PROVISIONAL trước UNAVAILABLE; nhóm AVAILABLE sắp missing required tăng, Overall giảm, Core giảm, studentId rồi applicationId để ổn định. Hồ sơ chưa có điểm vẫn hiện ở cuối, không bị mất khỏi danh sách quản lý; hồ sơ rút không được xếp hạng như ứng viên active.
- Nhãn final: ≥70 PHU_HOP, ≥50 CAN_NHAC, còn lại KHONG_PHU_HOP. Điểm tạm/null luôn CHUA_KHA_DUNG. UI tiếng Việt, nói rõ điểm tạm và giới hạn D/J; hiển thị breakdown/truy vết, không gọi là xác suất được tuyển. FE hiển thị 1 số, dữ liệu điểm lưu 2 số.

## 7. Điều kiện nghiệm thu

Unit: fixture nguồn 89.26; đủ sáu tiêu chí; NA/missing/zero/null; W=0; HALF_UP; alias boundaries/trùng; E không cộng ngày; giới hạn D/J; PII không ảnh hưởng; vector sai model/dimension/nonfinite không READY; GitHub null không trừ 15%.

PostgreSQL/API thật: migration mới từ DB sạch và nâng cấp DB local giữ UAT; snapshot bất biến sau sửa CV/JD; không nộp trùng; queue/lease/retry; hai role đọc cùng kết quả; IDOR; ranking trước pagination; không chấm hồ sơ lịch sử thiếu snapshot; lỗi nguồn không giả READY. Ít nhất một ca dùng embedding bge-m3 thật + native pgvector, đối chiếu contribution/tổng/API/DB.

Browser: nhập preferred skills và dữ liệu CV mới; preview không tạo đơn; nộp và reload; HR/Student cùng điểm; breakdown/nhãn/sort hoạt động; mobile không tràn. Báo cáo ghi PASS/FAIL/BLOCKED/NOT_RUN kèm lệnh, exit code, môi trường, ID fixture và bằng chứng; không lấy unit/mock làm nghiệm thu toàn luồng.


## 8. Vận hành local và API retry

`POST /applications/me/:id/matching-retry` và `POST /employer/applications/:id/matching-retry` chỉ cho chủ hồ sơ/người quản lý đúng tin; chỉ requeue pending/fallback chưa có lease đang chạy. Không chấm lại final, không đổi input/policy/vector; trả `{ queued, workerEnabled }`. `workerEnabled` phản ánh URL embedding được cấu hình, không kiểm tra sức khỏe provider. Khi thiếu URL, yêu cầu hợp lệ vẫn được lưu và FE báo đang chờ quản trị viên cấu hình dịch vụ Matching. Khi đã cấu hình, FE báo đã xếp hàng. queued=false có thông báo chưa thể/không cần xếp hàng. Sau 5 lần lỗi, lý do RETRY_EXHAUSTED và dừng tự retry. Sửa nguồn CV/JD không phải retry của hồ sơ cũ.

Từ PowerShell ở gốc repo: chạy `pnpm dev` cho FE/BE và dữ liệu chính `campusjob`. Chỉ dùng Docker project `campusjob-official`, PostgreSQL16 + pgvector ở localhost5435. Kiểm thử dùng `scripts/matching-acceptance.ps1 -Action prepare` (dừng API trước) rồi `-Action test`, trên DB `campusjob_m04_test` cùng container. Cần Ollama với bge-m3:latest tại loopback11434; không tự tải model hoặc gọi dịch vụ trả phí. Cấu hình chính đọc root .env; bí mật fixture nằm ngoài repo. URL embedding rỗng làm kết quả mới tạm tính/chưa khả dụng. Extension vector được quản trị/init script cài, backend không tự tạo.

Giới hạn vận hành: mỗi process xử lý một mục mỗi lượt poll 5 giây; chưa benchmark tải lớn. Chuyển sang worker chuyên dụng khi đo được backlog vượt thời hạn xử lý của nhóm. Các ngưỡng 50/70 là quy tắc phân loại, chưa có nghiên cứu xác nhận dự báo hiệu quả tuyển dụng.
