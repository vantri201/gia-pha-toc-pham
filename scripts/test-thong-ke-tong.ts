// Kiểm hàm thống kê: hàng Tổng phải cộng đúng từ các đời, không ghi cứng.
// Ca 1: đúng số trong ca kiểm 22/12/2026 (381 người).
// Ca 2: thêm 8 người thành 389 người  — tổng phải ra 389.
import { computeStatistics } from '../src/utils/statistics';
import { branchProgress, confirmationCounts, progressByGeneration } from '../src/utils/confirmation';
import type { Member, VaiTro } from '../src/types/genealogy';

let passed = 0;
let failed = 0;
function check(label: string, ok: boolean, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`ĐẠT ${label}`);
  } else {
    failed += 1;
    console.log(`KHÔNG ĐẠT ${label} ${detail}`);
  }
}

let seq = 0;
function member(doi: number, vai_tro: VaiTro): Member {
  seq += 1;
  return {
    id: `T${seq}`,
    ho_ten: `Người thử ${seq}`,
    vai_tro,
    gioi_tinh: vai_tro === 'xuat_dinh' ? 'Nam' : 'Nu',
    doi,
    id_bo: '',
    id_chong: '',
    thu_tu: seq,
    trang_thai: 'con_song',
    nam_sinh: '',
    ngay_mat: '',
    ngay_gio_am: '',
    thong_tin_chong: '',
    nghe_nghiep: '',
    noi_cong_tac: '',
    hoc_vi: '',
    hoc_ham: '',
    giai_thuong: '',
    so_dien_thoai: '',
    dia_chi: '',
    ghi_chu: '',
    chua_xac_minh: false,
    id_me: '',
    biet_danh: '',
    noi_an_tang: '',
    link_ban_do: '',
    hien_thi_in: true,
  } as Member;
}

// [đời, suất đinh, vợ/con dâu, con gái] theo ảnh 22/12/2026
const rows: [number, number, number, number][] = [
  [1, 1, 1, 0],
  [2, 2, 2, 0],
  [3, 3, 3, 6],
  [4, 8, 12, 7],
  [5, 14, 14, 17],
  [6, 36, 32, 33],
  [7, 55, 27, 47],
  [8, 35, 1, 24],
  [9, 0, 0, 1],
];

function build(extra: [number, number, number, number][] = []): Member[] {
  const out: Member[] = [];
  for (const [doi, xd, vd, cg] of [...rows, ...extra]) {
    for (let i = 0; i < xd; i++) out.push(member(doi, 'xuat_dinh'));
    for (let i = 0; i < vd; i++) out.push(member(doi, 'vo_dau'));
    for (let i = 0; i < cg; i++) out.push(member(doi, 'con_gai'));
  }
  return out;
}

function assertInvariants(label: string, members: Member[]) {
  const s = computeStatistics(members);
  const visibleCount = members.filter((m) => m.hien_thi_in !== false).length;
  const sumColumns = s.totals.xuat_dinh + s.totals.vo_dau + s.totals.con_gai;
  const sumGenerations = s.byGeneration.reduce(
    (acc, [, g]) => acc + g.xuat_dinh + g.vo_dau + g.con_gai,
    0,
  );
  check(`${label}: tổng = số người HIỂN THỊ`, s.total === visibleCount, `${s.total} != ${visibleCount}`);
  check(`${label}: cộng 3 cột = tổng`, sumColumns === s.total, `${sumColumns} != ${s.total}`);
  check(`${label}: cộng các đời = tổng`, sumGenerations === s.total, `${sumGenerations} != ${s.total}`);
  check(`${label}: còn sống + đã mất = tổng`, s.alive + s.deceased === s.total);
  check(`${label}: hàng Còn sống cộng 3 cột = alive`,
    s.aliveTotals.xuat_dinh + s.aliveTotals.vo_dau + s.aliveTotals.con_gai === s.alive);
  check(`${label}: hàng Đã mất cộng 3 cột = deceased`,
    s.deceasedTotals.xuat_dinh + s.deceasedTotals.vo_dau + s.deceasedTotals.con_gai === s.deceased);
  check(`${label}: mỗi cột còn sống + đã mất = tổng cột`,
    s.aliveTotals.xuat_dinh + s.deceasedTotals.xuat_dinh === s.totals.xuat_dinh &&
    s.aliveTotals.vo_dau + s.deceasedTotals.vo_dau === s.totals.vo_dau &&
    s.aliveTotals.con_gai + s.deceasedTotals.con_gai === s.totals.con_gai);
  return s;
}

const s381 = assertInvariants('ca ảnh 381', build());
check('ca ảnh 381: tổng 381', s381.total === 381, `ra ${s381.total}`);
check(
  'ca ảnh 381: cột 154/92/135',
  s381.totals.xuat_dinh === 154 && s381.totals.vo_dau === 92 && s381.totals.con_gai === 135,
  `ra ${s381.totals.xuat_dinh}/${s381.totals.vo_dau}/${s381.totals.con_gai}`,
);

// Thêm 8 người đời 8 (4 suất đinh, 2 vợ/con dâu, 2 con gái) -> 389
const s389 = assertInvariants('ca 389', build([[8, 4, 2, 2]]));
check('ca 389: tổng đúng 389', s389.total === 389, `ra ${s389.total}`);
check(
  'ca 389: cột 158/94/137 cộng = 389',
  s389.totals.xuat_dinh === 158 &&
    s389.totals.vo_dau === 94 &&
    s389.totals.con_gai === 137 &&
    s389.totals.xuat_dinh + s389.totals.vo_dau + s389.totals.con_gai === 389,
  `ra ${s389.totals.xuat_dinh}/${s389.totals.vo_dau}/${s389.totals.con_gai}`,
);

// Ca kiểm: 389 người, 8 người ẩn -> thống kê/xác nhận chỉ 381.
const mixed = build([[8, 4, 2, 2]]);
mixed.slice(-8).forEach((m) => { m.hien_thi_in = false; m.xac_nhan = 'da_xac_nhan'; });
mixed.slice(0, 100).forEach((m) => { m.xac_nhan = 'da_xac_nhan'; });
const sMixed = assertInvariants('ca 389 có 8 ẩn', mixed);
check('ca 389 có 8 ẩn: thống kê 381 cột 154/92/135',
  sMixed.total === 381 && sMixed.totals.xuat_dinh === 154 && sMixed.totals.vo_dau === 92 && sMixed.totals.con_gai === 135,
  `ra ${sMixed.total} ${sMixed.totals.xuat_dinh}/${sMixed.totals.vo_dau}/${sMixed.totals.con_gai}`);
const cc = confirmationCounts(mixed);
check('xác nhận chỉ người hiển thị: 100/381, ẩn đã xác nhận không tính',
  cc.da_xac_nhan === 100 && cc.da_xac_nhan + cc.chua + cc.cho_duyet + cc.tranh_chap === 381,
  `ra ${JSON.stringify(cc)}`);
const pg = progressByGeneration(mixed);
check('xác nhận theo đời cộng = 381, đã xác nhận = 100',
  pg.reduce((a, g) => a + g.total, 0) === 381 && pg.reduce((a, g) => a + g.confirmed, 0) === 100);
const bp = branchProgress(mixed);
const bpTotal = bp.ancestors.total + bp.branches.reduce((a, b) => a + b.total, 0);
const bpConfirmed = bp.ancestors.confirmed + bp.branches.reduce((a, b) => a + b.confirmed, 0);
check('xác nhận theo chi cộng = 381, đã xác nhận = 100 (khớp thống kê)',
  bpTotal === sMixed.total && bpConfirmed === 100, `ra ${bpTotal}/${bpConfirmed}`);

// Ca 23/12/2026: hàng Đã mất / Còn sống dưới Tổng, theo từng cột.
// Suất đinh đúng số thật : 155 = còn sống 125 + đã mất 30.
// Hai cột còn lại là số thử để kiểm phép cộng, không phải số thật.
const statusCase: Member[] = [];
function addStatus(doi: number, vai_tro: VaiTro, aliveCount: number, deadCount: number) {
  for (let i = 0; i < aliveCount; i++) statusCase.push(member(doi, vai_tro));
  for (let i = 0; i < deadCount; i++) {
    const m = member(doi, vai_tro);
    m.trang_thai = 'da_mat';
    statusCase.push(m);
  }
}
addStatus(6, 'xuat_dinh', 125, 30);
addStatus(6, 'vo_dau', 80, 13);
addStatus(6, 'con_gai', 102, 35);
// Người ẩn còn sống + đã mất đều không được vào 2 hàng mới.
const hiddenAlive = member(6, 'xuat_dinh'); hiddenAlive.hien_thi_in = false;
const hiddenDead = member(6, 'con_gai'); hiddenDead.hien_thi_in = false; hiddenDead.trang_thai = 'da_mat';
statusCase.push(hiddenAlive, hiddenDead);
const sStatus = assertInvariants('ca đã mất/còn sống theo cột', statusCase);
check('ca đã mất/còn sống: tổng 385, còn sống 307, đã mất 78',
  sStatus.total === 385 && sStatus.alive === 307 && sStatus.deceased === 78,
  `ra ${sStatus.total}/${sStatus.alive}/${sStatus.deceased}`);
check('ca đã mất/còn sống: suất đinh 155 = 125 + 30',
  sStatus.totals.xuat_dinh === 155 && sStatus.aliveTotals.xuat_dinh === 125 && sStatus.deceasedTotals.xuat_dinh === 30,
  `ra ${sStatus.totals.xuat_dinh}/${sStatus.aliveTotals.xuat_dinh}/${sStatus.deceasedTotals.xuat_dinh}`);
check('ca đã mất/còn sống: cột 155/93/137, ẩn không tính',
  sStatus.totals.vo_dau === 93 && sStatus.totals.con_gai === 137 &&
  sStatus.aliveTotals.con_gai === 102 && sStatus.deceasedTotals.con_gai === 35);

const s0 = assertInvariants('ca rỗng', []);
check('ca rỗng: tổng 0', s0.total === 0);

console.log(`\nThống kê tổng: ${passed} đạt, ${failed} không đạt.`);
if (failed > 0) process.exit(1);
