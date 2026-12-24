# Gia Phả Dòng Tộc — bản chia sẻ miễn phí

Ứng dụng web quản lý và tra cứu gia phả dạng cây cho một dòng họ: xem cây
theo đời, tìm người không dấu, tra xưng hô, đề xuất sửa thông tin có phê
duyệt, nhật ký sửa kể cả Admin, kiểm tra dữ liệu tự động, xác nhận thông
tin theo chi (Tiến độ xác nhận: Hiển thị danh sách Tất cả/Đã/Chưa, nút XÁC NHẬN một chạm), sắp xếp thứ tự vợ lên/xuống, ẩn người khỏi phả đồ online và bản in, nhắc ngày giỗ,
ảnh đại diện/ảnh mộ, biệt danh, nơi an táng, link bản đồ, đường kim vàng
về cụ tổ khi chạm/rê chuột vào ô, và in phả đồ khổ lớn 120×240 cm (hai
lựa chọn "Xuất bản in gia phả" hàng ngang và "Xuất phả đồ trực quan" theo
cành; ô ngang đời 1–4 chữ to hơn, vạch chia từng người, xuất JPEG nét cao
khoảng 10MB tải ngay trên điện thoại).

Bản này chỉ kèm dữ liệu giả họ "Mẫu" (44 người, 9 đời) để xem thử, có
đủ các ca thường gặp: nhiều vợ, con nuôi, con nối theo mẹ, liệt sỹ, chưa
rõ còn sống hay đã mất, người ngoài họ lấy vào và nhánh đứt. Không giới
hạn số đời trên cây web. Lưu ý: bản in khổ 120×240 được thiết kế cho
khoảng 9 đời; họ nhiều đời hơn app sẽ báo không vừa khổ thay vì in chữ
quá nhỏ.

## Ảnh chụp màn hình (dữ liệu giả họ Mẫu)

Cây gia phả mở hết 9 đời:

![Cây gia phả họ Mẫu](docs/cay-gia-pha-mau.png)

Chi tiết một người (ca nhiều vợ):

![Chi tiết người họ Mẫu](docs/chi-tiet-nguoi-mau.png)

Bản in gia phả hàng ngang khổ 120×240 cm (họ Mẫu ít người nên cây nằm
giữa khổ; họ đông người cây sẽ trải rộng hơn):

![Bản in gia phả họ Mẫu](docs/ban-in-gia-pha-mau.png)

Hộp đăng nhập một nút ĐĂNG NHẬP:

![Đăng nhập họ Mẫu](docs/dang-nhap-mau.png)

Tiến độ xác nhận (bản mới: Hiển thị danh sách theo chi, XÁC NHẬN một chạm):

![Tiến độ xác nhận họ Mẫu](docs/tien-do-xac-nhan-mau.png)

Sắp xếp thứ tự vợ bằng nút lên/xuống, các vị trí còn lại tự đánh số lại:

![Thứ tự vợ họ Mẫu](docs/thu-tu-vo-mau.png)

Tích "Hiển thị trên phả đồ và file in" trong chi tiết từng người; bỏ tích
thì ẩn cả phả đồ online và bản in, chỉ còn trong chi tiết quan hệ:

![Hiển thị phả đồ họ Mẫu](docs/hien-thi-pha-do-mau.png)

Danh sách ẩn trên phả đồ và file in trong mục In ấn:

![Danh sách ẩn họ Mẫu](docs/danh-sach-an-mau.png)

## Cần chuẩn bị

- Tài khoản [Supabase](https://supabase.com) (gói Free đủ dùng cho một họ).
- Tài khoản [Vercel](https://vercel.com) để triển khai web (gói Free).
- [Node.js](https://nodejs.org) 18 trở lên nếu chạy thử trên máy.

## Cài đặt từng bước

### 1. Lấy mã nguồn

**Họ cài lần đầu:** đăng nhập GitHub, bấm **Use this template** ở góc trên phải, đặt tên repo của họ mình để có bản riêng sạch, rồi Vercel nối với repo đó. Không dùng GitHub thì bấm Code > Download ZIP.

> ⚠️ **Use this template chỉ dùng cho họ cài lần đầu.** Họ đã cài rồi **không** tạo repo mới bằng template, vì sẽ mất liên kết với dữ liệu và tùy chỉnh hiện có. Họ đã cài cập nhật theo mục "Cập nhật từ bản cũ" bên dưới: sao lưu trước, lấy code mới, giữ nguyên dữ liệu/custom/số đời đã nâng, chỉ chạy migration còn thiếu.

**Token GitHub (nếu dùng Muse/trợ lý để đẩy code):** khi tạo token truy cập GitHub, chọn hạn **1 năm** ngay từ đầu cho đỡ phải làm lại, chỉ cấp quyền repo của họ mình (đọc metadata, đọc/ghi code). Token chỉ lưu trong kho bảo mật/password manager, không gửi qua chat, không ghi vào code/file. Hết hạn thì GitHub gửi email báo trước: tạo lại (regenerate) token, cập nhật vào kho bảo mật, app và dữ liệu gia phả không mất gì.

### 2. Tạo project Supabase

Tạo project mới của riêng dòng họ bạn, chọn vùng gần Việt Nam
(Singapore). Đặt mật khẩu database và lưu lại cẩn thận.

### 3. Chạy file SQL

Mở **SQL Editor → New query**, dán toàn bộ nội dung `supabase/schema.sql`
và chạy. File này tạo đủ bảng, bucket ảnh `gia-pha-media`, hàm lưu chỉ
Admin và bật RLS: chưa đăng nhập (anon) không đọc, không ghi được gì;
Thành viên chỉ đọc + gửi đề xuất; chỉ Admin ghi dữ liệu chính.

### 4. Tạo tài khoản đăng nhập

Trong **Authentication → Sign In / Providers**, tắt "Confirm email" và tắt
"Allow new users to sign up". Trong **Authentication → Users**, tạo hai
tài khoản với email do bạn tự chọn (email chỉ là tên tài khoản ẩn, người
dùng không phải gõ; có thể là địa chỉ tự đặt, không cần hộp thư thật):

- một email cho tài khoản Admin
- một email cho tài khoản Thành viên dùng chung

Ghi lại hai email này để điền ở bước 5. Hai email sẽ nằm trong mã chạy
trên trình duyệt (ai mở trang cũng xem được), vì vậy đừng dùng email cá
nhân nếu không muốn lộ. Tự đặt mật khẩu của riêng bạn: Thành viên tối thiểu
6 ký tự, Admin nên từ 12 ký tự (email Admin ai cũng xem được nên chỉ còn mật
khẩu bảo vệ quyền Admin). Bản này không có mật khẩu mặc định ở bất kỳ đâu.
Khi bấm **Add user → Create new user**, nhớ tích **Auto Confirm User**
(chưa xác nhận thì không đăng nhập được).

**Gán vai trò (bắt buộc).** Màn hình Users không có ô sửa vai trò, phải chạy
SQL. Mở **SQL Editor → New query**, dán 2 dòng dưới (thay 2 email bằng đúng
email bạn vừa tạo, giữ dấu nháy đơn) rồi bấm Run. Mỗi dòng báo `1 row` là đúng:

```sql
update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'  where email = 'email-admin-cua-ban';
update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"member"}' where email = 'email-thanh-vien-cua-ban';
```

Kiểm lại bằng câu: `select email, raw_app_meta_data->>'role' as vai_tro from auth.users;`
phải thấy đủ `admin` và `member`. Chưa gán vai trò thì gõ đúng mật khẩu app
vẫn báo "Mật khẩu không đúng".

### 5. Điền biến môi trường

Sao chép `.env.example` thành `.env` và điền URL + anon/publishable key
của project Supabase của bạn (Settings → API Keys), cùng hai email đã tạo
ở bước 4:

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_ADMIN_EMAIL=
VITE_MEMBER_EMAIL=
VITE_KHUNG_IN_CO_SAN_CHU=1
```

Thiếu `VITE_ADMIN_EMAIL` hoặc `VITE_MEMBER_EMAIL` thì app báo "Chưa cấu
hình" và không đăng nhập được.

Tùy chọn `VITE_GOOGLE_CLIENT_ID` (từ v1.3.0): bật nút **Sao lưu lên Google
Drive** cho Admin. Không đặt thì app vẫn có nút **Tải file sao lưu về máy**.
Cách tạo xem mục "Sao lưu lên Google Drive" ở cuối README.

`VITE_KHUNG_IN_CO_SAN_CHU=1`: ảnh khung in kèm theo
(`public/images/print-frame.webp`) đã in sẵn chữ "GIA PHẢ DÒNG TỘC" và hai
câu đối, nên phải đặt `1` để app không vẽ thêm tiêu đề và câu đối đè lên.
Thiếu biến này thì bản in bị chữ chồng chữ. Chỉ để trống khi bạn đổi sang
ảnh khung trơn không chữ (khi đó app tự vẽ tiêu đề "Gia phả họ …" và câu
đối lấy từ phần cài đặt của Admin).

### 6. Chạy thử và deploy Vercel

```bash
npm install
npm run dev      # xem thử trên máy
npm run build    # bản triển khai
```

Deploy lên Vercel: import thư mục này thành project mới, đặt năm biến môi
trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ADMIN_EMAIL`,
`VITE_MEMBER_EMAIL`, `VITE_KHUNG_IN_CO_SAN_CHU` (giá trị `1`) ở mục
Environment Variables (Production), rồi Deploy. Vercel không đọc file
`.env.example`, nên biến nào cũng phải tự gõ vào Vercel.
Muốn Admin đổi mật khẩu ngay trong app và keep-alive chạy bằng khóa server
thì đặt thêm hai biến phía server `SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` (không tiền tố `VITE_`). Trước khi deploy
project nào cũng phải đặt `VITE_ADMIN_EMAIL`/`VITE_MEMBER_EMAIL` đúng email
tài khoản đang có trong Supabase Auth của project đó.

Supabase gói Free chỉ chạy 2 project cùng lúc và tự tạm dừng project sau
khoảng 7 ngày ít hoạt động (bấm Resume trong vòng 1 năm thì trở lại nguyên
trạng; quá hạn phải tải bản sao lưu dựng project mới). Gói Free cũng không
có sao lưu tự động hằng ngày: Admin cần tự xuất/sao lưu dữ liệu mỗi tháng
1 lần, giữ 3 bản gần nhất trên Drive hoặc máy tính. App có sẵn lịch
keep-alive chạy hằng ngày `/api/keep-alive` (khai báo trong `vercel.json`)
đọc nhẹ database để giữ project hoạt động, không phụ thuộc nhắc giỗ hay
email; deploy đúng hướng dẫn trên Vercel thì lịch này tự chạy, người dùng
không phải tự vào app để giữ hoạt động. Lịch này dùng các biến Supabase ở
trên, không cần cấu hình thêm; nếu đặt `SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` thì nó dùng khóa server. Nhắc giỗ qua email là tùy chọn: đặt
thêm biến phía server `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`RESEND_API_KEY`, `REMINDER_FROM_EMAIL`, `CRON_SECRET` trên Vercel
(tuyệt đối không tiền tố `VITE_`, không đưa vào code/repo). `CRON_SECRET`
là bắt buộc cho nhắc giỗ: một chuỗi ngẫu nhiên dài tự đặt (ví dụ 32 ký tự),
Vercel Cron tự gửi kèm khi gọi. Thiếu biến này thì nhắc giỗ không chạy, để
người lạ không gọi được link gửi email.

### 7. Nạp dữ liệu mẫu, rồi nhập họ của bạn

- Đăng nhập Admin, dùng nút nạp dữ liệu mẫu để xem thử họ "Mẫu"
  (`data/gia-pha-mau.csv`, 23 cột).
- Khi dùng thật: xóa dữ liệu mẫu, chuẩn bị file CSV của dòng họ bạn theo
  đúng 23 cột của file mẫu, kiểm tra bằng
  `node scripts/validate-csv.mjs <file.csv>`, rồi đăng nhập Admin và nhập
  qua giao diện (có màn hình So sánh trước khi lưu).
- Ảnh khung in kèm theo đã có sẵn chữ "GIA PHẢ DÒNG TỘC" và câu đối (xem
  biến `VITE_KHUNG_IN_CO_SAN_CHU` ở bước 5). Muốn dùng ảnh riêng của dòng họ
  thì thay trong `public/images/`, `public/icon-192.png`, `public/icon-512.png`;
  ảnh khung mới không có chữ thì để trống biến đó và Redeploy.

## Đăng nhập

Hộp đăng nhập chỉ có ô mật khẩu và một nút **ĐĂNG NHẬP** duy nhất: gõ mật
khẩu Thành viên thì vào tư cách Thành viên, gõ mật khẩu Admin thì vào tư
cách Admin (quyền lấy từ vai trò trong phiên đăng nhập, không chọn nhầm
nút được). Khách chưa đăng nhập không xem được dữ liệu. Admin đổi được mật
khẩu cả Thành viên và Admin bằng nút "Đổi mật khẩu" trên thanh trên (chỉ
Admin thấy), bắt buộc xác nhận mật khẩu Admin hiện tại; mật khẩu Admin
không được trùng mật khẩu Thành viên. Quên mật khẩu Admin thì đặt lại trong
Supabase Dashboard (Authentication → Users).

Đăng nhập báo sai mật khẩu dù đã tạo tài khoản: kiểm tra 5 điểm — (1) đã
chạy SQL gán vai trò ở bước 4 chưa (chạy câu `select` kiểm lại, phải thấy
`admin` và `member`); (2) Vercel `VITE_ADMIN_EMAIL`/`VITE_MEMBER_EMAIL` phải
khớp đúng từng ký tự email trong Supabase Authentication → Users của cùng
project; (3) sửa env xong phải Redeploy trên Vercel mới có hiệu lực; (4) mật
khẩu gõ phải đúng mật khẩu đã đặt khi tạo user, không phải mật khẩu
Vercel/Supabase; (5) không nhầm project Supabase/Vercel. Giao diện Authentication → Users có thể khác ảnh hướng dẫn
theo bản Supabase, chỉ cần thấy đủ 2 email và vai trò `admin`/`member`.

## Cập nhật từ bản cũ

Đã cài bản trước thì không cần cài lại và không mất dữ liệu/xác nhận. **Không bấm Use this template** (chỉ dành họ cài lần đầu), cập nhật theo instruction giữ nguyên dữ liệu:
1. Sao lưu dữ liệu hiện tại trước khi cập nhật.
2. Lấy code mới vào đúng repo hiện có của họ mình (hoặc tải ZIP đè), giữ nguyên dữ liệu/custom/số đời đã nâng.
3. Trong SQL Editor chạy các migration còn thiếu theo đúng thứ tự số:
   `supabase/migrations/0001_nhap_lieu.sql` →
   `supabase/migrations/0002_xoa_anh.sql` →
   `supabase/migrations/0003_hien_thi_pha_do_file_in.sql` →
   `supabase/migrations/0004_sao_luu_khoi_phuc.sql` (từ v1.3.0).
   Cả bốn file đều chạy lại nhiều lần không lỗi, không xóa dữ liệu; đã chạy
   file nào rồi chạy lại vẫn an toàn. Không chắc mình đang ở bản nào thì cứ
   chạy đủ cả bốn theo thứ tự trên. Thiếu 0004 thì nút Sao lưu/Khôi phục báo
   "Database chưa có hàm sao lưu", phần khác của app vẫn chạy.
4. Đặt thêm biến server ở bước 6 nếu chưa có, rồi deploy lại và kiểm tra
   số người, số đã xác nhận còn nguyên.
5. Họ cài từ bản v1.0.0 đến v1.2.3 mà dùng ảnh khung in kèm theo: thêm biến
   `VITE_KHUNG_IN_CO_SAN_CHU` = `1` trên Vercel rồi Redeploy, bản in mới
   hết chữ chồng chữ. Không cần chạy SQL nào cho bước này.
6. Họ đang bật nhắc giỗ qua email (từ v1.2.4): kiểm trên Vercel đã có biến
   `CRON_SECRET` chưa; chưa có thì đặt một chuỗi ngẫu nhiên dài rồi Redeploy,
   nếu không nhắc giỗ sẽ dừng.
7. Từ v1.3.0: sau khi cập nhật, Admin bấm **Sao lưu** (mục "Vận hành và sao
   lưu") để có ngay một bản đầy đủ. Muốn có nút lên Drive thì thêm
   `VITE_GOOGLE_CLIENT_ID` rồi Redeploy (không bắt buộc).

**Cài mới từ đầu:** chỉ chạy `supabase/schema.sql` (đã gộp đủ 0001–0004),
không chạy thêm migration. **Bản cũ nâng cấp:** không chạy lại `schema.sql`,
chỉ chạy migration còn thiếu như bước 3. Từ nay migration mới đánh số liên
tục `0005_...`, `0006_...` và ghi vào `CHANGELOG.md`.

Bản mới bỏ nút Copy link chi trong bảng Tiến độ (nút copy link trong hồ sơ từng người vẫn còn). Trong Tiến độ xác nhận, chọn Tất cả/Đã/Chưa
rồi bấm Hiển thị danh sách của từng chi; danh sách hiện họ tên, năm sinh,
năm mất, ngày giỗ. Điền tên người xác nhận ở đầu bảng, bấm XÁC NHẬN màu cam
một chạm để chuyển Đã xác nhận xanh lá.

Nhà nhiều vợ: mở hồ sơ chồng, chọn một vợ rồi bấm lên/xuống; các vị trí còn
lại tự đánh số lại. Admin áp dụng ngay, Thành viên xếp xong gửi đề xuất.

Mỗi người có tích "Hiển thị trên phả đồ và file in", mặc định bật. Bỏ tích
thì người đó ẩn khỏi cả phả đồ online và bản in, chỉ còn trong chi tiết mối
quan hệ của chồng/con/cháu. Mục In ấn có Danh sách ẩn trên phả đồ và file in
để xem và mở hồ sơ tích lại.

Tài khoản Thành viên là tài khoản dùng chung cho cả họ, nên app không biết
chắc ai đang bấm: người có mật khẩu Thành viên có thể gõ tên người khác khi
xác nhận hay đề xuất sửa. Bù lại, mọi thay đổi đều ghi vào nhật ký (tên đã
gõ, thời gian, giá trị cũ và mới) và Admin hoàn tác được. Chỉ chia mật khẩu
Thành viên trong con cháu trong họ, và đổi mật khẩu khi nghi bị lộ.

Xuất ảnh in khổ 120×240 ra JPEG 9600×4800px chất lượng cao (khoảng
10MB), bấm tải ngay trên điện thoại được; máy yếu tự thử lại khổ nhỏ hơn
để vẫn tải được.

## Vận hành và sao lưu

- Keep-alive của Vercel tự chạy hằng ngày để giữ project Supabase hoạt
  động, với điều kiện app đã deploy đúng hướng dẫn và đủ biến môi trường.
- Supabase gói Free không sao lưu tự động hằng ngày. Từ v1.3.0 Admin sao
  lưu đầy đủ ngay trong app: đăng nhập Admin → **Xuất nhập file dữ liệu** →
  khung **Sao lưu đầy đủ (dữ liệu + ảnh)**:
  - **Sao lưu lên Google Drive** (khi có `VITE_GOOGLE_CLIENT_ID`): app tự tạo
    thư mục "Sao lưu gia phả" trong Drive của người bấm, tải file lên và
    kiểm mã sha256 trên Drive.
  - **Tải file sao lưu về máy**: luôn có; tự lưu file lên Drive.
  - Một bản sao lưu là 1 file `.zip`: toàn bộ người, nhật ký sửa, xác nhận,
    đề xuất chờ duyệt, ảnh, ký ức, cài đặt, kèm 1 file CSV theo mẫu Excel
    đơn giản để mở đọc bằng Excel. **Không chứa mật khẩu**, nhưng có email
    tài khoản, số điện thoại, địa chỉ cả họ: chỉ lưu chỗ riêng, không chia sẻ
    công khai. Không giải nén rồi nén lại, không sửa file bên trong.
- Nên sao lưu mỗi tuần 1 lần, ngay trước mỗi lần cập nhật app và sau đợt
  nhập liệu lớn. Giữ ít nhất 4 bản tuần gần nhất + 3 bản cuối tháng.
- **Khôi phục:** cùng khung đó → **Khôi phục từ bản sao lưu** → chọn nguyên
  file `.zip`. App kiểm file trước (sai một chữ là từ chối, không ghi gì).
  App đang có người thì phải gõ `GHI DE <số người hiện có>`, và app tự tải
  bản hiện tại về máy trước khi thay. Toàn bộ 9 bảng thay trong một lần:
  lỗi ở đâu là hủy hết, dữ liệu cũ giữ nguyên. Email nhận nhắc giỗ đang đặt
  ở app đích được giữ. Tài khoản đăng nhập không nằm trong file: khôi phục
  sang project mới thì tạo lại 2 tài khoản theo bước 4.
- Định kỳ thử khôi phục một bản sao lưu lên một project thử (không phải
  project thật) để chắc bản sao lưu dùng được.

### Sao lưu lên Google Drive (tùy chọn)

1. Vào https://console.cloud.google.com bằng tài khoản Google của Admin, tạo
   project mới (ví dụ `gia-pha-sao-luu`).
2. APIs & Services → Library → bật **Google Drive API**.
3. OAuth consent screen (Google Auth Platform): User type **External**, tên
   app, email hỗ trợ; Data access/Scopes thêm đúng một quyền
   `.../auth/drive.file`; Audience → **Publish app** (In production). Để ở
   Testing thì phải thêm email người bấm vào Test users và Google bắt đăng
   nhập lại sau 7 ngày.
4. Credentials → Create credentials → **OAuth client ID** → Web application →
   Authorized JavaScript origins: thêm đúng địa chỉ app, ví dụ
   `https://ten-app-cua-ho.vercel.app` (không có dấu `/` cuối). Không cần
   Redirect URI.
5. Chép **Client ID** (dạng `...apps.googleusercontent.com`) vào Vercel biến
   `VITE_GOOGLE_CLIENT_ID`, Redeploy. Không dán Client secret vào đâu cả.
6. Lần đầu bấm, Google có thể hiện "Google hasn't verified this app": đó là
   app của chính họ mình, bấm Advanced → tiếp tục. Quyền `drive.file` chỉ cho
   app thấy file do chính app tạo, không đọc được file khác trong Drive.
Đổi tên miền Vercel thì thêm tên miền mới vào bước 4, nếu không nút Drive báo
lỗi (nút tải về máy vẫn dùng được).

## Giấy phép

PolyForm Noncommercial License 1.0.0 — xem file `LICENSE`. Miễn phí cho
mục đích phi thương mại (dòng họ, gia đình, cộng đồng); không dùng để
kinh doanh, bán lại hay thu phí dịch vụ trên bản này. Đây là bản chia sẻ
miễn phí, không phải giấy phép nguồn mở chuẩn OSI.

Bản quyền © 2026 NGUYỄN VĂN HÁN - GIA TỘC HỌ NGUYỄN - Ô CÁCH

## Ủng hộ dự án

App này miễn phí và sẽ luôn miễn phí cho mọi dòng họ. Tác giả là một người đi làm bình thường, dành nhiều tối và cuối tuần để làm ra nó, tác giả chỉ mong con cháu đời sau giữ được cội nguồn.

Tác giả biết ai cũng có lúc khó khăn, chính tác giả cũng vậy. Nhưng tác giả tin cho đi rồi sẽ nhận lại, và gia phả là thứ dòng họ nào cũng nên có.

Nếu app giúp dòng họ anh chị đỡ được công sức, anh chị có thể mời tác giả một ly cà phê. Khoản nào, dù nhỏ, cũng là động lực để tác giả tiếp tục sửa lỗi, thêm tính năng và hỗ trợ các dòng họ khác.

<img src="docs/qr-ung-ho.jpg" alt="Mã QR ủng hộ dự án" width="240">

Vietcombank – 9973987261 – NGUYEN VAN HAN

Không ủng hộ cũng không sao cả. Anh chị dùng app, giới thiệu cho dòng họ khác và báo lỗi giúp tác giả, như vậy là quý lắm rồi. Tác giả xin cảm ơn anh chị.

## Hướng dẫn cài đặt giúp – gói 699k

Không rành công nghệ mà muốn có người hướng dẫn cài đặt giúp và hướng dẫn
trưởng họ sử dụng? Gói hướng dẫn cài đặt giúp: 699.000đ (chỉ gồm cài đặt;
nhập liệu phả giấy tính riêng theo số người). Đăng ký tại form [Đăng ký cài đặt Gia phả dòng họ](https://forms.gle/jDpmctYAKMNSrrJ28).

Nếu thấy hữu ích, hãy bấm Star cho repo.


## Đánh đổi mật khẩu chung

App dùng 1 mật khẩu Admin và 1 mật khẩu Thành viên cho cả họ để người lớn tuổi dễ dùng. Đổi lại, không phân biệt được từng người đăng nhập; chỉ phát mật khẩu Thành viên trong họ, đổi mật khẩu khi lộ, và Admin chỉ giao cho người phụ trách gia phả.
