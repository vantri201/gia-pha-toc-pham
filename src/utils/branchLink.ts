// Nối chi đơn giản (thay lối vào sơ đồ Kéo–Ngắt–Nối khó dùng):
// danh sách "Đầu chi chưa nối bố/mẹ" -> Chọn bố (tìm theo tên) -> chọn mẹ
// trong các vợ của bố -> xem trước (số người trong chi, đời mới) -> Nối.
// Logic thuần ở đây để test được; giao diện ở BranchLinkPanel, ghi dữ liệu
// vẫn qua màn So sánh + commitComparedChanges như mọi thao tác Admin khác.
import type { Member } from '../types/genealogy';
import { descendantIds } from './confirmation';
import { boDau, removeTenBoMarker, tenDep } from './lineage';
import { wivesOfHusband } from './wifeOrder';

export interface BranchHeadInfo {
  head: Member;
  /** Toàn bộ người trong chi: đầu chi + con cháu + vợ của họ. */
  branchIds: Set<string>;
  count: number;
  /** Đời sâu nhất hiện tại trong chi. */
  maxDoi: number;
}

/** Bố/mẹ nối hợp lệ: suất đinh hoặc con gái (nối theo mẹ). */
function hasValidParent(m: Member, byId: Map<string, Member>): boolean {
  const parent = m.id_bo ? byId.get(m.id_bo) : undefined;
  return !!parent && parent.id !== m.id && parent.vai_tro !== 'vo_dau';
}

/**
 * Các đầu chi chưa nối bố/mẹ: người không phải vợ/dâu, không có bố/mẹ hợp
 * lệ, và không phải Cụ Tổ của cây chính. Cụ Tổ = gốc đời 1 có chi lớn nhất
 * (nhiều gốc đời 1 thì các gốc còn lại là đầu chi nhập riêng, vẫn liệt kê).
 * Con cháu của một đầu chi không liệt kê riêng — nối đầu chi là cả chi theo.
 */
export function branchHeads(members: Member[]): BranchHeadInfo[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const roots = members.filter((m) => m.vai_tro !== 'vo_dau' && !hasValidParent(m, byId));
  const infos = roots.map((head) => {
    const branchIds = descendantIds(members, head.id, true);
    let maxDoi = head.doi;
    for (const id of branchIds) {
      const m = byId.get(id);
      if (m && m.doi > maxDoi) maxDoi = m.doi;
    }
    return { head, branchIds, count: branchIds.size, maxDoi };
  });
  // Cụ Tổ cây chính: gốc đời 1 đông nhất. Không có gốc đời 1 (mới nhập một
  // chi riêng) thì mọi gốc đều là đầu chi cần nối.
  const founder = infos
    .filter((i) => i.head.doi === 1 && i.head.vai_tro === 'xuat_dinh')
    .sort((a, b) => b.count - a.count || a.head.id.localeCompare(b.head.id))[0];
  return infos
    .filter((i) => i !== founder)
    .sort(
      (a, b) =>
        a.head.doi - b.head.doi ||
        b.count - a.count ||
        a.head.ho_ten.localeCompare(b.head.ho_ten, 'vi'),
    );
}

export type BranchLinkPreview =
  | {
      ok: true;
      /** Hàng cần ghi qua màn So sánh (đầu chi + người bị dịch đời). */
      rows: Member[];
      count: number;
      oldDoi: number;
      newDoi: number;
      /** Số đời cả chi dịch (+/-), 0 = giữ nguyên đời. */
      delta: number;
      maxDoiAfter: number;
      /** Thứ tự đầu chi trong nhà bố mới (xếp cuối anh chị em hiện có). */
      thuTu: number;
      father: Member;
      mother: Member | null;
    }
  | { ok: false; error: string };

/**
 * Dựng bản nối một đầu chi vào bố (+ mẹ là vợ của bố, '' = chưa rõ mẹ).
 * Cả chi dịch đời theo bố mới (đời đầu chi = đời bố + 1, vợ/con cháu dịch
 * cùng một lượng nên quan hệ trong chi không đổi). Chặn nối vòng: bố không
 * được nằm trong chính chi sắp nối.
 */
export function previewBranchLink(
  members: Member[],
  headId: string,
  fatherId: string,
  motherId: string,
): BranchLinkPreview {
  const byId = new Map(members.map((m) => [m.id, m]));
  const info = branchHeads(members).find((i) => i.head.id === headId);
  if (!info) {
    return { ok: false, error: 'Người này không còn là đầu chi chưa nối bố/mẹ.' };
  }
  const father = fatherId ? byId.get(fatherId) : undefined;
  if (!father) return { ok: false, error: 'Chưa chọn bố.' };
  if (father.vai_tro !== 'xuat_dinh') {
    return { ok: false, error: 'Bố phải là suất đinh trong gia phả.' };
  }
  if (info.branchIds.has(father.id)) {
    return {
      ok: false,
      error: 'Không thể nối đầu chi vào người trong chính chi đó (sẽ thành vòng lặp).',
    };
  }
  let mother: Member | null = null;
  if (motherId) {
    mother = wivesOfHusband(members, father.id).find((w) => w.id === motherId) ?? null;
    if (!mother) {
      return { ok: false, error: 'Mẹ đã chọn không phải vợ của bố đã chọn. Chọn lại mẹ.' };
    }
    if (info.branchIds.has(mother.id)) {
      return {
        ok: false,
        error: 'Mẹ đã chọn đang nằm trong chính chi sắp nối. Chọn lại mẹ ngoài chi.',
      };
    }
  }
  const head = info.head;
  const newDoi = father.doi + 1;
  const delta = newDoi - head.doi;
  const existingKids = members.filter(
    (m) => m.vai_tro !== 'vo_dau' && m.id_bo === father.id && !info.branchIds.has(m.id),
  );
  const thuTu =
    existingKids.length > 0 ? Math.max(...existingKids.map((k) => k.thu_tu || 0)) + 1 : 1;
  const rows: Member[] = [];
  for (const id of info.branchIds) {
    const m = byId.get(id);
    if (!m) continue;
    if (m.id === head.id) {
      rows.push({
        ...m,
        id_bo: father.id,
        id_chong: '',
        id_me: mother ? mother.id : '',
        doi: newDoi,
        thu_tu: thuTu,
        ghi_chu: removeTenBoMarker(m.ghi_chu),
      });
    } else if (delta !== 0) {
      rows.push({ ...m, doi: m.doi + delta });
    }
  }
  // Đầu chi lên đầu danh sách So sánh cho dễ đọc.
  rows.sort((a, b) => Number(b.id === head.id) - Number(a.id === head.id) || a.doi - b.doi);
  return {
    ok: true,
    rows,
    count: info.count,
    oldDoi: head.doi,
    newDoi,
    delta,
    maxDoiAfter: info.maxDoi + delta,
    thuTu,
    father,
    mother,
  };
}

export interface BranchLinkDuplicateWarning {
  kind: 'trung_id' | 'trung_id_bo_me' | 'trung_ten_nam' | 'trung_bo_me';
  title: string;
  detail: string;
}

const yearOf = (v: string): string => /(\d{4})/.exec(v ?? '')?.[1] ?? '';

/** Khóa nhận diện trùng người: tên bỏ dấu + năm sinh + năm mất. */
function identityKey(m: Member): string | null {
  const name = boDau(m.ho_ten);
  const birth = yearOf(m.nam_sinh);
  const death = yearOf(m.ngay_mat);
  // Chỉ có tên, không năm nào thì quá dễ trùng oan — không cảnh báo.
  if (!name || (!birth && !death)) return null;
  return `${name}|${birth}|${death}`;
}

const yearsText = (m: Member): string =>
  `s. ${yearOf(m.nam_sinh) || '?'} – m. ${yearOf(m.ngay_mat) || '?'}`;

/**
 * Cảnh báo trùng lặp trước khi nối một chi (hiển thị, không tự chặn — Admin
 * kiểm tra rồi xác nhận vẫn nối; riêng bố/mẹ nằm trong chi thì preview chặn):
 * 1. Trùng ID: một ID xuất hiện từ 2 hồ sơ trong dữ liệu (người trong chi,
 *    bố hoặc mẹ sắp chọn); ID bố trùng ID mẹ; ID bố/mẹ trùng người trong chi;
 *    đầu chi đang ghi ID bố/mẹ cũ không hợp lệ sẽ bị ghi đè khi nối.
 * 2. Trùng tên + năm sinh + năm mất: người trong chi (kể cả đầu chi) giống
 *    hệt một người đã có trên app ngoài chi — nghi nhập trùng một người.
 *    Nếu người trùng đó đã là con của đúng bố/mẹ sắp chọn thì nêu rõ
 *    "trùng bố/mẹ" vì nối vào sẽ thành hai anh em giống hệt nhau.
 * Không hiện ID thô trong câu cảnh báo (chuẩn UI không hiển thị ID).
 */
export function branchLinkDuplicateWarnings(
  members: Member[],
  headId: string,
  fatherId = '',
  motherId = '',
): BranchLinkDuplicateWarning[] {
  const warnings: BranchLinkDuplicateWarning[] = [];
  const info = branchHeads(members).find((i) => i.head.id === headId);
  if (!info) return warnings;
  const byId = new Map(members.map((m) => [m.id, m]));
  const head = info.head;

  // --- 1. Trùng ID ---
  const idCount = new Map<string, number>();
  for (const m of members) idCount.set(m.id, (idCount.get(m.id) ?? 0) + 1);
  const checkIds = new Set<string>([...info.branchIds, fatherId, motherId].filter(Boolean));
  for (const id of checkIds) {
    const n = idCount.get(id) ?? 0;
    if (n < 2) continue;
    const person = byId.get(id);
    const isParent = id === fatherId || id === motherId;
    warnings.push({
      kind: isParent ? 'trung_id_bo_me' : 'trung_id',
      title: isParent ? 'Trùng ID bố/mẹ' : 'Trùng ID trong chi',
      detail: `ID của ${person ? tenDep(person) : 'một người'} đang có ${n} hồ sơ trùng nhau trong dữ liệu. Kiểm tra/xóa hồ sơ trùng trước khi nối.`,
    });
  }
  if (fatherId && motherId && fatherId === motherId) {
    warnings.push({
      kind: 'trung_id_bo_me',
      title: 'Trùng ID bố/mẹ',
      detail: 'Bố và mẹ sắp chọn đang là cùng một hồ sơ. Chọn lại mẹ là vợ của bố.',
    });
  }
  for (const [label, id] of [['Bố', fatherId], ['Mẹ', motherId]] as const) {
    if (id && info.branchIds.has(id)) {
      const person = byId.get(id);
      warnings.push({
        kind: 'trung_id_bo_me',
        title: 'Trùng ID bố/mẹ với người trong chi',
        detail: `${label} sắp chọn (${person ? tenDep(person) : ''}) đang nằm trong chính chi sắp nối. Chọn người ngoài chi.`,
      });
    }
  }
  // ID bố/mẹ cũ ghi sẵn ở đầu chi nhưng không hợp lệ (không tìm thấy hoặc
  // trỏ sai vai) — nối sẽ ghi đè, nhắc để Admin biết không phải nối trùng.
  if (fatherId && head.id_bo && head.id_bo !== fatherId && !hasValidParent(head, byId)) {
    warnings.push({
      kind: 'trung_id_bo_me',
      title: 'ID bố đã ghi sẵn không khớp',
      detail: `Hồ sơ ${tenDep(head)} đang ghi sẵn một ID bố không tìm thấy/không hợp lệ trên app. Nối sẽ ghi đè bằng bố vừa chọn.`,
    });
  }
  if (motherId && head.id_me && head.id_me !== motherId) {
    const oldMother = byId.get(head.id_me);
    if (!oldMother || oldMother.id_chong !== fatherId) {
      warnings.push({
        kind: 'trung_id_bo_me',
        title: 'ID mẹ đã ghi sẵn không khớp',
        detail: `Hồ sơ ${tenDep(head)} đang ghi sẵn một ID mẹ không phải vợ của bố vừa chọn. Nối sẽ ghi đè bằng mẹ vừa chọn.`,
      });
    }
  }

  // --- 2. Trùng tên + năm sinh + năm mất với người đã có trên app ---
  const outsideByKey = new Map<string, Member[]>();
  for (const m of members) {
    if (info.branchIds.has(m.id)) continue;
    const key = identityKey(m);
    if (!key) continue;
    const list = outsideByKey.get(key) ?? [];
    list.push(m);
    outsideByKey.set(key, list);
  }
  const seenBranchIds = new Set<string>();
  for (const m of members) {
    if (!info.branchIds.has(m.id) || seenBranchIds.has(m.id)) continue;
    seenBranchIds.add(m.id);
    const key = identityKey(m);
    const matches = key ? (outsideByKey.get(key) ?? []) : [];
    if (matches.length === 0) continue;
    const sameParents = matches.filter(
      (x) => fatherId && x.id_bo === fatherId && (!motherId || x.id_me === motherId),
    );
    const matchText = matches
      .map((x) => `${tenDep(x)} (Đời ${x.doi}, ${yearsText(x)})`)
      .join('; ');
    warnings.push({
      kind: sameParents.length > 0 ? 'trung_bo_me' : 'trung_ten_nam',
      title:
        sameParents.length > 0
          ? 'Trùng bố/mẹ và tên + năm sinh + năm mất'
          : 'Trùng tên + năm sinh + năm mất với người đã có trên app',
      detail:
        `${tenDep(m)} (${yearsText(m)}) trong chi trùng với ${matchText} đã có trên app.` +
        (sameParents.length > 0
          ? ' Người trùng đó đã là con của đúng bố/mẹ sắp chọn — nối vào sẽ thành hai người giống hệt nhau trong cùng nhà.'
          : ' Có thể là cùng một người bị nhập hai lần — kiểm tra trước khi nối.'),
    });
  }
  return warnings;
}
