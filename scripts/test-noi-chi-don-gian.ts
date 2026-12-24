// Test Nối chi đơn giản + sắp anh chị em theo mẹ (vợ cả trái, vợ hai phải).
import { readFileSync } from 'node:fs';
import { branchHeads, branchLinkDuplicateWarnings, previewBranchLink } from '../src/utils/branchLink.ts';
import {
  applySiblingOrderShift,
  computeEldestSonIds,
  reassignThuTuByAge,
  siblingComparator,
} from '../src/utils/genealogyRules.ts';
import { buildPosterTree } from '../src/utils/posterLayout.ts';

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) throw new Error(m);
  pass++;
};
const eq = (got: unknown, want: unknown, m: string) =>
  ok(JSON.stringify(got) === JSON.stringify(want), `${m}: được ${JSON.stringify(got)}, mong ${JSON.stringify(want)}`);

const base = {
  gioi_tinh: 'Nam', doi: 1, id_bo: '', id_chong: '', thu_tu: 1,
  trang_thai: 'con_song', nam_sinh: '', ngay_mat: '', ngay_gio_am: '',
  thong_tin_chong: '', nghe_nghiep: '', noi_cong_tac: '', hoc_vi: '', hoc_ham: '',
  giai_thuong: '', so_dien_thoai: '', dia_chi: '', ghi_chu: '',
  chua_xac_minh: false, id_me: '', biet_danh: '', noi_an_tang: '', link_ban_do: '',
  hien_thi_in: true, xac_nhan: 'chua', xac_nhan_boi: '', xac_nhan_luc: null, version: 1,
};
const M = (id: string, ho_ten: string, vai_tro: string, extra: Record<string, unknown> = {}) => ({
  ...base, id, ho_ten, vai_tro,
  gioi_tinh: vai_tro === 'xuat_dinh' ? 'Nam' : 'Nu',
  ...extra,
});

// Cây chính: Cụ Tổ đời 1 -> con đời 2 (2 vợ) ; chi rời: đầu chi đời 4 + vợ + con đời 5.
const members = [
  M('TO', 'MẪU VĂN TỔ', 'xuat_dinh', { doi: 1 }),
  M('TO_V1', 'VỢ TỔ', 'vo_dau', { doi: 1, id_chong: 'TO' }),
  M('BO', 'MẪU VĂN BỐ', 'xuat_dinh', { doi: 2, id_bo: 'TO', id_me: 'TO_V1' }),
  M('BO_V1', 'VỢ CẢ', 'vo_dau', { doi: 2, id_chong: 'BO', thu_tu: 1 }),
  M('BO_V2', 'VỢ HAI', 'vo_dau', { doi: 2, id_chong: 'BO', thu_tu: 2 }),
  M('CON1', 'CON VỢ CẢ', 'xuat_dinh', { doi: 3, id_bo: 'BO', id_me: 'BO_V1', thu_tu: 1, nam_sinh: '1960' }),
  // Đầu chi nhập riêng, ghi tạm tên bố trong ghi chú.
  M('DAU', 'MẪU VĂN ĐẦU CHI', 'xuat_dinh', { doi: 4, thu_tu: 1, ghi_chu: 'Tên bố (chưa nối): Bố; ghi khác' }),
  M('DAU_V1', 'VỢ ĐẦU CHI', 'vo_dau', { doi: 4, id_chong: 'DAU' }),
  M('CHAU', 'CON ĐẦU CHI', 'xuat_dinh', { doi: 5, id_bo: 'DAU', id_me: 'DAU_V1' }),
  M('CHAU_V1', 'VỢ CON ĐẦU CHI', 'vo_dau', { doi: 5, id_chong: 'CHAU' }),
  // Gốc đời 1 thứ hai (chi nhập riêng chưa rõ đời) + vợ chưa rõ chồng.
  M('GOC2', 'GỐC RIÊNG', 'xuat_dinh', { doi: 1 }),
  M('VO_LE', 'VỢ CHƯA RÕ CHỒNG', 'vo_dau', { doi: 3 }),
] as never[];

// --- Danh sách đầu chi ---
{
  const heads = branchHeads(members);
  eq(heads.map((h) => h.head.id), ['GOC2', 'DAU'], 'chỉ đầu chi rời, Cụ Tổ/con cháu/vợ lẻ không liệt kê');
  const dau = heads.find((h) => h.head.id === 'DAU')!;
  eq(dau.count, 4, 'đếm cả chi gồm vợ đầu chi + con + vợ con');
  eq(dau.maxDoi, 5, 'đời sâu nhất trong chi');
}

// --- Xem trước nối: dịch đời cả chi, gán bố/mẹ, xếp cuối anh chị em ---
{
  const pv = previewBranchLink(members, 'DAU', 'BO', 'BO_V2');
  ok(pv.ok, 'preview nối được');
  if (pv.ok) {
    eq([pv.count, pv.oldDoi, pv.newDoi, pv.delta, pv.maxDoiAfter, pv.thuTu], [4, 4, 3, -1, 4, 2], 'số người/đời mới/dịch đời/thứ tự');
    eq(pv.rows.map((r) => r.id).sort(), ['CHAU', 'CHAU_V1', 'DAU', 'DAU_V1'], 'dịch đời thì ghi cả chi');
    const head = pv.rows.find((r) => r.id === 'DAU')!;
    eq([head.id_bo, head.id_me, head.doi, head.thu_tu], ['BO', 'BO_V2', 3, 2], 'đầu chi gắn bố + mẹ vợ hai');
    eq(head.ghi_chu, 'ghi khác', 'bỏ marker Tên bố, giữ ghi chú khác');
    eq(pv.rows.find((r) => r.id === 'CHAU')!.doi, 4, 'con cháu dịch cùng lượng');
    eq(pv.rows.find((r) => r.id === 'DAU_V1')!.doi, 3, 'vợ đầu chi dịch theo chồng');
  }
  // Chưa rõ mẹ vẫn nối được.
  const pv2 = previewBranchLink(members, 'DAU', 'BO', '');
  ok(pv2.ok && pv2.mother === null, 'chưa rõ mẹ để trống');
  // Mẹ không phải vợ của bố / bố trong chính chi / bố là con gái / chưa chọn bố.
  ok(!previewBranchLink(members, 'DAU', 'BO', 'TO_V1').ok, 'mẹ sai nhà bị chặn');
  ok(!previewBranchLink(members, 'DAU', 'CHAU', '').ok, 'nối vòng vào con cháu bị chặn');
  ok(!previewBranchLink(members, 'DAU', '', '').ok, 'chưa chọn bố bị chặn');
  ok(!previewBranchLink(members, 'CON1', 'BO', 'BO_V1').ok, 'người đã có bố không phải đầu chi');
}
// Delta 0: chỉ ghi đầu chi.
{
  const same = members.map((m: never) =>
    (m as { id: string }).id === 'DAU' ? { ...(m as object), doi: 3 } : m,
  ) as never[];
  const pv = previewBranchLink(same, 'DAU', 'BO', 'BO_V1');
  ok(pv.ok && pv.delta === 0 && pv.rows.length === 1, 'đúng đời sẵn thì chỉ ghi đầu chi');
}

// --- Sắp anh chị em: gom mẹ vợ cả trái, vợ hai phải, chưa rõ mẹ sau, dâu cuối ---
const family = [
  M('CHA', 'CHA', 'xuat_dinh', { doi: 5 }),
  M('V1', 'VỢ CẢ', 'vo_dau', { doi: 5, id_chong: 'CHA', thu_tu: 1 }),
  M('V2', 'VỢ HAI', 'vo_dau', { doi: 5, id_chong: 'CHA', thu_tu: 2 }),
  // thu_tu/tuổi cố tình lộn xộn giữa hai mẹ: con vợ hai lớn tuổi + thu_tu nhỏ
  // vẫn phải đứng sau nhóm con vợ cả.
  M('A2', 'CON VỢ CẢ 2', 'xuat_dinh', { doi: 6, id_bo: 'CHA', id_me: 'V1', thu_tu: 4, nam_sinh: '1970' }),
  M('B1', 'CON VỢ HAI 1', 'xuat_dinh', { doi: 6, id_bo: 'CHA', id_me: 'V2', thu_tu: 1, nam_sinh: '1950' }),
  M('A1', 'CON VỢ CẢ 1', 'con_gai', { doi: 6, id_bo: 'CHA', id_me: 'V1', thu_tu: 3, nam_sinh: '1965' }),
  M('B2', 'CON VỢ HAI 2', 'con_gai', { doi: 6, id_bo: 'CHA', id_me: 'V2', thu_tu: 2, nam_sinh: '1955' }),
  M('X1', 'CHƯA RÕ MẸ', 'xuat_dinh', { doi: 6, id_bo: 'CHA', id_me: '', thu_tu: 1, nam_sinh: '1940' }),
  M('DAU_LE', 'DÂU CHƯA RÕ CHỒNG', 'vo_dau', { doi: 6, id_bo: 'CHA', thu_tu: 1 }),
] as never[];
{
  const kids = (family as { id_bo: string; id: string }[])
    .filter((m) => m.id_bo === 'CHA')
    .sort(siblingComparator(family) as never)
    .map((m) => m.id);
  eq(kids, ['A1', 'A2', 'B1', 'B2', 'X1', 'DAU_LE'], 'vợ cả trái, vợ hai phải, trong mẹ thu_tu, chưa rõ mẹ sau, dâu cuối');
  // Bản in dùng cùng thứ tự.
  const poster = buildPosterTree(family);
  eq(poster.childrenOf.get('CHA')!.map((m) => m.id), kids, 'bản in cùng thứ tự anh chị em');
  // Con trưởng = con trai đầu nhóm vợ cả, không phải con vợ hai thu_tu nhỏ.
  const { eldestSonIds } = computeEldestSonIds(family);
  ok(eldestSonIds.has('A2') && !eldestSonIds.has('B1'), 'con trưởng theo nhóm mẹ');
}
// Trong cùng mẹ, thu_tu bằng nhau thì tuổi lớn đứng trước.
{
  const tie = [
    M('CHA', 'CHA', 'xuat_dinh', { doi: 5 }),
    M('V1', 'VỢ CẢ', 'vo_dau', { doi: 5, id_chong: 'CHA', thu_tu: 1 }),
    M('TRE', 'TRẺ', 'xuat_dinh', { doi: 6, id_bo: 'CHA', id_me: 'V1', thu_tu: 1, nam_sinh: '1980' }),
    M('GIA', 'GIÀ', 'xuat_dinh', { doi: 6, id_bo: 'CHA', id_me: 'V1', thu_tu: 1, nam_sinh: '1970' }),
    M('KHONG_NAM', 'KHÔNG NĂM', 'xuat_dinh', { doi: 6, id_bo: 'CHA', id_me: 'V1', thu_tu: 1 }),
  ] as never[];
  const kids = (tie as { id_bo: string; id: string }[])
    .filter((m) => m.id_bo === 'CHA')
    .sort(siblingComparator(tie) as never)
    .map((m) => m.id);
  eq(kids, ['GIA', 'TRE', 'KHONG_NAM'], 'cùng mẹ cùng thu_tu: tuổi trước, chưa rõ năm sau');
}
// Sắp lại thu_tu theo tuổi: tuổi chỉ so trong cùng mẹ, đánh số theo nhóm mẹ.
{
  const next = reassignThuTuByAge(family) as { id: string; thu_tu: number }[];
  const thuTu = Object.fromEntries(next.map((m) => [m.id, m.thu_tu]));
  eq([thuTu.A1, thuTu.A2, thuTu.B1, thuTu.B2, thuTu.X1], [1, 2, 3, 4, 5], 'thu_tu đánh lại vợ cả -> vợ hai -> chưa rõ mẹ');
}
// Đổi mẹ (id_me) qua đường dịch thứ tự: tự sang nhóm mẹ mới, số khớp hiển thị.
{
  const prev = (family as { id: string }[]).filter((m) => m.id !== 'DAU_LE') as never[];
  const moved = { ...(prev as { id: string }[]).find((m) => m.id === 'B1')!, id_me: 'V1' } as never;
  const r = applySiblingOrderShift(prev, [moved]);
  const order = r.members
    .filter((m) => m.id_bo === 'CHA')
    .sort((a, b) => a.thu_tu - b.thu_tu)
    .map((m) => m.id);
  eq(order, ['B1', 'A1', 'A2', 'B2', 'X1'], 'đổi sang mẹ vợ cả thì vào nhóm trái theo thu_tu cũ');
}

// --- Giao diện: lối vào sơ đồ đã thay bằng Nối chi, lưu qua So sánh, có Hoàn tác ---
{
  const tab = readFileSync('src/components/admin/AdminBranchEditorTab.tsx', 'utf8');
  ok(tab.includes("useState<'NOI_CHI' | 'EXCEL_TABLE'>('NOI_CHI')"), 'mặc định mở Nối chi');
  ok(!tab.includes('OrgChartCanvas') && !tab.includes('VISUAL_TREE'), 'tab không còn sơ đồ Kéo-Ngắt-Nối');
  ok(tab.includes('<BranchLinkPanel'), 'tab dùng BranchLinkPanel');
  ok(tab.includes('await requestCompare(rows, label)'), 'Nối đi qua màn So sánh như luồng lưu chung');
  ok(tab.includes('onUndo={handleUndoCompare}'), 'Hoàn tác dùng ngăn xếp chung');
  const panel = readFileSync('src/components/admin/BranchLinkPanel.tsx', 'utf8');
  for (const text of ['Đầu chi chưa nối bố/mẹ', 'Chọn bố', 'Chọn mẹ', 'Xem trước khi nối', 'Hoàn tác', 'Chưa rõ mẹ']) {
    ok(panel.includes(text), `panel có "${text}"`);
  }
  ok(panel.includes('PersonPicker'), 'chọn bố bằng ô gõ tìm theo tên');
  ok(panel.includes('wivesOfHusband'), 'mẹ chọn trong các vợ của bố');
}


// --- Cảnh báo trùng lặp trước khi nối ---
{
  // Chi sạch, chưa chọn bố/mẹ: không cảnh báo oan.
  eq(branchLinkDuplicateWarnings(members, 'DAU'), [], 'chi sạch không cảnh báo');
  // Trùng tên + năm sinh + năm mất với người đã có trên app (ngoài chi),
  // kể cả khác dấu/hoa thường; khác năm mất thì không cảnh báo.
  const dupIdentity = [
    ...members,
    M('DAU2', 'MẪU VĂN ĐẦU CHI', 'xuat_dinh', { doi: 3, id_bo: 'BO', id_me: 'BO_V1', thu_tu: 2, nam_sinh: '1950', ngay_mat: '2020' }),
  ] as never[];
  const withYears = (dupIdentity as { id: string }[]).map((m) =>
    m.id === 'DAU' ? { ...m, nam_sinh: '1950', ngay_mat: '2020' } : m,
  ) as never[];
  const w1 = branchLinkDuplicateWarnings(withYears, 'DAU');
  ok(w1.some((w) => w.kind === 'trung_ten_nam'), 'trùng tên+năm sinh+năm mất cảnh báo ngay khi mở đầu chi');
  ok(!w1.some((w) => /DAU2|D\d/.test(w.detail)), 'cảnh báo không hiện ID thô');
  // Chọn đúng bố/mẹ của người trùng -> nâng thành trùng bố/mẹ.
  const w2 = branchLinkDuplicateWarnings(withYears, 'DAU', 'BO', 'BO_V1');
  ok(w2.some((w) => w.kind === 'trung_bo_me'), 'người trùng đã là con của bố/mẹ sắp chọn');
  // Khác năm mất -> không còn trùng nhận diện.
  const diffDeath = (withYears as { id: string }[]).map((m) =>
    m.id === 'DAU2' ? { ...m, ngay_mat: '2021' } : m,
  ) as never[];
  ok(
    !branchLinkDuplicateWarnings(diffDeath, 'DAU').some((w) => w.kind === 'trung_ten_nam'),
    'khác năm mất không cảnh báo trùng tên+năm',
  );
  // Chỉ trùng tên, không năm nào -> không cảnh báo oan.
  const nameOnly = [
    ...members,
    M('DAU3', 'MẪU VĂN ĐẦU CHI', 'xuat_dinh', { doi: 3, id_bo: 'BO', thu_tu: 3 }),
  ] as never[];
  eq(branchLinkDuplicateWarnings(nameOnly, 'DAU'), [], 'chỉ trùng tên không năm thì không cảnh báo');
  // Người trong chi (không chỉ đầu chi) trùng người ngoài chi cũng cảnh báo.
  const dupChild = [
    ...members,
    M('CHAU2', 'CON ĐẦU CHI', 'xuat_dinh', { doi: 4, id_bo: 'CON1', nam_sinh: '1980', ngay_mat: '2050' }),
  ] as never[];
  const dupChildYears = (dupChild as { id: string }[]).map((m) =>
    m.id === 'CHAU' ? { ...m, nam_sinh: '1980', ngay_mat: '2050' } : m,
  ) as never[];
  ok(
    branchLinkDuplicateWarnings(dupChildYears, 'DAU').some((w) => w.kind === 'trung_ten_nam'),
    'con cháu trong chi trùng người ngoài chi cũng cảnh báo',
  );
  // Trùng ID: hai hồ sơ cùng ID bố sắp chọn / cùng ID người trong chi.
  const dupFatherId = [...members, M('BO', 'MẪU VĂN BỐ TRÙNG', 'xuat_dinh', { doi: 2, id_bo: 'TO' })] as never[];
  ok(
    branchLinkDuplicateWarnings(dupFatherId, 'DAU', 'BO', 'BO_V1').some((w) => w.kind === 'trung_id_bo_me'),
    'trùng ID bố cảnh báo',
  );
  const dupBranchId = [...members, M('CHAU', 'CON TRÙNG ID', 'xuat_dinh', { doi: 5, id_bo: 'DAU' })] as never[];
  ok(
    branchLinkDuplicateWarnings(dupBranchId, 'DAU').some((w) => w.kind === 'trung_id'),
    'trùng ID người trong chi cảnh báo',
  );
  // ID bố trùng ID mẹ; mẹ nằm trong chi (preview cũng chặn).
  ok(
    branchLinkDuplicateWarnings(members, 'DAU', 'BO', 'BO').some((w) => w.kind === 'trung_id_bo_me'),
    'ID bố trùng ID mẹ cảnh báo',
  );
  const motherInBranch = [
    ...members,
    M('BO_V3', 'VỢ BA', 'vo_dau', { doi: 5, id_chong: 'BO', id_bo: 'DAU', thu_tu: 3 }),
  ] as never[];
  ok(
    branchLinkDuplicateWarnings(motherInBranch, 'DAU', 'BO', 'BO_V3').some((w) => w.kind === 'trung_id_bo_me'),
    'mẹ nằm trong chi cảnh báo trùng ID bố/mẹ',
  );
  ok(!previewBranchLink(motherInBranch, 'DAU', 'BO', 'BO_V3').ok, 'mẹ trong chi bị chặn nối');
  // ID bố/mẹ cũ ghi sẵn không khớp bố/mẹ sắp chọn.
  const staleParents = (members as { id: string }[]).map((m) =>
    m.id === 'DAU' ? { ...m, id_bo: 'KHONG_CO', id_me: 'CUNG_KHONG_CO' } : m,
  ) as never[];
  const wStale = branchLinkDuplicateWarnings(staleParents, 'DAU', 'BO', 'BO_V1');
  eq(wStale.filter((w) => w.kind === 'trung_id_bo_me').length, 2, 'ID bố/mẹ cũ không khớp đều cảnh báo');
  // Giao diện hiện cảnh báo + tích xác nhận mới nối được.
  const panel = readFileSync('src/components/admin/BranchLinkPanel.tsx', 'utf8');
  ok(panel.includes('Cảnh báo trùng lặp'), 'panel hiện cảnh báo trùng lặp');
  ok(panel.includes('branchLinkDuplicateWarnings'), 'panel tính cảnh báo từ util');
  ok(panel.includes('vẫn nối chi này.'), 'phải tích đã kiểm tra');
  ok(panel.includes('duplicateWarnings.length > 0 && !ackDuplicate'), 'chưa tích thì không nối');
}

// --- Ca anh báo 19/12: bỏ bố/mẹ, nối nhánh, điền bố/mẹ, cảnh báo trùng,
// alert "Chưa lưu được cần điền Người xác nhận/nguồn" mà ô nằm trên cùng
// ngoài panel. Chuẩn mới: ô Người xác nhận + tích xác nhận ngay trong thẻ
// đầu chi, bước 4 trước nút Nối; thiếu thì cuộn/focus tới ô, không alert cụt.
{
  const panel = readFileSync('src/components/admin/BranchLinkPanel.tsx', 'utf8');
  const tab = readFileSync('src/components/admin/AdminBranchEditorTab.tsx', 'utf8');
  const fields = readFileSync('src/components/admin/ChangeContextFields.tsx', 'utf8');
  const batch = readFileSync('src/components/admin/BatchLinkModal.tsx', 'utf8');
  // Ô xác nhận trong panel, trước nút Nối, kèm tích cảnh báo trùng tại chỗ.
  ok(panel.includes('4. Người xác nhận trước khi nối'), 'panel có bước 4 người xác nhận');
  ok(panel.includes('<ChangeContextFields'), 'panel render ô Bạn là ai + Người xác nhận/nguồn');
  ok(
    panel.indexOf('4. Người xác nhận trước khi nối') <
      panel.lastIndexOf('<Link2 className="w-5 h-5" /> Nối'),
    'khối xác nhận nằm trước nút Nối',
  );
  ok(panel.includes('ackDuplicateRef'), 'tích xác nhận trùng nằm cùng khối bước 4');
  // Thiếu từng ô: cuộn/focus đúng ô + nhắc inline, không alert, không nối.
  for (const text of [
    "setMissingField('editor')",
    "setMissingField('confirmed')",
    "setMissingField('ack')",
    'scrollIntoView',
    'focus({ preventScroll: true })',
    'role="alert"',
    'người xác nhận: ${confirmedBy.trim()}',
  ]) {
    ok(panel.includes(text), `panel có "${text}"`);
  }
  ok(!panel.includes('alert('), 'panel không alert cụt');
  ok(!panel.includes('disabled={!preview?.ok ||'), 'nút Nối bấm được để cuộn tới ô thiếu, chỉ nối khi đủ');
  // Đổi đầu chi/bố/mẹ thì tích xác nhận cũ không áp cho ca mới.
  ok((panel.match(/resetAck\(\)/g) ?? []).length >= 5, 'đổi đầu chi/bố/mẹ reset tích xác nhận');
  // Tab: chế độ Nối chi không còn ô xác nhận trên cùng ngoài panel;
  // state truyền xuống panel, onLink không còn guard alert.
  ok(tab.includes("subMode === 'EXCEL_TABLE' ? ("), 'ô trên cùng chỉ còn ở bảng Excel');
  ok(tab.includes('confirmedBy={confirmedBy}') && tab.includes('<BranchLinkPanel'), 'tab truyền người xác nhận xuống panel');
  ok(!/onLink=\{async \(rows, label\) => \{\s*if \(!guardChangeContext/.test(tab), 'onLink không guard alert nữa');
  // Ô nhập: ref để focus, viền đỏ ô thiếu, chữ 16px khổ điện thoại.
  ok(fields.includes('confirmedByInputRef') && fields.includes('invalidField'), 'ô xác nhận nhận ref + trạng thái thiếu');
  ok(fields.includes('text-[16px]') && fields.includes('min-h-[44px]'), 'ô xác nhận dễ bấm/gõ trên điện thoại');
  // Nối theo nhà cùng mẫu: ô trong modal, thiếu focus tới ô.
  ok(batch.includes('Bước 4. Người xác nhận trước khi lưu') && !batch.includes('alert('), 'Nối theo nhà có ô xác nhận trong modal, không alert');
}

console.log(`test-noi-chi-don-gian: ${pass}/${pass} PASS`);
