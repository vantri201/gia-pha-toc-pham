// Thứ tự vợ + hiển thị trong file in (anh Hán 16/12/2026).
import { applyWifeOrderShift } from '../src/utils/genealogyRules';
import { membersForPrint } from '../src/utils/printVisibility';
import { decodeWifeOrder, encodeWifeOrder, moveWifeInOrder, wifeOrderRows } from '../src/utils/wifeOrder';
import { buildPosterTree } from '../src/utils/posterLayout';
import { parseCSVToMembers, serializeMembersCsv } from '../src/utils/csv';
import type { Member } from '../src/types/genealogy';

const base = {
  doi: 5, id_bo: '', id_chong: '', thu_tu: 1, trang_thai: 'con_song', nam_sinh: '',
  ngay_mat: '', ngay_gio_am: '', thong_tin_chong: '', nghe_nghiep: '', noi_cong_tac: '',
  hoc_vi: '', hoc_ham: '', giai_thuong: '', so_dien_thoai: '', dia_chi: '', ghi_chu: '',
  chua_xac_minh: false, id_me: '', biet_danh: '', noi_an_tang: '', link_ban_do: '',
  hien_thi_in: true, xac_nhan: 'chua', xac_nhan_boi: '', xac_nhan_luc: null, version: 1,
} as const;
const M = (id: string, ho_ten: string, vai_tro: Member['vai_tro'], thu_tu: number, extra: Partial<Member> = {}): Member => ({
  ...base, id, ho_ten, vai_tro, gioi_tinh: vai_tro === 'xuat_dinh' ? 'Nam' : 'Nu', thu_tu, ...extra,
} as Member);
let pass = 0, fail = 0;
const check = (name: string, got: unknown, want: unknown) => {
  if (String(got) === String(want)) { pass++; console.log(`ĐẠT ${name}: ${got}`); }
  else { fail++; console.log(`SAI ${name}: được ${got}, mong ${want}`); }
};
const wives = () => [
  M('CHONG', 'MẪU VĂN CHỒNG', 'xuat_dinh', 1, { id_bo: 'ONG' }),
  M('CHONG_V1', 'VỢ MỘT', 'vo_dau', 1, { id_chong: 'CHONG' }),
  M('CHONG_V2', 'VỢ HAI', 'vo_dau', 2, { id_chong: 'CHONG' }),
  M('CHONG_V3', 'VỢ BA', 'vo_dau', 3, { id_chong: 'CHONG' }),
  M('CON', 'MẪU VĂN CON', 'xuat_dinh', 1, { doi: 6, id_bo: 'CHONG', id_me: 'CHONG_V3' }),
];
const wifeOrder = (rows: Member[]) => rows.filter((m) => m.id_chong === 'CHONG').sort((a, b) => a.thu_tu - b.thu_tu).map((m) => `${m.id}:${m.thu_tu}`).join(' ');

// Đưa vợ ba lên thứ 1: hai vợ còn lại dịch xuống, ID/id_me con giữ nguyên.
{
  const prev = wives();
  const r = applyWifeOrderShift(prev, [{ ...prev[3], thu_tu: 1 }]);
  check('vợ ba lên thứ 1', wifeOrder(r.members), 'CHONG_V3:1 CHONG_V1:2 CHONG_V2:3');
  check('id_me con giữ nguyên', r.members.find((m) => m.id === 'CON')?.id_me, 'CHONG_V3');
  check('ghi đủ vợ bị dịch', r.changedRows.map((m) => m.id).sort().join(','), 'CHONG_V1,CHONG_V2,CHONG_V3');
}
// Đưa vợ một xuống thứ 3.
{
  const prev = wives();
  const r = applyWifeOrderShift(prev, [{ ...prev[1], thu_tu: 3 }]);
  check('vợ một xuống thứ 3', wifeOrder(r.members), 'CHONG_V2:1 CHONG_V3:2 CHONG_V1:3');
}

// Ca anh Hán 21:00 16/12: nhà 2 vợ, vợ 2 lên vợ cả thì vợ cả cũ xuống thứ 2.
{
  const prev = [
    M('KHAI', 'NGUYỄN VĂN KHAI', 'xuat_dinh', 1, { doi: 4 }),
    M('KHAI_V1', 'TRƯƠNG THỊ CHỨC', 'vo_dau', 1, { doi: 4, id_chong: 'KHAI', ghi_chu: 'vợ của NGUYỄN VĂN KHAI', xac_nhan: 'da_xac_nhan' }),
    M('KHAI_V2', 'NGHIÊM THỊ TẮC', 'vo_dau', 2, { doi: 4, id_chong: 'KHAI', ghi_chu: 'vợ của NGUYỄN VĂN KHAI', xac_nhan: 'da_xac_nhan' }),
    M('CON_KHAI', 'CON KHAI', 'xuat_dinh', 1, { doi: 5, id_bo: 'KHAI', id_me: 'KHAI_V2' }),
  ];
  const draft = moveWifeInOrder(['KHAI_V1', 'KHAI_V2'], 'KHAI_V2', -1);
  check('vợ 2 bấm lên thành vợ cả', draft.join(','), 'KHAI_V2,KHAI_V1');
  check('đề xuất lưu toàn danh sách', decodeWifeOrder(encodeWifeOrder(draft)).join(','), 'KHAI_V2,KHAI_V1');
  const rows = wifeOrderRows(prev, 'KHAI', draft);
  const next = prev.map((m) => rows.find((r) => r.id === m.id) ?? m);
  check('Admin duyệt chuẩn hoá 1..2', next.filter((m) => m.id_chong === 'KHAI').sort((a, b) => a.thu_tu - b.thu_tu).map((m) => `${m.ho_ten}:${m.thu_tu}`).join('|'), 'NGHIÊM THỊ TẮC:1|TRƯƠNG THỊ CHỨC:2');
  check('không đổi id_me/ghi chú/xác nhận', `${next.find((m) => m.id === 'CON_KHAI')?.id_me}|${rows[0].ghi_chu}|${rows[0].xac_nhan}`, 'KHAI_V2|vợ của NGUYỄN VĂN KHAI|da_xac_nhan');
  check('bản in theo thứ tự mới', buildPosterTree(membersForPrint(next)).wivesOf.get('KHAI')?.map((m) => m.ho_ten).join('|'), 'NGHIÊM THỊ TẮC|TRƯƠNG THỊ CHỨC');
  check('vợ cả bấm xuống', moveWifeInOrder(draft, 'KHAI_V2', 1).join(','), 'KHAI_V1,KHAI_V2');
}

// Mặc định in; bỏ tích vợ: chồng/con vẫn in, vợ không in.
{
  const rows = wives().map((m) => m.id === 'CHONG_V2' ? { ...m, hien_thi_in: false } : m);
  const printed = membersForPrint(rows);
  check('vợ bỏ tích không in', printed.some((m) => m.id === 'CHONG_V2'), false);
  check('chồng/con vẫn in', printed.filter((m) => ['CHONG', 'CON'].includes(m.id)).length, 2);
  check('online vẫn còn vợ', rows.some((m) => m.id === 'CHONG_V2'), true);
}
// Con gái bị ẩn in: cháu nối theo mẹ vẫn in, nối lên ông còn in.
{
  const rows = [
    M('ONG', 'ÔNG', 'xuat_dinh', 1, { doi: 4 }),
    M('GAI', 'CON GÁI', 'con_gai', 1, { doi: 5, id_bo: 'ONG', hien_thi_in: false }),
    M('CHAU', 'CHÁU', 'xuat_dinh', 1, { doi: 6, id_bo: 'GAI', id_me: 'GAI' }),
  ];
  const printed = membersForPrint(rows);
  check('con gái ẩn in, cháu còn in', printed.map((m) => m.id).join(','), 'ONG,CHAU');
  check('cháu nối lên ông', printed.find((m) => m.id === 'CHAU')?.id_bo, 'ONG');
  check('cây in có cháu dưới ông', buildPosterTree(printed).childrenOf.get('ONG')?.map((m) => m.id).join(','), 'CHAU');
}
// Chồng ẩn in, vợ còn tích: vợ vẫn in thành ô riêng.
{
  const rows = wives().map((m) => m.id === 'CHONG' ? { ...m, hien_thi_in: false } : m);
  const printed = membersForPrint(rows);
  check('chồng ẩn, vợ vẫn in', printed.filter((m) => ['CHONG_V1','CHONG_V2','CHONG_V3'].includes(m.id)).length, 3);
}
// CSV cũ thiếu cột = mặc định in; CSV mới giữ 0.
{
  const oldCsv = 'id,ho_ten,vai_tro,gioi_tinh,doi,id_bo,id_chong,thu_tu,trang_thai,nam_sinh,ngay_mat,ngay_gio_am,thong_tin_chong,nghe_nghiep,noi_cong_tac,hoc_vi,hoc_ham,giai_thuong,so_dien_thoai,dia_chi,ghi_chu,chua_xac_minh\nA,AN,xuat_dinh,Nam,1,,,1,con_song,,,,,,,,,,,';
  check('CSV cũ mặc định in', parseCSVToMembers(oldCsv).members[0]?.hien_thi_in, true);
  const round = parseCSVToMembers(serializeMembersCsv([{ ...wives()[1], hien_thi_in: false }])).members[0];
  check('CSV giữ bỏ tích in', round?.hien_thi_in, false);
}
console.log(`\nThứ tự vợ + hiển thị in: ${pass} đạt, ${fail} sai.`);
if (fail) process.exit(1);
