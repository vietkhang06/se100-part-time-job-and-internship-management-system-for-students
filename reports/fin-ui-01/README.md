# FIN-UI-01 · Bố cục và điều hướng Candidate

Bản kiểm tra gồm giao diện `268fcc0` và test `ee15667`, dựa trên main `665731b`. Ảnh chụp toàn trang từ bản production dùng dữ liệu giả lập. Chiều rộng tính theo CSS pixel.

| Minh chứng | Mobile 360 × 740 | Tablet 768 × 1024 | Desktop 1440 × 900 |
|---|---|---|---|
| Đăng nhập sáng | [360px](360/login-light.png) | [768px](768/login-light.png) | [1440px](1440/login-light.png) |
| Đăng nhập tối | [360px](360/login-dark.png) | [768px](768/login-dark.png) | [1440px](1440/login-dark.png) |
| Tổng quan sáng | [360px](360/dashboard-light.png) | [768px](768/dashboard-light.png) | [1440px](1440/dashboard-light.png) |
| Tổng quan tối | [360px](360/dashboard-dark.png) | [768px](768/dashboard-dark.png) | [1440px](1440/dashboard-dark.png) |
| Menu sáng | [360px](360/navigation-light.png) | [768px](768/navigation-light.png) | [1440px](1440/navigation-light.png) |
| Menu tối | [360px](360/navigation-dark.png) | [768px](768/navigation-dark.png) | [1440px](1440/navigation-dark.png) |
| Lỗi nhập liệu | [360px](360/validation.png) | [768px](768/validation.png) | [1440px](1440/validation.png) |
| Đang tải | [360px](360/loading.png) | [768px](768/loading.png) | [1440px](1440/loading.png) |
| Lỗi tải danh sách | [360px](360/error.png) | [768px](768/error.png) | [1440px](1440/error.png) |
| Danh sách rỗng sau khi thử lại | [360px](360/empty-after-retry.png) | [768px](768/empty-after-retry.png) | [1440px](1440/empty-after-retry.png) |

## Kết quả

- Đạt 12/12 ca Playwright FIN-UI-01, gồm bốn nhóm trên mỗi kích thước. Kiểm tra đăng nhập, đổi giữa bốn vai trò, điều hướng Candidate và thử lại khi tải việc làm đã lưu thất bại.
- Đạt 54/54 ca hồi quy UI V2 và M02 trên bản production. Test đăng ký đi theo liên kết thật từ trang đăng nhập để tránh tương tác trước khi trang sẵn sàng.
- Đạt 130/130 unit test web, typecheck và production build. ESLint còn cảnh báo có sẵn.
- API thật trên localhost, Chrome desktop với tài khoản seed Student. Đăng nhập trả HTTP 200, mở Tổng quan, chuyển sang Việc làm đã lưu, tải lại rồi đăng xuất thành công. Các ca đổi vai trò và lỗi mạng sử dụng API giả lập.

## Kiểm tra lại

1. Đăng nhập với email sai hoặc thiếu mật khẩu. Kiểm tra focus đến ô lỗi đầu tiên. Dùng Tab và Shift+Tab để di chuyển qua form.
2. Tại 360px, mở Danh mục bằng Enter, nhấn Tab rồi Esc. Focus phải trở về nút Danh mục. Mở lại và chuyển sang 768px rồi về 360px, menu phải đóng.
3. Tại 768px, kiểm tra hai liên kết Tìm việc làm và Doanh nghiệp. Thu gọn và mở rộng sidebar. Kiểm tra mục hiện tại khi đổi trang, quay lại và tải lại.
4. Kiểm tra 10 mục Candidate và đường dẫn cũ `/candidate/saved`. Sau chuyển hướng, Việc làm đã lưu phải được đánh dấu.
5. Chạy lại bằng `pnpm exec playwright test fin-ui-01.smoke.spec.ts`. Kiểm tra các ảnh trong thư mục kết quả Playwright. Dùng biến PLAYWRIGHT_TEST_BASE_URL và PLAYWRIGHT_SKIP_SERVER=1 khi đã chạy bản production.

Còn chờ review của Minh Phương và đối chiếu UI-QA-01 với Gia Khang. Phạm vi trên không bao gồm nghiệm thu chéo toàn bộ 38 màn hình.
