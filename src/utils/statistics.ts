import type { Member } from '../types/genealogy';
import { isPrintVisible } from './printVisibility';

export interface GenerationStats {
  xuat_dinh: number;
  vo_dau: number;
  con_gai: number;
}

export interface GenealogyStatistics {
  total: number;
  alive: number;
  deceased: number;
  martyrs: Member[];
  /** Tổng theo cột, cộng dồn từ từng đời — không ghi cứng số. */
  totals: GenerationStats;
  /** Đã mất theo cột (người hiển thị); cộng 3 cột = deceased. */
  deceasedTotals: GenerationStats;
  /** Còn sống theo cột (người hiển thị); cộng 3 cột = alive. */
  aliveTotals: GenerationStats;
  byGeneration: [number, GenerationStats][];
}

function isMartyr(m: Member): boolean {
  return (m.ghi_chu || '').includes('LIỆT SỸ');
}

/**
 * Thống kê CHỈ người hiển thị trên phả đồ (22/12/2026):
 * người bỏ tích hiển thị (hien_thi_in=false) không tính vào bất kỳ số nào,
 * để khớp số người trên màn hình phả đồ. Dữ liệu gốc giữ nguyên.
 * Bất biến phải luôn đúng:
 * - totals.xuat_dinh + totals.vo_dau + totals.con_gai === total
 * - tổng các hàng đời === total
 * - alive + deceased === total
 * - mỗi cột: aliveTotals + deceasedTotals === totals (23/12/2026:
 *   thêm hàng Đã mất và Còn sống ngay dưới hàng Tổng)
 */
export function computeStatistics(members: Member[]): GenealogyStatistics {
  const byGeneration = new Map<number, GenerationStats>();
  let alive = 0;
  let deceased = 0;
  const martyrs: Member[] = [];
  const aliveTotals: GenerationStats = { xuat_dinh: 0, vo_dau: 0, con_gai: 0 };
  const deceasedTotals: GenerationStats = { xuat_dinh: 0, vo_dau: 0, con_gai: 0 };

  const visible = members.filter(isPrintVisible);
  for (const m of visible) {
    const isAlive = m.trang_thai === 'con_song';
    if (isAlive) alive++;
    else deceased++;
    if (isMartyr(m)) martyrs.push(m);
    if (!byGeneration.has(m.doi)) {
      byGeneration.set(m.doi, { xuat_dinh: 0, vo_dau: 0, con_gai: 0 });
    }
    const g = byGeneration.get(m.doi)!;
    const byStatus = isAlive ? aliveTotals : deceasedTotals;
    if (m.vai_tro === 'xuat_dinh') { g.xuat_dinh++; byStatus.xuat_dinh++; }
    else if (m.vai_tro === 'vo_dau') { g.vo_dau++; byStatus.vo_dau++; }
    else { g.con_gai++; byStatus.con_gai++; }
  }

  martyrs.sort(
    (a, b) => a.doi - b.doi || (a.nam_sinh || '').localeCompare(b.nam_sinh || ''),
  );

  const totals: GenerationStats = { xuat_dinh: 0, vo_dau: 0, con_gai: 0 };
  for (const g of byGeneration.values()) {
    totals.xuat_dinh += g.xuat_dinh;
    totals.vo_dau += g.vo_dau;
    totals.con_gai += g.con_gai;
  }

  return {
    total: visible.length,
    alive,
    deceased,
    martyrs,
    totals,
    deceasedTotals,
    aliveTotals,
    byGeneration: [...byGeneration.entries()].sort((a, b) => a[0] - b[0]),
  };
}
