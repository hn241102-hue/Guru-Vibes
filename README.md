# Guru Vibes

**Dùng link workers.dev hiện tại:** làm theo [HUONG-DAN.md](HUONG-DAN.md) để triển khai bộ đầy đủ và bật chế độ vào bằng link. Phần cài đặt Pages bên dưới dành cho phương án hosting Pages.

**Bật nhạc lên, kết nối cùng nhau.** Nhân viên quét QR, nhập mã văn phòng rồi gửi tên bài hát hoặc link YouTube. DJ duyệt trên máy tính kết nối loa. Điện thoại nhân viên hiển thị thông tin và tương tác, chỉ máy nhận phiên phát mới tạo trình phát.

## 1. Chuẩn bị

Dùng một tài khoản GitHub, một tổ chức Supabase Free và một tài khoản Cloudflare Free. Có thể thực hiện các bước 2–6 bằng trình duyệt trên máy tính. Hãy tạo **dự án riêng cho Guru Vibes** để dữ liệu và quyền quản trị độc lập với các website khác của công ty.

Giải nén ZIP. Thư mục gốc chứa `package.json`, `build.mjs`, `functions/`, `public/`, `src/`, `sql/`, `tests/` và `.env.example`. Giữ nguyên tên và cấu trúc này.

## 2. Tạo cơ sở dữ liệu và bật phiên khách

1. Vào [Supabase](https://supabase.com/dashboard), chọn **New project** trong tổ chức Free. Đặt tên, chọn vùng gần văn phòng, lưu mật khẩu cơ sở dữ liệu ở nơi riêng.
2. Mở **SQL Editor → New query**. Trên máy tính, mở `sql/01-schema.sql` bằng Notepad, sao chép toàn bộ, dán vào SQL Editor rồi nhấn **Run**.
3. Tạo truy vấn mới, chạy toàn bộ `sql/02-security.sql`. Tệp này bật RLS, tạo các thao tác kiểm tra quyền và đăng ký bảng tín hiệu với Supabase Realtime. Hai tệp chỉ chạy một lần trên dự án mới.
4. Vào **Authentication → Sign In / Providers**. Bật **Allow anonymous sign-ins** và cho phép tạo người dùng mới. Giữ Email provider cho tài khoản DJ. Tên mục có thể khác đôi chút theo phiên bản Dashboard.
5. Giữ schema nghiệp vụ `gv` ở chế độ riêng. Data API sử dụng schema `public` cho các RPC. Trong **Database → Publications**, kiểm tra publication `supabase_realtime` có bảng `public.guru_signal`.
6. Nếu muốn thử kiểm duyệt ngay, chạy `sql/03-sample.sql` trên dự án thử. Hai bản ghi mẫu gồm một yêu cầu theo tên và một lời cảm ơn chờ duyệt.

## 3. Tạo quản trị viên đầu tiên và mã văn phòng

1. Trong **Authentication → Users → Add user → Create new user**, nhập email thật của người quản trị, đặt mật khẩu riêng và đánh dấu xác nhận email nếu đây là người dùng bạn đang trực tiếp tạo. Sao chép **User UID**.
2. Trong SQL Editor, thay chuỗi giữa hai dấu nháy bằng UID vừa sao chép, chạy lệnh sau. Chỉ cấp quyền cho người phụ trách trạm.

```sql
insert into gv.members(uid, admin, joined)
values ('THAY-BANG-USER-UID', true, true)
on conflict (uid) do update set admin=true, joined=true, blocked=false;
```

3. Đặt mã văn phòng dài, khó đoán. Thay nội dung giữa hai dấu nháy bằng mã do bạn tự chọn trước khi chạy lệnh dưới đây. Chọn chuỗi chữ và số để dễ nhập lệnh. Chia sẻ mã qua kênh nội bộ riêng.

```sql
update gv.config
set code = extensions.crypt('THAY-BANG-MA-RIENG', extensions.gen_salt('bf'))
where id=1;
```

4. Để đổi mã, thực hiện lại bước 3. Nếu muốn các phiên nhân viên đang hoạt động phải nhập mã mới, chạy thêm `update gv.members set joined=false where not admin;`. Dữ liệu order và lịch sử được giữ lại. Nếu muốn thu hồi quyền quản trị, đặt `admin=false` cho đúng UID trong SQL Editor.

## 4. Đưa mã nguồn lên GitHub

1. Tạo repository mới, ví dụ `guru-vibes`. Có thể chọn **Private**.
2. Nhấn **Add file → Upload files** (hoặc **uploading an existing file** nếu repo trống). Kéo **nội dung bên trong** thư mục đã giải nén lên GitHub.
3. Chọn **Commit changes**. Mở trang đầu của repo và kiểm tra thấy `package.json` nằm cùng cấp với thư mục `functions`. Nếu thấy một thư mục bọc ngoài, hãy dùng tên thư mục đó làm **Root directory** ở Cloudflare.
4. Tệp `.env.example` chỉ có giá trị minh họa. Mật khẩu, mã văn phòng, refresh token và khóa bí mật phải được lưu riêng.

## 5. Kết nối Cloudflare Pages và Supabase

1. Mở [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages → Create application → Pages → Connect to Git**. Chọn luồng **Pages** có mục build output directory.
2. Kết nối GitHub, cấp quyền đúng repo Guru Vibes, chọn nhánh `main`.
3. Điền các ô sau.

| Ô cấu hình | Giá trị |
|---|---|
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | Để trống nếu package.json ở gốc repo |
| NODE_VERSION | `22` |

4. Tại Supabase, lấy **Project URL** trong phần **Connect** và **Publishable key** trong **Settings → API Keys**. Trong Cloudflare Pages → **Settings → Variables and Secrets**, thêm hai biến dưới đây cho **Production**. Đổi tên biến đúng từng ký tự. Có thể đặt biến cho Preview trỏ tới một dự án Supabase thử riêng.

| Biến | Nội dung |
|---|---|
| `SUPABASE_URL` | Project URL dạng `https://…supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key dạng `sb_publishable_…` hoặc legacy anon key |

5. Chọn **Save and Deploy**. Nếu thêm biến sau lần build đầu, vào **Deployments → Retry deployment**. Pages tự nhận thư mục `functions/` ở gốc dự án và chạy API cùng tên miền. Việc chỉ tải thư mục dist bằng kéo thả sẽ thiếu phần xử lý phiên.
6. Khi trạng thái là **Success**, mở link production có đuôi **pages.dev** do Cloudflare cung cấp. Trong Supabase **Authentication → URL Configuration**, điền URL production vào **Site URL**. Mở website trong hai trình duyệt hoặc hai thiết bị để nghiệm thu theo mục 11.
7. Tại màn hình vào trạm, chọn **Đăng nhập quản trị**. Khi đã vào trạm như nhân viên thì mở **Cá nhân → Đăng nhập quản trị**. Trong **DJ Studio → Mã QR vào trạm → Tải mã QR**, tải PNG để gửi nhóm hoặc in ra. Tạo QR từ tên miền production để đồng nghiệp vào đúng trạm.

## 6. Phát buổi nhạc đầu tiên

1. Kết nối loa với máy DJ. Mở website, đăng nhập quản trị, vào **DJ Studio → Cài đặt trạm**. Bật **Nhận order**. Mặc định mỗi phiên khách có 3 lượt mỗi ngày. Nhập 0 nếu muốn bỏ giới hạn.
2. Trong **Playlist mặc định**, dán mỗi dòng một link YouTube đã được phép sử dụng. Bật **Auto DJ**. Nếu dùng lịch phát, bật **Dùng lịch phát tự động**. Lưu cấu hình.
3. Nhân viên nhấn **＋ Order nhạc**, dán link hoặc nhập tên bài. Có thể thêm ca sĩ, người nhận, lời chúc và tâm trạng. Nút **Tìm trên YouTube** mở kết quả tìm kiếm. Khi YouTube cung cấp metadata, form điền tiêu đề và ảnh xem trước. Có thể sửa tiêu đề trước khi gửi.
4. DJ chọn **Duyệt** hoặc duyệt các bài trên trang. Yêu cầu chỉ có tên cần DJ nhấn **Sửa**, bổ sung link rồi lưu để phát. Kéo bài lên trên một bài khác, nhấn **Lên đầu**, ưu tiên lượt bình chọn hoặc quay **Lucky Song** để chọn bài tiếp theo.
5. Bấm **Đi tới trình phát → Bắt đầu phiên phát trên máy này**. Nếu trình duyệt yêu cầu tương tác, bấm nút phát trong khung YouTube. Máy thứ hai chỉ nhận phiên sau khi máy cũ kết thúc hoặc hết hạn giữ quyền. Khi tắt máy đột ngột, chờ khoảng 50 giây.
6. Trong phiên có **Phát**, **Tạm dừng**, **Chuyển bài**, **Phát lại**, **Âm lượng** và **Kết thúc phiên**. Dùng **Tạm dừng** khi họp. **Phát** cho phép tiếp tục thủ công ngoài giờ. Hãy giữ tab DJ mở và máy không ở chế độ ngủ. Thiết bị đang phát cần Internet.
7. Khi bài kết thúc, Auto DJ ưu tiên order đã duyệt có video. Nếu hết order, trạm luân phiên playlist. Video phát lỗi có trạng thái riêng, playlist tránh video vừa lỗi trong 30 phút. Có thể mở YouTube từ trình phát khi cần xử lý. Nút mở thủ công sẽ phát ở tab khác nếu bạn nhấn phát tại đó.
8. Giờ và ngày nghiệp vụ theo **Asia/Ho_Chi_Minh**. Lịch mặc định gồm 08:00–09:00, 09:00–11:30, 11:30–13:30, 13:30–16:00, 16:00–17:30. Cài lịch riêng từng ngày hoặc nhập ngày nghỉ. Sang ngày, trạm lấy hàng chờ mới, lưu các bài hôm trước trong lịch sử.

## 7. Bảng tin và quyền thành viên

- **Trang chủ** hiển thị radio, cảm xúc văn phòng, bảng tin, lời chúc và câu hỏi mỗi ngày. Bài đang chờ duyệt chỉ tác giả và quản trị viên đọc được. Lời tâm sự luôn qua kiểm duyệt. Tắt chế độ tự duyệt để kiểm tra cả bài và bình luận trước khi công bố.
- **Cá nhân** lưu yêu cầu và lời nhắn trong order, bài đã thích, bình luận đã gửi. Có thể sửa hoặc hủy order đang chờ. Biệt danh và lựa chọn sáng/tối được ghi nhớ trên thiết bị. Bộ lọc bài được tặng đối chiếu biệt danh đang dùng.
- **Top Music** xếp theo tương tác hôm nay, 7 ngày, số lần order hoặc mức hoạt động của thành viên. Bình chọn là một nút riêng với sáu biểu tượng cảm xúc.
- **DJ trong ngày** lấy mã thành viên tại mục Cá nhân, gửi cho quản trị viên. Quản trị viên mở Cài đặt trạm, nhập mã để trao quyền sắp xếp hàng chờ đến hết ngày Việt Nam. Chỉ quản trị viên được duyệt nội dung, thay đổi cấu hình và bắt đầu phiên phát.
- **Ẩn danh** ẩn tên trên bảng tin. Cơ sở dữ liệu vẫn liên kết order với phiên để tác giả sửa, hủy và để quản trị viên xử lý spam. Người dùng mới ở trình duyệt khác hoặc sau khi xóa cookie có thể nhận hạn mức mới. Hạn mức áp dụng theo phiên, chỉ xấp xỉ theo người thật. Biệt danh trùng có thể gộp trên bảng xếp hạng.

## 8. Vận hành trong hạn mức miễn phí

Bản này dùng JavaScript mô-đun, CSS responsive và bước build Node.js không cần cài gói ở production. Cloudflare Pages Functions xử lý cookie phiên, Supabase Auth xác thực, Postgres lưu dữ liệu và kiểm tra quyền. Mỗi tab dùng một kết nối Realtime nhận tín hiệu thay đổi. Nếu kết nối này gián đoạn, tab đang mở tải lại dữ liệu khoảng mỗi phút. Feed và lịch sử tải 12 bài/trang, hàng chờ hiển thị tối đa 200 bài đầu, mỗi bài tải tối đa 40 bình luận gần nhất. Dữ liệu cũ vẫn có trong cơ sở dữ liệu.

| Dịch vụ | Hạn mức Free tham khảo ngày 11/12/2026 | Theo dõi |
|---|---|---|
| Supabase | 500 MB database/dự án, 5 GB egress, 50.000 MAU, 200 kết nối Realtime đồng thời, 2 triệu tin Realtime/tháng. Dự án có thể tạm dừng sau một tuần không hoạt động | Supabase Dashboard → Usage, Database Reports và Realtime Reports |
| Cloudflare Pages | 500 lượt build/tháng. Pages Functions chia sẻ hạn mức 100.000 request/ngày với Workers Free của tài khoản | Cloudflare → Workers & Pages → Metrics và Deployments |
| YouTube | IFrame Player, oEmbed, thumbnail và trang tìm kiếm. Ứng dụng không gọi API tìm kiếm tính phí hoặc lưu file media | Kiểm tra video có cho phép nhúng và có phát được ở Việt Nam |

**Chi phí kỹ thuật mục tiêu là 0 đồng/tháng trong hạn mức.** Khi gần giới hạn, có thể giảm số tab mở đồng thời, đóng phiên DJ sau giờ làm, dọn dữ liệu cũ đã sao lưu và giảm số lần deploy. Theo dõi cả dung lượng truyền ra vì mỗi cập nhật có thể khiến nhiều máy cùng tải dữ liệu. Chọn Free, không bật hóa đơn trả phí hoặc tự nâng cấp. Khi mạng văn phòng dùng chung một IP, Supabase có thể giới hạn đăng nhập khách mới (mặc định 30 lượt/giờ/IP). Cho nhân viên vào trạm theo đợt nếu gặp thông báo rate limit.

Điều khoản YouTube giới hạn việc nghe/xem chủ yếu cho mục đích cá nhân, phi thương mại, và nêu ví dụ về trình chiếu công cộng hoặc phát nhạc từ dịch vụ. Khả năng nhúng video chỉ giải quyết phần kỹ thuật. Trước khi bật loa cho tập thể, đơn vị vận hành cần xác nhận cả điều kiện sử dụng nền tảng lẫn quyền sử dụng tác phẩm/bản ghi cho buổi phát. Có thể vận hành bảng tin và nhận order trong thời gian xác minh.

Nguồn chính thức: [Supabase Free](https://supabase.com/pricing) · [Anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous) · [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/) · [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) · [YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference) · [YouTube Terms](https://www.youtube.com/static?template=terms).

## 9. Cập nhật, sao lưu và khôi phục

**Cập nhật giao diện.** Sửa file trong GitHub rồi commit vào nhánh kết nối Pages. Cloudflare tự build lại. Khi có lỗi bản mới, trong Deployments chọn bản production ổn định trước đó và dùng chức năng rollback. Dữ liệu được lưu trên Supabase. Đối với thay đổi cấu trúc dữ liệu, tạo migration mới, sao lưu rồi thử trên dự án thử trước.

**Lưu lịch sử dễ đọc.** Trong DJ Studio chọn **Tải lịch sử CSV**. File mở được bằng Excel, gồm các order, trạng thái và thời điểm phát. Bản xuất này phục vụ tra cứu. Để khôi phục cả bình luận, tương tác, cấu hình, người dùng và quyền, cần bản sao PostgreSQL đầy đủ.

**Sao lưu đầy đủ.** Người quản lý kỹ thuật cài Supabase CLI, Docker và PostgreSQL client trên máy tin cậy. Trong Supabase Dashboard → **Connect**, lấy chuỗi kết nối Session Pooler của dự án, lưu tạm vào biến môi trường riêng trên máy. Ví dụ dưới đây dùng terminal Bash. Tạo thư mục riêng cho từng lần sao lưu. File dữ liệu có thể chứa thông tin Auth và lịch sử nội bộ, cần lưu ở nơi kiểm soát quyền.

```bash
supabase db dump --db-url "$SOURCE_DB_URL" -f roles.sql --role-only
supabase db dump --db-url "$SOURCE_DB_URL" -f schema.sql
supabase db dump --db-url "$SOURCE_DB_URL" -f data.sql --use-copy --data-only
```

**Khôi phục thử trước.** Tạo dự án Supabase mới, ghi lại URL và key mới, bật anonymous sign-ins. Dùng bản sao đầy đủ để phục hồi theo hướng dẫn chính thức dưới đây. Giữ dự án đích trống, bỏ qua bước chạy riêng hai tệp cài đặt khi dùng bản dump đã chứa schema của trạm. Trong thư mục backup, chạy:

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 --file roles.sql --file schema.sql --command "SET session_replication_role = replica" --file data.sql --dbname "$TARGET_DB_URL"
```

Kiểm tra số order, danh sách quyền, tài khoản đăng nhập và bảng `public.guru_signal` trong publication Realtime. Kiểm tra lại cấu hình Auth, Site URL, chính sách và kết nối với một bản Preview. Sau khi nghiệm thu, đổi hai biến Production rồi redeploy. Các phiên đăng nhập có thể cần vào lại. Quy trình sao lưu/khôi phục và các ngoại lệ theo phiên bản được Supabase cập nhật tại [Backup and restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

**Dọn dữ liệu cũ.** Sau khi thử khôi phục bản sao thành công, chọn thời gian lưu theo chính sách công ty. Ví dụ đếm các order cũ hơn 180 ngày bằng `select count(*) from gv.posts where day < gv.today()-180;`. Quản trị viên cơ sở dữ liệu có thể xóa các order đã lưu trữ theo mốc này, loại trừ bài đang phát. Bình luận và tương tác liên quan sẽ bị xóa theo. Không có tác vụ xóa tự động.

## 10. Xử lý nhanh

| Biểu hiện | Cách xử lý |
|---|---|
| Chưa kết nối Supabase | Kiểm tra hai biến Production, chạy lại deployment và mở đúng domain production |
| Lỗi khi mở phiên khách | Kiểm tra Anonymous sign-ins, giới hạn Auth, trạng thái dự án Free và kết nối Internet |
| Không vào được bằng mã | Kiểm tra mã và bước tạo hash. Sau 6 lần sai, phiên bị giới hạn trong khoảng 10 phút |
| Đăng nhập được nhưng thiếu quyền | Đối chiếu User UID ở Authentication với UID đã cấp quyền ở bước 3 |
| Feed chỉ đổi sau khi tải lại | Kiểm tra publication, RLS của bảng tín hiệu và quyền WebSocket trên mạng văn phòng |
| Bài được duyệt nhưng chưa phát | Kiểm tra link, giờ phát, Auto DJ, quyền nhúng, loa hệ điều hành và nút Phát trong khung |
| Không có nút bắt đầu phiên | Vào DJ Studio bằng tài khoản quản trị. DJ trong ngày chỉ sắp xếp bài |
| Site báo API lỗi dù build thành công | Kiểm tra đã deploy cả thư mục functions từ Git, mở lại URL sau khi sửa biến môi trường |

## 11. Kiểm thử và nghiệm thu

Xem **KIEM-THU.md** để phân biệt phần đã chạy với phần cần thử trên hạ tầng thật. Khi triển khai, nên có một người dùng điện thoại và một người dùng máy nối loa, chọn một video mà công ty đã xác nhận quyền sử dụng cho buổi thử.
