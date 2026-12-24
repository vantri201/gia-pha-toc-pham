# Nhật ký cập nhật

## v1.3.1 — 23/12/2026
- Cụ Tổ đời 1 hiện "Cụ Tổ", vợ hiện "Vợ Cụ Tổ", không còn "Con thứ 1".
- Thống kê có hàng Tổng/Đã mất/Còn sống; thống kê, xác nhận và số đầu trang chỉ tính người hiển thị.
- Chỉ đổi cách hiển thị, **không có migration, không đổi dữ liệu**.
- Nâng cấp từ v1.3.0: chỉ lấy code mới, Redeploy.

## v1.3.0 — 23/12/2026 (bản cập nhật lớn: Sao lưu 1 chạm + Khôi phục)
- Khung mới **Sao lưu đầy đủ (dữ liệu + ảnh)** trong Xuất nhập file dữ liệu (chỉ Admin):
  - **Sao lưu lên Google Drive**: app tự tạo thư mục "Sao lưu gia phả" trong Drive người bấm, tải file lên, kiểm mã sha256 trên Drive. Chỉ xin quyền `drive.file` (app chỉ thấy file do chính app tạo). Cần biến tùy chọn `VITE_GOOGLE_CLIENT_ID`.
  - **Tải file sao lưu về máy**: luôn có, dùng khi chưa có khóa Google hoặc đăng nhập Google lỗi.
  - Mỗi bản là 1 file `.zip`: 9 bảng dữ liệu (người, nhật ký sửa, xác nhận, đề xuất chờ duyệt, ảnh/ký ức, cài đặt, ấn bản in, lần xuất), toàn bộ ảnh trong kho, 1 file CSV theo mẫu Excel đơn giản (mở bằng Excel, nhập lại được), số kiểm. **Không chứa mật khẩu** (bỏ hẳn cột mật khẩu chữ cũ nếu còn).
  - **Khôi phục từ bản sao lưu**: kiểm file trước (sửa một chữ là từ chối), app đang có người thì phải gõ `GHI DE <số người>` và app tự tải bản hiện tại về máy trước khi thay; thay 9 bảng trong một lần, lỗi là hủy hết, dữ liệu cũ giữ nguyên; giữ email nhắc giỗ của app đích; đẩy lại ảnh.
  - Cùng định dạng với script sao lưu của người quản trị (lệnh 041/042), nên hai bên khôi phục được file của nhau.
- Migration mới `supabase/migrations/0004_sao_luu_khoi_phuc.sql` (chỉ thêm 2 hàm, không đổi dữ liệu). `schema.sql` đã gộp sẵn cho cài mới.
- Nâng cấp từ v1.2.4: **sao lưu trước** (bằng cách cũ), lấy code mới, chạy `0004_sao_luu_khoi_phuc.sql` trong SQL Editor, deploy lại. Không chạy 0004 thì nút Sao lưu/Khôi phục báo "Database chưa có hàm sao lưu", phần khác vẫn chạy. Muốn nút Drive thì thêm `VITE_GOOGLE_CLIENT_ID` (README mục "Sao lưu lên Google Drive") rồi Redeploy.

## v1.2.4 — 21/12/2026
- Bảo mật nhắc giỗ: `/api/remind-gio` bắt buộc biến `CRON_SECRET`. Thiếu biến thì link từ chối, không đọc dữ liệu, không gửi email. Phản hồi không còn trả email người nhận.
- Nâng cấp từ v1.2.3: không migration, không đổi dữ liệu. Họ bật nhắc giỗ qua email phải có `CRON_SECRET` trên Vercel (chưa có thì đặt chuỗi ngẫu nhiên dài) rồi Redeploy, nếu không nhắc giỗ sẽ dừng. Họ không dùng nhắc giỗ email không phải làm gì.

## Tài liệu 21/12/2026 (không đổi code, không migration)
- README bước 4: thêm 2 dòng SQL bắt buộc gán vai trò `admin`/`member` và câu kiểm lại; nhắc tích Auto Confirm User. Thiếu bước này thì gõ đúng mật khẩu vẫn báo sai.
- README bước 5–6: thêm biến `VITE_KHUNG_IN_CO_SAN_CHU=1` cho Vercel vì ảnh khung in kèm theo đã có sẵn chữ; thiếu biến thì bản in chữ chồng chữ.
- Họ đã cài v1.0.0–v1.2.3: thêm biến đó trên Vercel rồi Redeploy; không cần chạy SQL.

## v1.2.3 — 19/12/2026
- Màn cover đỏ tươi ánh vàng kim: 100 câu châm ngôn đạo hiếu thư pháp đen đổi mỗi lần mở, tiêu đề 2 dòng như chiếu thư chữ vàng kim viền đen, nút Vào xem gia phả.
- Lịch giỗ đồng bộ điện thoại chọn theo từng người; giỗ sắp tới giữ banner bên trong app.
- Xuất Excel theo chi chọn người đầu chi, xuất tổng đủ người kể cả chi chưa nối; chống file trống.
- Sửa Excel Repairs: thứ tự XML đúng chuẩn Microsoft Excel, mở thẳng sheet dữ liệu.
- Nâng cấp từ v1.2.2: sao lưu trước, không migration mới, deploy lại, dữ liệu/xác nhận/custom giữ nguyên.

## v1.2.2 — 19/12/2026
- Giới tính tự nhảy theo Vai trò và khóa xanh trong Excel/Bảng Excel nhanh: Cụ Tổ/Con trai Nam, Con gái/Vợ/Con dâu Nữ.
- Cột Kiểm tra tự báo trùng thứ tự vợ/con, ID bố/mẹ/chồng sai giới tính/vai trò/đời, khai bố/chồng sau con/vợ, năm mất trước năm sinh, năm tương lai, ngày giỗ âm sai.
- Hướng dẫn khai theo từng nhà chồng → vợ → con; app tự sắp con theo mẹ rồi theo tuổi.
- Dòng trống file mẫu bổ sung công thức Đời tự nhảy.

# Nhật ký cập nhật

## v1.2.1 — 19/12/2026
- Excel chống nhầm theo Vai trò: chọn Cụ Tổ/Vợ/Con trai/Con gái/Con dâu chưa rõ chồng thì ô ID bố/mẹ/chồng không thuộc vai trò tự đỏ và khóa, không bấm chọn/gán được; ô thuộc vai trò mở vàng. Áp dụng file xuất Excel, Bảng Excel nhanh và tab Huong_dan.
- Nâng cấp từ v1.2.0: sao lưu trước, không migration mới, deploy lại, dữ liệu/xác nhận/custom giữ nguyên.

## v1.2.0 — 19/12/2026
- Nối chi đơn giản: đầu chi chưa nối, chọn bố/mẹ, xem trước, hoàn tác, cảnh báo trùng; người xác nhận ngay trong panel nối.
- Nhập Excel mẫu vàng/xanh (Đời bắt đầu nhánh), xuất Excel theo chi/đời và tổng gia phả; màn Xuất nhập file dữ liệu gọn, Excel trên 5MB lưu CSV.
- Xếp con mẹ cả bên trái, mẹ thứ bên phải (online + bản in).
- Màu ô tích hiển thị cam/X → xanh lá/V.
- Chống nhầm quan hệ: vợ/con dâu để trống Bố/Mẹ, con trai/con gái để trống Chồng, Cụ Tổ để trống cả ba; Bảng Excel nhanh khóa trống, công thức Kiểm tra và nhập Excel báo/bỏ qua ô điền nhầm.
- Nâng cấp từ v1.1.0: sao lưu trước, không migration mới, deploy lại, dữ liệu/xác nhận giữ nguyên.

## v1.1.0 — 17/12/2026
- Xếp thứ tự vợ lên/xuống, tự đánh số lại.
- Bỏ tích hiển thị: ẩn cả phả đồ online và bản in, chỉ còn chi tiết quan hệ; danh sách ẩn trong In ấn.
- Tiến độ xác nhận: Hiển thị danh sách Tất cả/Đã/Chưa, XÁC NHẬN một chạm; bỏ Copy link chi.
- Nâng cấp từ v1.0: sao lưu trước, chạy migration còn thiếu theo thứ tự `0001` → `0002` → `0003` trong `supabase/migrations/` (chạy lại không lỗi), deploy lại, dữ liệu/xác nhận giữ nguyên.

## v1.0.0 — 16/12/2026
- Bản chia sẻ đầu tiên: phả đồ online, bản in 120x240, xác nhận họ hàng, Auth Admin/Thành viên.
