# Vào Guru Vibes bằng link hoặc QR

Bộ mã nguồn đầy đủ dùng cho Cloudflare Workers. Khi chạy SQL lần đầu, trạm chuyển sang chế độ vào bằng link. Nhân viên có thể gửi order theo hạn mức khách. Người có link bên ngoài công ty cũng có thể vào.

1. Vào Supabase của Guru Vibes → SQL Editor → New query. Dán toàn bộ nội dung sql/04-office-access.sql và nhấn Run. Nếu đây là dự án mới, chạy 01-schema.sql và 02-security.sql trong thư mục sql trước. Trong Authentication, bật Anonymous sign-ins.
2. Giải nén ZIP một lần. Tải toàn bộ nội dung bên trong lên GitHub. Đặt package.json, worker.js, wrangler.guru.jsonc và các thư mục src, public, functions, sql cùng cấp ở gốc repo. Trên repo cũ, cập nhật các file trùng tên.
3. Trong Worker guru-vibes → Settings → Build, đặt Build command là npm run build và Deploy command là npx wrangler deploy --config wrangler.guru.jsonc. Thiết lập hai biến runtime SUPABASE_URL và SUPABASE_PUBLISHABLE_KEY trong Variables and Secrets. Chạy lại build/deploy nếu commit chưa tự kích hoạt.
4. Khi deploy thành công, mở URL workers.dev bằng cửa sổ ẩn danh. Trang chủ sẽ hiện sau khi tạo phiên khách. Thử gửi một order, rồi đăng nhập quản trị từ Cá nhân để duyệt.
5. Để yêu cầu mã trở lại, mở DJ Studio → Cài đặt trạm → Yêu cầu mã truy cập văn phòng → Lưu cấu hình. Nếu chưa đặt mã, làm theo README.md mục 3 trong bộ này. Những phiên chỉ từng vào qua link phải nhập mã để tiếp tục. Phiên đã xác minh mã và quản trị viên tiếp tục sử dụng trạm.
