# Migration database

Quy ước: file đánh số liên tục `0001_...`, `0002_...`, chạy theo thứ tự số
tăng dần trong Supabase SQL Editor. Mỗi file chạy lại nhiều lần không lỗi,
không xóa dữ liệu.

| Thứ tự | File | Nội dung |
|---|---|---|
| 0001 | `0001_nhap_lieu.sql` | Biệt danh, nơi an táng, link bản đồ, ảnh mộ |
| 0002 | `0002_xoa_anh.sql` | Đề xuất xóa ảnh chờ Admin duyệt |
| 0003 | `0003_hien_thi_pha_do_file_in.sql` | Cột hiển thị phả đồ/file in |
| 0004 | `0004_sao_luu_khoi_phuc.sql` | Hàm Sao lưu 1 chạm + Khôi phục (chỉ Admin, v1.3.0) |

- **Cài mới:** chỉ chạy `supabase/schema.sql`, không chạy migration.
- **Nâng cấp bản cũ:** sao lưu trước, chạy migration còn thiếu theo thứ tự.
  Không chắc đã chạy file nào thì chạy đủ 0001 → 0002 → 0003 → 0004.
- Migration mới tiếp theo là `0005_...`; không sửa, không đổi tên file cũ.
