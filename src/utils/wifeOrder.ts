import type { Member } from '../types/genealogy';

/** Đề xuất đổi thứ tự vợ: lưu toàn bộ danh sách ID vợ theo thứ tự mới. */
export const WIFE_ORDER_REQUEST_TYPE = 'doi_thu_tu_vo';
export const WIFE_ORDER_CHANGE_FIELD = '_wife_order';

export function moveWifeInOrder(ids: string[], wifeId: string, direction: -1 | 1): string[] {
  const from = ids.indexOf(wifeId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function encodeWifeOrder(ids: string[]): string {
  return JSON.stringify(ids);
}

export function decodeWifeOrder(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && !!id) : [];
  } catch {
    return [];
  }
}

export function wivesOfHusband(members: Member[], husbandId: string): Member[] {
  return members
    .filter((m) => m.vai_tro === 'vo_dau' && m.id_chong === husbandId)
    .sort((a, b) => a.thu_tu - b.thu_tu || a.id.localeCompare(b.id));
}

/**
 * Dựng các hàng vợ theo đúng thứ tự đề xuất, chuẩn hoá thu_tu 1..N.
 * Chỉ đổi thu_tu/version; ID, id_me của con, ghi chú và xác nhận giữ nguyên.
 */
export function wifeOrderRows(members: Member[], husbandId: string, orderedIds: string[]): Member[] {
  const current = wivesOfHusband(members, husbandId);
  const currentIds = current.map((m) => m.id);
  const sameSet =
    orderedIds.length === currentIds.length &&
    new Set(orderedIds).size === orderedIds.length &&
    orderedIds.every((id) => currentIds.includes(id));
  if (!sameSet) {
    throw new Error('Danh sách vợ đã thay đổi từ lúc gửi đề xuất. Cần từ chối đề xuất này và gửi lại thứ tự mới.');
  }
  const byId = new Map(current.map((m) => [m.id, m]));
  return orderedIds.map((id, index) => {
    const wife = byId.get(id)!;
    return { ...wife, thu_tu: index + 1, version: (wife.version || 1) + 1 };
  });
}
