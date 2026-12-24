// Lệnh 042: gói sao lưu 1 chạm (zip) + đọc/kiểm gói + CSV mẫu đơn giản nhập lại được.
// Test thuần, Supabase giả (rpc + storage). Hàm database thật thử riêng trên Postgres cục bộ.
import { readFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { parseMembersCsv, parseCSV } from '../src/utils/csv';
import { parseGiaPhaRows } from '../src/utils/excelImport';
import {
  BANG, docGoiSaoLuu, khoiPhucGoi, kiemBanSaoLuu, refTuUrl, sha256Hex, taoCsvMauDonGian, taoGoiSaoLuu,
  type BanSaoLuu,
} from '../src/utils/saoLuu';

let failed = 0;
let passed = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) passed += 1;
  else { failed += 1; console.error(`KHÔNG ĐẠT: ${name} ${extra}`); }
}
async function throws(name: string, f: () => Promise<unknown>, re: RegExp) {
  try { await f(); check(name, false, '(không báo lỗi)'); } catch (e) { check(name, re.test((e as Error).message), (e as Error).message); }
}

const members = parseMembersCsv(readFileSync('data/gia-pha-mau.csv', 'utf8'));
const du_lieu = Object.fromEntries(BANG.map((t) => [t, [] as Record<string, unknown>[]])) as BanSaoLuu['du_lieu'];
du_lieu.members = members as unknown as Record<string, unknown>[];
du_lieu.member_changes = [{ id: 'c1', member_id: 'D1_001', field: 'ho_ten', old_value: 'A', new_value: 'B' }];
du_lieu.app_settings = [{ id: 'default', ten_ho: 'HỌ MẪU', reminder_email: 'x@example.com' }];
const ban: BanSaoLuu = {
  loai: 'sao-luu-gia-pha', phien_ban: 2, luc: '2026-12-23T04:00:00+00:00',
  kiem: {
    bang: Object.fromEntries(BANG.map((t) => [t, { so_dong: du_lieu[t].length, md5: 'x' }])) as BanSaoLuu['kiem']['bang'],
    anh: [{ ten: 'avatars/a.jpg', byte: 5 }, { ten: 'mo/D1_001-1.jpg', byte: 3 }],
    tai_khoan: { admin: 1, member: 1 },
  },
  tai_khoan: [{ email: 'admin@example.com', vai_tro: 'admin' }],
  du_lieu,
};
const kho: Record<string, Uint8Array> = { 'avatars/a.jpg': new Uint8Array([1, 2, 3, 4, 5]), 'mo/D1_001-1.jpg': new Uint8Array([9, 8, 7]) };
const daDay: string[] = [];
let rpcGoi: { ten: string; args: unknown } | null = null;
function fake(opts: { thieuAnh?: boolean; rpcLoi?: string } = {}) {
  return {
    rpc: async (ten: string, args?: unknown) => {
      rpcGoi = { ten, args };
      if (opts.rpcLoi) return { data: null, error: { message: opts.rpcLoi } };
      if (ten === 'sao_luu_du_lieu') return { data: JSON.parse(JSON.stringify(ban)), error: null };
      return { data: { so_dong: { members: members.length, member_changes: 1 }, ghi_de: 0 }, error: null };
    },
    storage: {
      from: () => ({
        download: async (p: string) => (opts.thieuAnh && p.startsWith('mo/') ? { data: null, error: { message: 'Object not found' } }
          : { data: new Blob([kho[p] as BlobPart], { type: 'image/jpeg' }), error: null }),
        upload: async (p: string) => { daDay.push(p); return { error: null }; },
      }),
    },
  } as never;
}

check('ref từ URL', refTuUrl('https://ewtdkfcigkggvzezvjng.supabase.co') === 'ewtdkfcigkggvzezvjng');
check('kiểm cấu trúc đạt', kiemBanSaoLuu(ban).length === 0);
check('kiểm cấu trúc: thiếu dòng', kiemBanSaoLuu({ ...ban, du_lieu: { ...du_lieu, members: du_lieu.members.slice(1) } }).length === 1);

// 1. Tạo gói
const kq = await taoGoiSaoLuu(fake(), 'nguonthu');
const z = unzipSync(kq.bytes);
const ten = Object.keys(z);
check('tên zip', /^sao-luu-gia-pha-nguonthu-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(kq.ten), kq.ten);
check('có JSON dữ liệu', ten.includes('sao-luu-nguonthu-2026-12-23.json'));
check('có file kiểm, sha256, CSV, DOC-TRUOC', ['kiem-nguonthu-2026-12-23.json', 'sha256.txt', 'DOC-TRUOC.txt'].every((t) => ten.includes(t)) && ten.some((t) => /^gia-pha-.*\.csv$/.test(t)));
check('có 2 ảnh + danh sách', ten.includes('anh/avatars/a.jpg') && ten.includes('anh/mo/D1_001-1.jpg') && ten.includes('anh/danh-sach-anh.tsv'));
check('sha256.txt đúng định dạng sha256sum', strFromU8(z['sha256.txt']) === `${await sha256Hex(z['sao-luu-nguonthu-2026-12-23.json'])}  sao-luu-nguonthu-2026-12-23.json\n`);
check('JSON ghi nguồn', JSON.parse(strFromU8(z['sao-luu-nguonthu-2026-12-23.json'])).nguon === 'nguonthu');
check('số người, số ảnh', kq.soNguoi === members.length && kq.soAnh === 2);
check('sha zip', kq.sha256 === (await sha256Hex(kq.bytes)));
check('gói không có chữ mật khẩu', !/mat_khau|password/i.test(strFromU8(z['sao-luu-nguonthu-2026-12-23.json'])));

// 2. CSV mở Excel + nhập lại bằng luồng Nhập file Excel đã điền
const csvTen = ten.find((t) => t.endsWith('.csv'))!;
const csv = strFromU8(z[csvTen]);
check('CSV có BOM (Excel đọc đúng tiếng Việt)', z[csvTen][0] === 0xef && z[csvTen][1] === 0xbb && z[csvTen][2] === 0xbf);
const nhap = parseGiaPhaRows(parseCSV(csv.replace(/^\uFEFF/, '')), []);
check('CSV nhập lại: không lỗi đỏ', nhap.errors.length === 0, JSON.stringify(nhap.errors.slice(0, 3)));
check('CSV nhập lại: đủ người', nhap.added.length === members.length, `${nhap.added.length}/${members.length}`);
const byId = new Map(members.map((m) => [m.id, m]));
const lech = nhap.added.filter((a) => {
  const m = byId.get(a.id);
  return !m || m.ho_ten !== a.ho_ten || m.doi !== a.doi || (m.id_bo || '') !== (a.id_bo || '') || (m.id_chong || '') !== (a.id_chong || '') || m.vai_tro !== a.vai_tro;
});
check('CSV nhập lại: giữ mã, tên, đời, bố, chồng, vai trò', lech.length === 0, lech.slice(0, 3).map((x) => x.id).join());
check('CSV hàm riêng khớp gói', taoCsvMauDonGian(members).replace(/^\uFEFF/, '') === csv.replace(/^\uFEFF/, ''));

// 3. Đọc gói
const g = await docGoiSaoLuu(kq.ten, kq.bytes);
check('đọc gói đạt', g.b.kiem.bang.members.so_dong === members.length && g.anh.length === 2 && g.coAnh);
// Gói có thư mục bọc ngoài (nén cả thư mục như quy trình MU)
const boc = zipSync(Object.fromEntries(Object.entries(z).map(([k, v]) => [`sao-luu-ocach-2026-12-23/${k}`, v])));
check('đọc gói có thư mục bọc', (await docGoiSaoLuu('x.zip', boc)).anh.length === 2);

// 4. File hỏng/bị sửa: từ chối
const sua = { ...z, 'sao-luu-nguonthu-2026-12-23.json': strToU8(strFromU8(z['sao-luu-nguonthu-2026-12-23.json']).replace('HỌ MẪU', 'HỌ KHÁC')) };
await throws('sửa JSON: sai sha', () => docGoiSaoLuu('x.zip', zipSync(sua)), /sha256/);
await throws('sửa ảnh: báo ảnh hỏng', () => docGoiSaoLuu('x.zip', zipSync({ ...z, 'anh/avatars/a.jpg': new Uint8Array([0, 0, 0, 0, 0]) })), /Ảnh trong gói hỏng/);
const thieu = { ...z }; delete thieu['anh/mo/D1_001-1.jpg'];
await throws('thiếu ảnh: báo', () => docGoiSaoLuu('x.zip', zipSync(thieu)), /thiếu mo\/D1_001-1\.jpg/);
await throws('không phải zip', () => docGoiSaoLuu('x.zip', strToU8('abc')), /hỏng|không phải/);
await throws('zip không có JSON', () => docGoiSaoLuu('x.zip', zipSync({ 'a.txt': strToU8('a') })), /không có file sao-luu/);
const thieuDong = JSON.parse(strFromU8(z['sao-luu-nguonthu-2026-12-23.json'])); thieuDong.du_lieu.members.pop();
await throws('JSON trần thiếu dòng', () => docGoiSaoLuu('a.json', strToU8(JSON.stringify(thieuDong))), /members/);
check('JSON trần 041b đọc được (không ảnh)', !(await docGoiSaoLuu('a.json', z['sao-luu-nguonthu-2026-12-23.json'])).coAnh);

// 5. Lỗi khi tạo gói
await throws('ảnh tải lỗi: không ra file thiếu', () => taoGoiSaoLuu(fake({ thieuAnh: true }), 'n'), /Tải ảnh lỗi 1\/2/);
await throws('chưa chạy 0004: hướng dẫn', () => taoGoiSaoLuu(fake({ rpcLoi: 'Could not find the function public.sao_luu_du_lieu without parameters in the schema cache' }), 'n'), /0004/);
await throws('Thành viên bấm: từ chối', () => taoGoiSaoLuu(fake({ rpcLoi: 'Chi Admin duoc sao luu\nCONTEXT: PL/pgSQL function sao_luu_du_lieu() line 12' }), 'n'), /Chỉ tài khoản Admin/);

// 6. Khôi phục: gửi đúng dữ liệu + xác nhận, rồi đẩy ảnh
daDay.length = 0;
const kp = await khoiPhucGoi(fake(), g, 'GHI DE 44');
check('khôi phục gọi hàm database', rpcGoi?.ten === 'khoi_phuc_du_lieu' && (rpcGoi?.args as { p_xac_nhan: string }).p_xac_nhan === 'GHI DE 44');
check('khôi phục đẩy đủ ảnh', kp.anhDay === 2 && daDay.sort().join() === 'avatars/a.jpg,mo/D1_001-1.jpg');
await throws('sai xác nhận: báo tiếng Việt', () => khoiPhucGoi(fake({ rpcLoi: 'Chua go dung xac nhan: phai go GHI DE 44' }), g, 'x'), /dữ liệu giữ nguyên.*GHI DE 44/);
await throws('file sửa ở database: báo', () => khoiPhucGoi(fake({ rpcLoi: 'File hong hoac da bi sua: bang members sai so kiem md5' }), g, ''), /hỏng hoặc đã bị sửa/);

console.log(`test-sao-luu-042: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
