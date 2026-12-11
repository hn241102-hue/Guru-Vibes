# Kết quả kiểm thử và nghiệm thu

## Đã thực hiện trong môi trường bàn giao

| Phần | Kiểm tra đã chạy | Kết quả |
|---|---|---|
| Build | Build từ mã nguồn bằng Node.js. Kiểm tra cú pháp JavaScript | Đạt |
| Link và dữ liệu nhập | Các URL watch, Shorts và youtu.be, host sai và ID sai. Escape HTML, ô CSV và ranh giới ngày Việt Nam | Đạt |
| API Cloudflare | Request khác origin, request thiếu phiên, thiếu cấu hình, thuộc tính HttpOnly/Secure/SameSite của cookie với Auth giả lập | Đạt |
| SQL | Nạp nguyên hai script vào PGlite (PostgreSQL chạy cục bộ), có extension pgcrypto, vai trò anon/authenticated và mô phỏng auth.uid | Đạt |
| Nhiều phiên dữ liệu | Ba UID riêng, mã văn phòng đúng/sai, order ẩn danh, giới hạn ba lượt, ẩn bài chờ, chặn sửa/xóa của người khác, duyệt/từ chối | Đạt ở tầng SQL |
| Tương tác | Tim, vote lặp vẫn tính một, bình luận chờ duyệt, lịch sử bình luận cá nhân, tâm trạng và Top Music | Đạt ở tầng SQL |
| Hàng chờ và quyền | Lên đầu, di chuyển trước bài khác, sắp theo vote, khóa thiết bị phát, quyền DJ được ủy quyền, chặn truy cập bảng trực tiếp | Đạt ở tầng SQL |
| Phát và lịch sử | Bắt đầu bài, ghi tiến trình, kết thúc, lưu lịch sử, chuyển sang playlist mặc định và đánh dấu video lỗi. Hàng chờ lọc theo ngày nghiệp vụ | Đạt ở tầng SQL |
| Bộ điều khiển YouTube | Mô phỏng sự kiện Player. Chỉ khởi tạo sau thao tác DJ. Sự kiện kết thúc/lỗi chọn bài kế, tạm dừng đồng bộ và đóng phiên | Đạt với Player giả lập |

Đã cung cấp kịch bản Chromium cho hai phiên trình duyệt với viewport 390 và 1366 px. Môi trường bàn giao thiếu tệp thực thi Chromium cục bộ và trình duyệt từ xa không truy cập được máy chủ thử nội bộ. **Chưa xác nhận kết quả giao diện desktop/mobile, quét QR, đăng nhập Supabase Auth thật, cập nhật qua WebSocket thật, phát video thật hoặc âm thanh qua loa.** Chưa tạo project Cloudflare Pages, chưa nghiệm thu URL production và chưa chạy phục hồi backup trên project thật.

## Thử ngay trên bản Preview hoặc trạm thử

| Người thực hiện | Thao tác | Kết quả cần quan sát |
|---|---|---|
| Nhân viên A và B | Dùng điện thoại và laptop riêng vào cùng link, nhập mã, gửi order. A gửi ẩn danh, B thử bài chỉ có tên | Hai UID khác nhau, A hiện “Ẩn danh”, bài chờ duyệt chỉ chủ bài và DJ nhìn thấy |
| Nhân viên A | Sửa rồi hủy một order chưa duyệt, gửi cho đến khi hết hạn mức, tải lại trang | Hạn mức và trạng thái giữ đúng sau tải lại |
| DJ | Duyệt một bài, từ chối một bài. Tạo hai bài có link hợp lệ, đổi thứ tự | Hàng chờ của hai máy tự thay đổi khi vẫn đang mở trang |
| Nhân viên A và B | Bình chọn, thả tim, bình luận, trả lời bình luận | Mỗi phiên có tối đa một vote/bài. Nội dung chờ chỉ xuất hiện công khai sau khi duyệt |
| DJ và DJ trong ngày | Trao quyền cho B, nhờ B đổi thứ tự và thử mở cài đặt hệ thống | B sắp xếp được, quyền quản trị thuộc tài khoản quản trị |
| Hai máy quản trị | Máy 1 bắt đầu phiên, máy 2 thử nhận phiên. Dừng phiên máy 1 rồi chuyển sang máy 2 | Chỉ một máy điều khiển âm thanh. Thông tin bài và lịch sử còn đầy đủ |
| Máy nối loa | Phát một video được phép, tạm dừng, đổi âm lượng, đợi kết thúc, để hết queue, thêm một order mới | Có tiếng ở máy DJ, thiết bị nhân viên im lặng. Bài kế ưu tiên order, khi trống phát playlist |
| Máy nối loa | Thử video bị gỡ hoặc chặn nhúng, lịch ngoài giờ, pause khi họp, tiếp tục thủ công | Có thông báo lỗi và trạng thái lỗi, chuyển bài đúng chế độ, lịch và pause hoạt động như cài đặt |
| Hai thiết bị | Ngắt mạng một máy, thao tác rồi nối lại. Mở lại website | Có thông báo lỗi khi gửi, tải dữ liệu mới khi kết nối lại. Kiểm tra mục Cá nhân trước khi gửi lại |
| Quản trị | Qua 00:00 giờ Việt Nam hoặc dùng project thử với bản ghi của hôm trước | Queue hôm nay riêng, order cũ vẫn có trong lịch sử, quyền DJ hôm trước hết hiệu lực |
| Điện thoại và desktop | Quét QR, thử sáng/tối, bàn phím ảo, modal dài, tên bài dài, bảng tin rỗng | Đủ nút, nội dung đọc được, không tràn ngang, lựa chọn giao diện còn sau reload |
| Quản trị kỹ thuật | Xuất CSV, tạo backup, restore vào dự án thử rồi so sánh số lượng và đăng nhập | Số liệu trùng, quyền đọc/ghi, Auth và Realtime hoạt động |

## Chạy lại bằng máy phát triển

1. Cài Node.js 22 hoặc mới hơn. Trong thư mục có package.json chạy `npm test` và `npm run build`. Hai lệnh này không cần tải gói phụ thuộc.
2. Để chạy bài kiểm tra SQL, cài công cụ thử riêng: `npm install --no-save --package-lock=false @electric-sql/pglite@0.3.16 playwright`, rồi `node tests/database.mjs`. Các gói này chỉ phục vụ kiểm thử.
3. Chạy `npx playwright install chromium`, sau đó `node tests/browser.mjs`. Bài test khởi tạo dữ liệu tạm, dùng Auth và oEmbed giả lập. Nó không cần tài khoản công ty. Kết quả sau khi tải lại trang trong bài này không thay thế kiểm thử Realtime trên Supabase thật.
4. Để thử phiên bản Cloudflare trên máy, sao chép `.env.example` thành `.dev.vars`, điền hai giá trị của project thử. Chạy `npm run build` rồi `npx wrangler pages dev dist` từ gốc repo. Dùng địa chỉ localhost Wrangler in ra. Khi kiểm thử trên điện thoại, dùng URL HTTPS của Pages Preview để cookie phiên và API trình duyệt hoạt động đúng.
