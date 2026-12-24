import type { Member } from '../types/genealogy';

/** Mặc định mọi người đều hiện; chỉ false mới ẩn khỏi phả đồ online + file in. */
export const isPrintVisible = (m: Pick<Member, 'hien_thi_in'>) => m.hien_thi_in !== false;

/**
 * Tập người đưa vào phả đồ online và 2 bản in (anh Hán 17/12/2026).
 * - Người bỏ tích không xuất hiện trên cây online lẫn file in; dữ liệu gốc
 *   giữ nguyên để còn hiện trong chi tiết quan hệ/danh sách ẩn.
 * - Con/cháu vẫn tích không bị mất: id_bo nối lên tổ tiên gần nhất còn hiện.
 * - Vợ vẫn tích nhưng chồng bị ẩn: thành ô con dâu riêng nối từ đời trước.
 * - Mẹ bị ẩn: bỏ id_me trong bản sao hiển thị, con vẫn nối theo bố/tổ tiên.
 */
export function membersForDisplay(members: Member[]): Member[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const visible = new Set(members.filter(isPrintVisible).map((m) => m.id));
  const nearestVisibleAncestor = (startId: string): string => {
    let cur = byId.get(startId);
    const seen = new Set<string>();
    while (cur && !visible.has(cur.id) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = cur.id_bo ? byId.get(cur.id_bo) : undefined;
    }
    return cur && visible.has(cur.id) ? cur.id : '';
  };
  return members.filter(isPrintVisible).map((m) => {
    let next = m;
    if (m.id_bo && !visible.has(m.id_bo)) {
      next = { ...next, id_bo: nearestVisibleAncestor(m.id_bo) };
    }
    if (m.id_me && !visible.has(m.id_me)) next = { ...next, id_me: '' };
    if (m.vai_tro === 'vo_dau' && m.id_chong && !visible.has(m.id_chong)) {
      const husband = byId.get(m.id_chong);
      const anchor = husband?.id_bo ? nearestVisibleAncestor(husband.id_bo) : '';
      next = anchor
        ? { ...next, id_chong: '', id_bo: anchor }
        : { ...next, vai_tro: 'con_gai', id_chong: '', id_bo: '' };
    }
    return next;
  });
}


export interface HiddenPrintRow {
  member: Member;
  relation: string;
  birthYear: string;
  deathYear: string;
  deathAnniversary: string;
}

const yearOf = (value: string) => value.match(/(?:^|\D)((?:1[0-9]|20)\d{2})(?:\D|$)/)?.[1] ?? '';

/** Danh sách người bỏ tích hiển thị in, xếp đời -> thứ tự -> tên. Không suy diễn lý do ẩn. */
export function hiddenPrintRows(members: Member[]): HiddenPrintRow[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return members
    .filter((m) => m.hien_thi_in === false)
    .sort((a, b) => a.doi - b.doi || a.thu_tu - b.thu_tu || a.ho_ten.localeCompare(b.ho_ten, 'vi'))
    .map((member) => {
      const husband = member.id_chong ? byId.get(member.id_chong) : undefined;
      const father = member.id_bo ? byId.get(member.id_bo) : undefined;
      const mother = member.id_me ? byId.get(member.id_me) : undefined;
      const relation = member.vai_tro === 'vo_dau'
        ? husband ? `Vợ của ${husband.ho_ten}` : 'Con dâu chưa rõ chồng'
        : member.vai_tro === 'con_gai'
          ? father ? `Con gái của ${father.ho_ten}` : mother ? `Con gái của ${mother.ho_ten}` : 'Con gái'
          : father ? `Con của ${father.ho_ten}` : mother ? `Con của ${mother.ho_ten}` : '';
      return {
        member,
        relation,
        birthYear: yearOf(member.nam_sinh),
        deathYear: yearOf(member.ngay_mat),
        deathAnniversary: member.ngay_gio_am.trim(),
      };
    });
}

/** Tên cũ cho bản in; cùng chuẩn ẩn online + in. */
export const membersForPrint = membersForDisplay;
/** Cây online dùng cùng tập hiển thị với bản in. */
export const membersForTree = membersForDisplay;
