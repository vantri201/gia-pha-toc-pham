// Lệnh 042 (v1.3.0, 23/12/2026): Sao lưu 1 chạm + Khôi phục.
// Một bản sao lưu = 1 file zip, cùng định dạng với script sao lưu của MU HDT
// (lệnh 041), nên script và nút trong app khôi phục được file của nhau:
//   sao-luu-<ref>-<ngày>.json    9 bảng + email/vai trò tài khoản (KHÔNG mật khẩu) + số kiểm
//   kiem-<ref>-<ngày>.json       số dòng + md5 từng bảng, danh sách ảnh
//   sha256.txt                   sha256 của file JSON (kiểm bằng sha256sum -c)
//   anh/<đường dẫn>              toàn bộ kho ảnh gia-pha-media
//   anh/danh-sach-anh.tsv        đường dẫn, byte, sha256, loại của từng ảnh
//   gia-pha-<ngày>.csv           danh sách người theo mẫu Excel đơn giản 17 cột (mở bằng Excel,
//                                nhập lại được bằng nút "Nhập file Excel đã điền")
//   DOC-TRUOC.txt                giải thích cho người mở file
// Dữ liệu lấy bằng hàm database sao_luu_du_lieu() (migration 0004, chỉ Admin),
// khôi phục bằng khoi_phuc_du_lieu() (một giao dịch, sai là hủy hết).
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Member } from '../types/genealogy';
import { BRANCH_HEADERS, branchRowValues, collectAllMembers } from './excelBranchExport';

export const KHO_ANH = 'gia-pha-media';
export const DANH_SACH_ANH = 'danh-sach-anh.tsv';
export const BANG = ['members', 'pending_requests', 'app_settings', 'print_editions', 'member_media',
  'member_stories', 'member_changes', 'member_confirmations', 'exports'] as const;
export type TenBang = (typeof BANG)[number];

export interface KiemBang { so_dong: number; md5: string }
export interface BanSaoLuu {
  loai: 'sao-luu-gia-pha';
  phien_ban: number;
  luc: string;
  nguon?: string;
  kiem: { bang: Record<TenBang, KiemBang>; anh: { ten: string; byte: number | null }[]; tai_khoan: Record<string, number> };
  tai_khoan: { email: string; vai_tro: string | null }[];
  du_lieu: Record<TenBang, Record<string, unknown>[]>;
}
export interface AnhTrongGoi { path: string; bytes: Uint8Array; mime: string }
/** Lỗi PostgREST khi database chưa chạy migration 0004. */
const THIEU_HAM = /Could not find the function|schema cache|function public\.(sao_luu|khoi_phuc)_du_lieu[^\n]* does not exist/i;
export type TienDo = (viec: string, xong?: number, tong?: number) => void;

/** Ref project Supabase lấy từ URL: https://<ref>.supabase.co → <ref>. */
export function refTuUrl(url: string): string {
  try {
    return new URL(url).hostname.split('.')[0] || 'gia-pha';
  } catch {
    return 'gia-pha';
  }
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? strToU8(data) : data;
  const buf = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Lỗi cấu trúc file sao lưu (không cần mạng). Rỗng = đạt. */
export function kiemBanSaoLuu(b: unknown): string[] {
  const x = b as Partial<BanSaoLuu> | null;
  if (!x || x.loai !== 'sao-luu-gia-pha') return ['File không phải bản sao lưu gia phả.'];
  const loi: string[] = [];
  for (const t of BANG) {
    const n = x.du_lieu?.[t]?.length;
    const want = x.kiem?.bang?.[t]?.so_dong;
    if (n === undefined || Number(n) !== Number(want)) loi.push(`Bảng ${t}: file có ${n ?? 0} dòng, lúc sao lưu đếm ${want ?? '?'}.`);
  }
  return loi;
}

function csvCell(v: string | number): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV theo mẫu Excel đơn giản 17 cột (có BOM để Excel đọc đúng tiếng Việt). */
export function taoCsvMauDonGian(members: Member[]): string {
  const sel = collectAllMembers(members);
  const inBranch = new Map(sel.members.map((m) => [m.id, m]));
  const lines = [BRANCH_HEADERS.map((h) => csvCell(h)).join(',')];
  for (const m of sel.members) lines.push(branchRowValues(m, inBranch).map(csvCell).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function ngayGio(d: Date): { ngay: string; gio: string } {
  const p = (n: number) => String(n).padStart(2, '0');
  return { ngay: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, gio: `${p(d.getHours())}${p(d.getMinutes())}` };
}

function docTruoc(b: BanSaoLuu, tenJson: string, tenCsv: string, soAnh: number): string {
  return [
    'BẢN SAO LƯU APP GIA PHẢ',
    `Lấy lúc (giờ quốc tế UTC): ${b.luc}`,
    `Nguồn: ${b.nguon ?? ''}`,
    `Số người: ${b.kiem.bang.members.so_dong}. Ảnh: ${soAnh} file.`,
    '',
    'Trong file nén này:',
    `- ${tenJson}: toàn bộ dữ liệu app (người, nhật ký sửa, xác nhận, đề xuất chờ duyệt, ảnh, ký ức, cài đặt).`,
    '  Đây là file dùng để KHÔI PHỤC. Không sửa file này: sửa một chữ là app từ chối khôi phục.',
    `- ${tenCsv}: danh sách người mở bằng Excel để đọc. Là bản phụ: chỉ có khung gia phả,`,
    '  không có xác nhận, nhật ký, đề xuất, ảnh. Nhập lại được bằng nút "Nhập file Excel đã điền".',
    '- anh/: toàn bộ ảnh trong kho, anh/danh-sach-anh.tsv ghi cỡ và mã kiểm từng ảnh.',
    '- kiem-...json, sha256.txt: số kiểm để biết file còn nguyên vẹn.',
    '',
    'File KHÔNG chứa mật khẩu. Có email tài khoản đăng nhập, số điện thoại, địa chỉ của cả họ:',
    'chỉ lưu ở chỗ riêng (Drive của Admin), không gửi lên nhóm chat, không chia sẻ công khai.',
    '',
    'Khôi phục: đăng nhập Admin → Xuất nhập file dữ liệu → Khôi phục từ bản sao lưu → chọn nguyên file .zip này.',
  ].join('\r\n');
}

export interface KetQuaSaoLuu { bytes: Uint8Array; ten: string; sha256: string; soNguoi: number; soAnh: number; b: BanSaoLuu }

/** Tạo gói sao lưu đầy đủ. Ảnh tải lỗi hay thiếu thì báo lỗi, không ra file thiếu. */
export async function taoGoiSaoLuu(sb: SupabaseClient, nguon: string, tienDo: TienDo = () => {}): Promise<KetQuaSaoLuu> {
  tienDo('Đang lấy dữ liệu');
  const { data, error } = await sb.rpc('sao_luu_du_lieu');
  if (error) {
    if (/Chi Admin/i.test(error.message)) throw new Error('Chỉ tài khoản Admin được sao lưu.');
    if (THIEU_HAM.test(error.message)) {
      throw new Error('Database chưa có hàm sao lưu: Admin cần chạy file supabase/migrations/0004_sao_luu_khoi_phuc.sql (xem README).');
    }
    throw new Error(`Không lấy được dữ liệu: ${error.message}`);
  }
  const b = { ...(data as BanSaoLuu), nguon };
  const loi = kiemBanSaoLuu(b);
  if (loi.length) throw new Error(loi.join(' '));

  const anh: AnhTrongGoi[] = [];
  const loiAnh: string[] = [];
  const ds = b.kiem.anh ?? [];
  for (let i = 0; i < ds.length; i++) {
    tienDo('Đang tải ảnh', i, ds.length);
    const f = ds[i];
    const { data: blob, error: e } = await sb.storage.from(KHO_ANH).download(f.ten);
    if (e || !blob) { loiAnh.push(`${f.ten}: ${e?.message ?? 'không tải được'}`); continue; }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (f.byte != null && Number(f.byte) !== bytes.length) { loiAnh.push(`${f.ten}: cỡ ${bytes.length}, kho ghi ${f.byte}`); continue; }
    anh.push({ path: f.ten, bytes, mime: blob.type || '' });
  }
  if (loiAnh.length) throw new Error(`Tải ảnh lỗi ${loiAnh.length}/${ds.length} file, bản sao lưu chưa đạt: ${loiAnh.slice(0, 3).join('; ')}`);

  tienDo('Đang đóng gói');
  const { ngay, gio } = ngayGio(new Date());
  const ngayUtc = String(b.luc).slice(0, 10);
  const tenJson = `sao-luu-${nguon}-${ngayUtc}.json`;
  const tenCsv = `gia-pha-${ngay}.csv`;
  const json = JSON.stringify(b);
  const files: Zippable = {
    [tenJson]: [strToU8(json), { level: 6 }],
    [`kiem-${nguon}-${ngayUtc}.json`]: [strToU8(JSON.stringify(b.kiem, null, 1)), { level: 6 }],
    'sha256.txt': [strToU8(`${await sha256Hex(json)}  ${tenJson}\n`), { level: 0 }],
    [tenCsv]: [strToU8(taoCsvMauDonGian(b.du_lieu.members as unknown as Member[])), { level: 6 }],
    'DOC-TRUOC.txt': [strToU8(docTruoc(b, tenJson, tenCsv, anh.length)), { level: 6 }],
  };
  const tsv = ['duong_dan\tbyte\tsha256\tloai'];
  for (const a of anh) {
    files[`anh/${a.path}`] = [a.bytes, { level: 0 }];
    tsv.push(`${a.path}\t${a.bytes.length}\t${await sha256Hex(a.bytes)}\t${a.mime}`);
  }
  files[`anh/${DANH_SACH_ANH}`] = [strToU8(tsv.join('\n') + '\n'), { level: 6 }];
  const bytes = zipSync(files);
  return {
    bytes,
    ten: `sao-luu-gia-pha-${nguon}-${ngay}-${gio}.zip`,
    sha256: await sha256Hex(bytes),
    soNguoi: b.kiem.bang.members.so_dong,
    soAnh: anh.length,
    b,
  };
}

export interface GoiDaDoc { b: BanSaoLuu; anh: AnhTrongGoi[]; tenJson: string; coAnh: boolean }

/** Đọc + kiểm toàn bộ gói (zip của app/script, hoặc file .json trần của script cũ). Lỗi bất kỳ là ném. */
export async function docGoiSaoLuu(tenFile: string, bytes: Uint8Array): Promise<GoiDaDoc> {
  if (/\.json$/i.test(tenFile)) {
    let b: BanSaoLuu;
    try { b = JSON.parse(strFromU8(bytes)); } catch { throw new Error('File JSON hỏng, không đọc được.'); }
    const loi = kiemBanSaoLuu(b);
    if (loi.length) throw new Error(loi.join(' '));
    return { b, anh: [], tenJson: tenFile, coAnh: false };
  }
  let z: Record<string, Uint8Array>;
  try { z = unzipSync(bytes); } catch { throw new Error('File nén hỏng hoặc không phải file .zip sao lưu.'); }
  // Chấp nhận gói có một thư mục bọc ngoài (nén cả thư mục như quy trình MU).
  const tenJson = Object.keys(z).find((k) => /(^|\/)sao-luu-[^/]+\.json$/.test(k));
  if (!tenJson) throw new Error('Trong file nén không có file sao-luu-....json.');
  const goc = tenJson.slice(0, tenJson.lastIndexOf('/') + 1);
  const text = strFromU8(z[tenJson]);
  const shaFile = z[`${goc}sha256.txt`];
  if (shaFile) {
    const want = strFromU8(shaFile).trim().split(/\s+/)[0];
    if (want !== (await sha256Hex(z[tenJson]))) throw new Error('Mã kiểm sha256 của file dữ liệu không khớp: file đã bị sửa hoặc hỏng.');
  }
  let b: BanSaoLuu;
  try { b = JSON.parse(text); } catch { throw new Error('File dữ liệu trong gói hỏng, không đọc được.'); }
  const loi = kiemBanSaoLuu(b);
  if (loi.length) throw new Error(loi.join(' '));

  const anh: AnhTrongGoi[] = [];
  const dsFile = z[`${goc}anh/${DANH_SACH_ANH}`];
  if (dsFile) {
    const sai: string[] = [];
    for (const line of strFromU8(dsFile).trim().split('\n').slice(1)) {
      if (!line.trim()) continue;
      const [path, byte, hash, mime] = line.split('\t');
      const f = z[`${goc}anh/${path}`];
      if (!f) { sai.push(`thiếu ${path}`); continue; }
      if (f.length !== Number(byte) || (await sha256Hex(f)) !== hash) { sai.push(`sai ${path}`); continue; }
      anh.push({ path, bytes: f, mime: mime || '' });
    }
    if (sai.length) throw new Error(`Ảnh trong gói hỏng ${sai.length} file: ${sai.slice(0, 3).join(', ')}.`);
  }
  return { b, anh, tenJson, coAnh: Boolean(dsFile) };
}

export interface KetQuaKhoiPhuc { soDong: Record<string, number>; ghiDe: number; anhDay: number; anhLoi: string[] }

/** Số người hiện có ở project đang đăng nhập (để hiện câu xác nhận GHI DE n). */
export async function demNguoiHienCo(sb: SupabaseClient): Promise<number> {
  const { count, error } = await sb.from('members').select('id', { count: 'exact', head: true });
  if (error) throw new Error(`Không đếm được số người hiện có: ${error.message}`);
  return count ?? 0;
}

/** Khôi phục: 9 bảng trong 1 giao dịch ở database (sai là hủy, dữ liệu cũ giữ nguyên), rồi đẩy ảnh. */
export async function khoiPhucGoi(sb: SupabaseClient, goi: GoiDaDoc, xacNhan: string, tienDo: TienDo = () => {}): Promise<KetQuaKhoiPhuc> {
  tienDo('Đang khôi phục dữ liệu');
  const { data, error } = await sb.rpc('khoi_phuc_du_lieu', { p: goi.b, p_xac_nhan: xacNhan });
  if (error) {
    if (THIEU_HAM.test(error.message) && !/Chua go|File hong|Bang|Chi Admin/.test(error.message)) {
      throw new Error('Database chưa có hàm khôi phục: Admin cần chạy file supabase/migrations/0004_sao_luu_khoi_phuc.sql (xem README).');
    }
    throw new Error(`Khôi phục bị hủy, dữ liệu giữ nguyên như trước. Lý do: ${dichLoi(error.message)}`);
  }
  const kq = data as { so_dong: Record<string, number>; ghi_de: number };
  const anhLoi: string[] = [];
  let anhDay = 0;
  for (let i = 0; i < goi.anh.length; i++) {
    tienDo('Đang đẩy ảnh', i, goi.anh.length);
    const a = goi.anh[i];
    const { error: e } = await sb.storage.from(KHO_ANH).upload(a.path, a.bytes, {
      upsert: true, contentType: a.mime || undefined, cacheControl: '31536000',
    });
    if (e) anhLoi.push(`${a.path}: ${e.message}`); else anhDay++;
  }
  return { soDong: kq.so_dong, ghiDe: kq.ghi_de, anhDay, anhLoi };
}

/** Câu lỗi từ database (không dấu) sang tiếng Việt dễ hiểu. */
export function dichLoi(msg: string): string {
  const m = /phai go GHI DE (\d+)/.exec(msg);
  if (m) return `chưa gõ đúng câu xác nhận "GHI DE ${m[1]}".`;
  if (/sai so kiem md5|khong du dong|khong phai ban sao luu|noi dung khac file/i.test(msg)) return 'file sao lưu hỏng hoặc đã bị sửa.';
  if (/Chi Admin/i.test(msg)) return 'chỉ tài khoản Admin được khôi phục.';
  return msg;
}

/** Tải một mảng byte về máy dưới tên cho trước. */
export function taiVeMay(bytes: Uint8Array, ten: string, mime = 'application/zip'): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = ten;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
