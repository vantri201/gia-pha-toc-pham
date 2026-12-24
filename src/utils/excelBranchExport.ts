// Xuất Excel theo chi / nhánh, đúng định dạng file mẫu đơn giản
// (sheet Dien_gia_pha cột vàng điền tay / cột xanh tự hiện + Huong_dan +
// Danh_sach_chon) để nhập ngược lại bằng chính luồng "Nhập gia phả từ
// Excel mẫu đơn giản" (parseGiaPhaRows trong excelImport.ts).
//
// Khác file mẫu trống ở 1 điểm bắt buộc: cột mã người và Tên bố/mẹ/chồng ghi
// GIÁ TRỊ THẬT, không để công thức. Công thức mã người của mẫu trống đánh số
// lại theo thứ tự dòng trong từng đời, nên nhánh bắt đầu từ đời 5 sẽ bị
// đổi mã người và đứt quan hệ bố/mẹ/chồng. Ghi giá trị thật thì nhập vào cây
// trống giữ nguyên mã người + quan hệ; nhập vào cây đã có người trùng mã người, app
// tự cấp mã người mới và giữ quan hệ (xem parseSimpleExcelRows).
import type { Cell } from 'write-excel-file/browser';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Member } from '../types/genealogy';
import { boDau } from './lineage';

export const BRANCH_SHEET = 'Dien_gia_pha';
export const GUIDE_SHEET = 'Huong_dan';
export const PICK_SHEET = 'Danh_sach_chon';

/** Đúng 17 cột của file mẫu đơn giản, đúng thứ tự. */
export const BRANCH_HEADERS = [
  'Mã người (tự sinh)',
  'Họ tên',
  'Vai trò',
  'Giới tính\n(tự nhảy)',
  'Đời\n(tự nhảy)',
  'Thứ tự\n(con thứ / vợ thứ)',
  'Mã bố\n(bấm chọn)',
  'Tên bố\n(tự hiện)',
  'Mã mẹ\n(bấm chọn)',
  'Tên mẹ\n(tự hiện)',
  'Mã chồng\n(bấm chọn)',
  'Tên chồng\n(tự hiện)',
  'Năm sinh',
  'Năm mất',
  'Ngày giỗ âm\n(ngày/tháng)',
  'Ghi chú',
  'Kiểm tra\n(trống là đạt)',
] as const;

/** Cột xanh (tự hiện, không sửa): mã người, Đời, Tên bố/mẹ/chồng, Kiểm tra. */
const GREEN_COLS = new Set([0, 3, 4, 7, 9, 11, 16]);
/** Dòng dữ liệu đầu tiên của form mới: dòng 1 Đời bắt đầu, dòng 3 tiêu đề. */
export const BRANCH_FIRST_DATA_ROW = 4;
/** Luôn chừa ít nhất 200 dòng trống có công thức để thêm người. */
export function branchCapacity(sel: BranchSelection): number {
  return Math.max(200, sel.members.length + 200);
}
export const BRANCH_COLUMN_WIDTHS = [14, 24, 16, 11, 7, 13, 13, 20, 13, 20, 13, 20, 10, 10, 13, 26, 24];

const HEADER_YELLOW = '#FFD966';
const HEADER_GREEN = '#A9D08E';
const CELL_YELLOW = '#FFF2CC';
const CELL_GREEN = '#E2EFDA';
const CELL_RED_LOCKED = '#F8696B';

export interface BranchSelection {
  /** Người trong nhánh, thứ tự: người đầu nhánh → vợ → con cháu (DFS). */
  members: Member[];
  /** Người đầu nhánh (bố/mẹ ngoài nhánh đã bỏ trống khi xuất). */
  roots: Member[];
  /** Đời bắt đầu nhánh. */
  startDoi: number;
}

const byThuTu = (a: Member, b: Member) => (a.thu_tu || 0) - (b.thu_tu || 0) || a.ho_ten.localeCompare(b.ho_ten, 'vi');

/**
 * Gom 1 nhánh từ các người đầu nhánh: chính họ + vợ của họ + con cháu
 * (nối theo Mã bố) + vợ của con cháu + con dâu chưa rõ chồng neo vào
 * người trong nhánh (vai vo_dau, chưa có Mã chồng, Mã bố là người neo).
 */
export function collectBranch(members: Member[], roots: Member[]): BranchSelection {
  const childrenOf = new Map<string, Member[]>();
  const wivesOf = new Map<string, Member[]>();
  const anchoredDaughtersInLaw = new Map<string, Member[]>();
  for (const m of members) {
    if (m.vai_tro === 'vo_dau') {
      if (m.id_chong) {
        const list = wivesOf.get(m.id_chong) ?? [];
        list.push(m);
        wivesOf.set(m.id_chong, list);
      } else if (m.id_bo) {
        const list = anchoredDaughtersInLaw.get(m.id_bo) ?? [];
        list.push(m);
        anchoredDaughtersInLaw.set(m.id_bo, list);
      }
    } else if (m.id_bo) {
      const list = childrenOf.get(m.id_bo) ?? [];
      list.push(m);
      childrenOf.set(m.id_bo, list);
    }
  }
  for (const list of [...childrenOf.values(), ...wivesOf.values(), ...anchoredDaughtersInLaw.values()]) {
    list.sort(byThuTu);
  }

  const out: Member[] = [];
  const seen = new Set<string>();
  const visit = (m: Member) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    out.push(m);
    // Vợ ngay sau chồng, rồi con dâu chưa rõ chồng neo vào nhà này,
    // sau đó mới tới từng người con (kèm nhà của người con đó).
    for (const w of wivesOf.get(m.id) ?? []) {
      if (!seen.has(w.id)) {
        seen.add(w.id);
        out.push(w);
      }
    }
    for (const d of anchoredDaughtersInLaw.get(m.id) ?? []) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        out.push(d);
      }
    }
    for (const c of childrenOf.get(m.id) ?? []) visit(c);
  };
  const realRoots = roots.filter((r) => r.vai_tro !== 'vo_dau');
  for (const r of realRoots) visit(r);
  // Con dâu chưa rõ chồng được chọn làm gốc riêng (xuất tổng) vẫn phải vào file.
  for (const r of roots.filter((x) => x.vai_tro === 'vo_dau')) {
    if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
  }
  return {
    members: out,
    roots: realRoots,
    startDoi: realRoots.length ? Math.min(...realRoots.map((r) => r.doi)) : 0,
  };
}

/** Nhánh theo 1 người đầu nhánh. */
export function collectBranchFromPerson(members: Member[], rootId: string): BranchSelection {
  const root = members.find((m) => m.id === rootId);
  if (!root || root.vai_tro === 'vo_dau') return { members: [], roots: [], startDoi: 0 };
  return collectBranch(members, [root]);
}

/**
 * Nhánh theo đời bắt đầu: mọi người (không phải vợ/dâu) ở đời đó làm
 * đầu nhánh, kèm vợ + con cháu của họ. Vợ ở cùng đời đi theo chồng.
 */
export function collectBranchFromGeneration(members: Member[], doi: number): BranchSelection {
  const roots = members
    .filter((m) => m.doi === doi && m.vai_tro !== 'vo_dau')
    .sort((a, b) => (a.id_bo || '').localeCompare(b.id_bo || '') || byThuTu(a, b));
  return collectBranch(members, roots);
}

/** Xuất tổng: mọi người trong app, kể cả chi chưa nối và con dâu chưa rõ chồng. */
export function collectAllMembers(members: Member[]): BranchSelection {
  const ids = new Set(members.map((m) => m.id));
  const minDoi = members.length ? Math.min(...members.map((m) => m.doi)) : 1;
  const roots = members.filter(
    (m) =>
      m.doi === minDoi ||
      (m.vai_tro !== 'vo_dau' && (!m.id_bo || !ids.has(m.id_bo))) ||
      (m.vai_tro === 'vo_dau' && !m.id_chong && (!m.id_bo || !ids.has(m.id_bo))),
  );
  const sel = collectBranch(members, roots);
  if (sel.members.length < members.length) {
    const seen = new Set(sel.members.map((m) => m.id));
    for (const m of members) if (!seen.has(m.id)) sel.members.push(m);
  }
  return { ...sel, startDoi: minDoi };
}

function vaiTroLabel(m: Member): string {
  if (m.vai_tro === 'vo_dau') return m.id_chong ? 'Vợ' : 'Con dâu chưa rõ chồng';
  if (m.vai_tro === 'con_gai') return 'Con gái';
  return m.doi === 1 ? 'Cụ Tổ' : 'Con trai';
}

/** Giá trị thô 17 cột cho 1 người; quan hệ trỏ ra ngoài nhánh để trống. */
export function branchRowValues(m: Member, inBranch: Map<string, Member>): (string | number)[] {
  const ref = (id: string) => (id && inBranch.has(id) ? id : '');
  const refName = (id: string) => (id && inBranch.has(id) ? inBranch.get(id)!.ho_ten : '');
  // Vợ/con dâu: mẹ đẻ ở ngoại, không nối Bố/Mẹ — cột Mã bố và Mã mẹ
  // luôn để trống, không ghi chữ chưa gán. Con dâu chưa rõ chồng cũng
  // để trống cả Bố/Mẹ/Chồng (đời giữ ở cột Đời, xem buildBranchWorkbook).
  const idBo = m.vai_tro === 'vo_dau' ? '' : ref(m.id_bo);
  const idMe = m.vai_tro === 'vo_dau' ? '' : ref(m.id_me);
  const idChong = m.vai_tro === 'vo_dau' ? ref(m.id_chong) : '';
  return [
    m.id,
    m.ho_ten,
    vaiTroLabel(m),
    m.vai_tro === 'xuat_dinh' ? 'Nam' : 'Nữ',
    m.doi,
    m.thu_tu || 1,
    idBo,
    idBo ? refName(idBo) : '',
    idMe,
    idMe ? refName(idMe) : '',
    idChong,
    idChong ? refName(idChong) : '',
    m.nam_sinh || '',
    m.ngay_mat || '',
    m.ngay_gio_am || '',
    m.ghi_chu || '',
    '',
  ];
}

/** Số người sẽ mất thông tin khi qua mẫu đơn giản (mẫu không có các cột này). */
export function branchExportLosses(sel: BranchSelection): string[] {
  const ms = sel.members;
  const count = (f: (m: Member) => boolean) => ms.filter(f).length;
  const losses: string[] = [];
  const deadNoDate = count((m) => m.trang_thai === 'da_mat' && !m.ngay_mat && !m.ngay_gio_am);
  if (deadNoDate) {
    losses.push(
      `${deadNoDate} người đã mất nhưng chưa có năm mất/ngày giỗ: mẫu đơn giản không có cột Trạng thái nên nhập lại sẽ thành Còn sống. Bổ sung năm mất hoặc ngày giỗ trước khi gửi file nếu cần giữ đúng.`,
    );
  }
  const extra = count(
    (m) =>
      Boolean(m.biet_danh || m.noi_an_tang || m.so_dien_thoai || m.dia_chi || m.nghe_nghiep || m.thong_tin_chong || m.link_ban_do) ||
      m.hien_thi_in === false,
  );
  if (extra) {
    losses.push(
      `${extra} người có biệt danh / nơi an táng / điện thoại / địa chỉ / nghề nghiệp / ẩn hiển thị: mẫu đơn giản không có các cột này nên không đi theo file. Cần bản đầy đủ thì dùng khung Sao lưu đầy đủ ở trên.`,
    );
  }
  return losses;
}

export interface BranchExportMeta {
  /** Mô tả nhánh, vd "Nhánh ông NGUYỄN VĂN A" hoặc "Từ đời 5". */
  title: string;
  exportedAt: Date;
}

/** Dòng hướng dẫn (sheet Huong_dan), kèm thông tin nhánh + đời bắt đầu. */
export function branchGuideLines(members: Member[], sel: BranchSelection, meta: BranchExportMeta): string[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const date = meta.exportedAt.toLocaleDateString('vi-VN');
  const rootLines = sel.roots.map((r) => {
    const bo = r.id_bo ? byId.get(r.id_bo) : undefined;
    const me = r.id_me ? byId.get(r.id_me) : undefined;
    const outside = [
      bo ? `bố ${bo.ho_ten} (đời ${bo.doi})` : '',
      me ? `mẹ ${me.ho_ten}` : '',
    ].filter(Boolean);
    return `• Đầu nhánh: ${r.ho_ten} — đời ${r.doi}${outside.length ? `; ${outside.join(', ')} ở ngoài nhánh nên cột Mã bố/mẹ để trống trong file` : ''}.`;
  });
  return [
    `XUẤT EXCEL THEO CHI / NHÁNH — ${meta.title}`,
    `Đời bắt đầu nhánh: ${sel.startDoi} · Số người trong file: ${sel.members.length} · Ngày xuất: ${date}`,
    ...rootLines,
    '',
    '🟨 VÀNG: điền tay / bấm chọn.  🟩 XANH: công thức tự nhảy — không gõ, không sửa (mã người, Tên bố, Tên mẹ, Tên chồng, Kiểm tra).  🟥 ĐỎ: ô đã khóa, không điền, không bấm chọn.',
    'Chọn Vai trò trước: ô Mã bố/mẹ/chồng không thuộc vai trò đó tự đỏ và khóa; ô thuộc vai trò mở vàng để bấm chọn. Cụ Tổ đỏ cả Mã bố/mẹ/chồng; Vợ/con dâu đỏ Mã bố/mẹ; Con trai/con gái đỏ Mã chồng.',
    'Giới tính tự nhảy theo Vai trò và đã khóa xanh: Cụ Tổ/Con trai = Nam; Con gái/Vợ/Con dâu = Nữ. Không gõ cột Giới tính.',
    'Khai theo từng nhà: chồng → vợ → các con; đời sau con trai lại khai vợ → các con của nhà đó. Luôn khai bố/chồng ở dòng trên trước con/vợ. Excel có lộn xộn, lên app vẫn tự sắp con mẹ cả bên trái, mẹ thứ bên phải, trong cùng mẹ theo tuổi khi đủ năm sinh.',
    'Cột Kiểm tra tự báo: giới tính lệch vai trò, trùng ID/tên+năm, trùng thứ tự vợ trong cùng nhà/trùng thứ tự con cùng bố, Mã bố/mẹ/chồng sai giới tính/vai trò/đời hoặc tự trỏ chính mình, mẹ không phải vợ của bố, năm mất trước năm sinh, năm ở tương lai, ngày giỗ âm sai ngày/tháng.',
    `1) Ô B1 sheet Dien_gia_pha là Đời bắt đầu nhánh (${sel.startDoi}). Trưởng họ điền 1; trưởng chi điền đời đầu chi và Mã bố/mẹ ở cây tổng đời trước vào dòng đầu chi để nối nhánh.`,
    '2) Chọn Vai trò xong mới bấm chọn Mã bố/mẹ/chồng ở ô vàng còn mở; ô đỏ đã khóa theo vai trò, không chọn/gán được. Tên bên cạnh tự hiện. Sheet Danh_sach_chon đã ẩn và tự cập nhật, không cần mở/sửa.',
    '',
    'CÁCH NHẬP LẠI VÀO APP',
    'Admin → Xuất / Nhập → mục "Nhập gia phả từ Excel mẫu đơn giản" → Chọn file Excel đã điền. App chỉ THÊM người mới, xem lại ở màn hình So sánh trước khi lưu.',
    'Nhập vào cây trống: giữ nguyên mã người, đời và quan hệ bố/mẹ/chồng như trong file.',
    'Nhập vào cây đã có những người này (trùng mã người): app tự cấp mã người mới cho cả file và giữ nguyên quan hệ — sẽ thành một nhánh riêng, không ghi đè người cũ.',
    'Người đầu nhánh không có Mã bố trong file nên khi nhập sẽ nằm ở hàng "Chưa nối"; nối lại vào bố ở cây chính bằng chức năng nối/gán bố như thường.',
    '',
    'QUY TẮC SỬA / THÊM NGƯỜI TRONG FILE NÀY',
    '• Người đã có trong file giữ nguyên mã người thật để không đứt quan hệ. Không sửa ID/Đời xanh của người đã có.',
    '• Thêm người mới ở dòng trống cuối: điền cột vàng, mã người + Đời tự sinh; vợ tự sinh {Mã chồng}_V{thứ}. Không sắp xếp lại dòng, không xóa dòng ở giữa.',
    '• Vợ: Vai trò = Vợ, Thứ tự = vợ thứ mấy, bấm chọn Mã chồng; Mã bố và Mã mẹ để trống (mẹ đẻ ở ngoại, không cần nối mẹ). Con trai/con gái: Thứ tự = con thứ mấy, bấm chọn Mã bố và Mã mẹ (nhà nhiều vợ chọn đúng mẹ), Mã chồng để trống; Đời tự nhảy. Cụ Tổ: Mã bố, Mã mẹ và Mã chồng đều để trống.',
    '• Con dâu chưa rõ chồng: Vai trò = Con dâu chưa rõ chồng, để trống cả Mã bố, Mã mẹ và Mã chồng; gõ số Đời của bà vào cột Đời.',
    '• Thiếu thông tin nào để trống ô đó. Ngày giỗ ghi âm lịch dạng ngày/tháng, ví dụ 15/8. Điền ngày giỗ thì app tự hiểu người đã mất.',
    '• Không đổi tên cột, không xoá dòng tiêu đề. Lưu dạng .xlsx rồi tải lên app.',
    '',
    'LƯU Ý PHẠM VI FILE',
    'File nhánh theo mẫu đơn giản chỉ mang: họ tên, vai trò, giới tính, đời, thứ tự, bố/mẹ/chồng, năm sinh, năm mất, ngày giỗ, ghi chú.',
    ...branchExportLosses(sel).map((l) => `• ${l}`),
    'Đây là file chia sẻ / bổ sung theo chi, không thay bản sao lưu đầy đủ (bản sao lưu đầy đủ).',
  ];
}

const bordered = { borderColor: '#D9D9D9', borderStyle: 'thin' as const };

function headerCell(title: string, col: number): Cell {
  return {
    value: title,
    type: String,
    fontWeight: 'bold',
    backgroundColor: GREEN_COLS.has(col) ? HEADER_GREEN : HEADER_YELLOW,
    align: col === 1 || col === 15 ? 'left' : 'center',
    wrap: true,
    ...bordered,
  };
}

function dataCell(value: string | number, col: number, backgroundColor?: string): Cell {
  const style = {
    backgroundColor: backgroundColor ?? (GREEN_COLS.has(col) ? CELL_GREEN : CELL_YELLOW),
    align: col === 1 || col === 7 || col === 9 || col === 11 || col === 15 ? ('left' as const) : ('center' as const),
    wrap: col === 15,
    ...bordered,
  };
  if (typeof value === 'number') return { value, type: Number, ...style };
  return { value, type: String, format: '@', ...style };
}

function formulaCell(formula: string, col: number, backgroundColor = CELL_GREEN): Cell {
  return {
    value: formula.replace(/^=/, ''),
    type: 'Formula',
    backgroundColor,
    align: col === 7 || col === 9 || col === 11 || col === 16 ? 'left' : 'center',
    wrap: col === 16,
    ...bordered,
  } as Cell;
}

const FIRST = BRANCH_FIRST_DATA_ROW;
export function genderFormula(row: number): string {
  return `=IF(C${row}="","",IF(OR(C${row}="Cụ Tổ",C${row}="Con trai"),"Nam","Nữ"))`;
}
function doiFormula(row: number): string {
  // Vợ theo đời chồng; con dâu chưa rõ chồng không có Bố/Chồng để suy đời
  // nên để trống cho người điền gõ số Đời (người đã có trong file xuất giữ
  // số đời ghi sẵn, xem buildBranchWorkbook).
  return `=IF(B${row}="","",IF($B$1="","",IF(OR(C${row}="Vợ",C${row}="Con dâu chưa rõ chồng"),IF(K${row}="","",IFERROR(VLOOKUP(K${row},$A$${FIRST}:$E$9999,5,FALSE),IFERROR(VALUE(MID(K${row},2,FIND("_",K${row})-2)),""))),IF(G${row}="",$B$1,IFERROR(VLOOKUP(G${row},$A$${FIRST}:$E$9999,5,FALSE)+1,IFERROR(VALUE(MID(G${row},2,FIND("_",G${row})-2))+1,$B$1))))))`;
}
function nameFormula(row: number, refCol: 'G' | 'I' | 'K'): string {
  return `=IF(${refCol}${row}="","",IFERROR(VLOOKUP(${refCol}${row},$A$${FIRST}:$B$9999,2,FALSE),"Không thấy mã"))`;
}
function newIdFormula(row: number): string {
  return `=IF(B${row}="","",IF(C${row}="Vợ",IF(OR(K${row}="",F${row}=""),"",K${row}&"_V"&F${row}),IF(E${row}="","","D"&E${row}&"_"&TEXT(1000+COUNTIFS($B$${FIRST}:B${row},"<>",$E$${FIRST}:E${row},E${row},$C$${FIRST}:C${row},"<>Vợ"),"000"))))`;
}
function checkFormula(row: number, end: number): string {
  const r = row;
  const A = `$A$${FIRST}:$A$${end}`, B = `$B$${FIRST}:$B$${end}`, C = `$C$${FIRST}:$C$${end}`;
  const F = `$F$${FIRST}:$F$${end}`, G = `$G$${FIRST}:$G$${end}`, K = `$K$${FIRST}:$K$${end}`;
  const M = `$M$${FIRST}:$M$${end}`, N = `$N$${FIRST}:$N$${end}`;
  const look = (ref: string, col: number) => `IFERROR(VLOOKUP(${ref}${r},$A$${FIRST}:$K$${end},${col},FALSE),"")`;
  const year = (col: string) => `IF(ISNUMBER(${col}${r}),${col}${r},IFERROR(VALUE(RIGHT(TRIM(${col}${r}&""),4)),0))`;
  return `=IF(B${r}="","",` +
    `IF($B$1="","Thiếu Đời bắt đầu nhánh. ","")&` +
    `IF(AND(ROW()=${FIRST},E${r}<>$B$1),"Đời đầu chi phải bằng Đời bắt đầu nhánh. ","")&` +
    `IF(AND(E${r}<>"",E${r}<$B$1),"Đời nhỏ hơn Đời bắt đầu nhánh. ","")&` +
    `IF(AND(ROW()=${FIRST},$B$1>1,G${r}="",I${r}=""),"Đầu chi thiếu Mã bố/mẹ ở cây tổng. ","")&` +
    `IF(AND(A${r}<>"",COUNTIF(${A},A${r})>1),"Trùng mã người. ","")&` +
    `IF(C${r}="","Thiếu vai trò. ","")&` +
    `IF(AND(C${r}<>"",D${r}<>IF(OR(C${r}="Cụ Tổ",C${r}="Con trai"),"Nam","Nữ")),"Giới tính lệch Vai trò: Cụ Tổ/Con trai phải Nam, Con gái/Vợ/Con dâu phải Nữ. ","")&` +
    `IF(AND(C${r}="Cụ Tổ",$B$1<>1),"Cụ Tổ chỉ ở Đời bắt đầu nhánh 1. ","")&` +
    `IF(AND(C${r}="Cụ Tổ",COUNTIF(${C},"Cụ Tổ")>1),"Trùng Cụ Tổ, chỉ có một Cụ Tổ. ","")&` +
    `IF(E${r}="","Thiếu đời. ","")&` +
    `IF(F${r}="","Thiếu thứ tự. ","")&` +
    `IF(AND(F${r}<>"",OR(F${r}<1,F${r}<>INT(F${r}))),"Thứ tự phải là số nguyên từ 1. ","")&` +
    `IF(AND(C${r}="Vợ",K${r}<>"",COUNTIFS(${K},K${r},${F},F${r},${C},"Vợ")>1),"Trùng thứ tự vợ trong cùng nhà. ","")&` +
    `IF(AND(G${r}<>"",COUNTIFS(${G},G${r},${F},F${r})>1),"Trùng thứ tự con cùng bố. ","")&` +
    `IF(AND(C${r}="Vợ",K${r}=""),"Thiếu Mã chồng. ","")&` +
    `IF(AND(C${r}="Vợ",K${r}<>"",F${r}<>"",A${r}<>K${r}&"_V"&F${r}),"Mã vợ phải là Mã chồng_V thứ tự. ","")&` +
    `IF(AND(OR(C${r}="Vợ",C${r}="Con dâu chưa rõ chồng"),OR(G${r}<>"",I${r}<>"")),"Vợ/con dâu để trống Mã bố và Mã mẹ. ","")&` +
    `IF(AND(C${r}<>"Vợ",C${r}<>"Con dâu chưa rõ chồng",C${r}<>"",K${r}<>""),"Con trai/con gái/Cụ Tổ để trống Mã chồng. ","")&` +
    `IF(AND(C${r}="Cụ Tổ",OR(G${r}<>"",I${r}<>"")),"Cụ Tổ để trống Mã bố và Mã mẹ. ","")&` +
    `IF(AND(C${r}<>"Vợ",C${r}<>"Con dâu chưa rõ chồng",C${r}<>"Cụ Tổ",C${r}<>"",ROW()>${FIRST},G${r}=""),"Thiếu Mã bố. ","")&` +
    `IF(OR(AND(G${r}<>"",G${r}=A${r}),AND(I${r}<>"",I${r}=A${r}),AND(K${r}<>"",K${r}=A${r})),"Mã bố/mẹ/chồng không được trỏ chính mình. ","")&` +
    `IF(AND(G${r}<>"",G${r}=I${r},${look('G', 4)}="Nam"),"Trùng Mã bố/mẹ. ","")&` +
    `IF(AND(G${r}<>"",${look('G', 2)}<>"",${look('G', 4)}<>"Nam",NOT(AND(${look('G', 3)}="Con gái",G${r}=I${r}))),"Mã bố phải là Nam. ","")&` +
    `IF(AND(G${r}<>"",OR(${look('G', 3)}="Vợ",${look('G', 3)}="Con dâu chưa rõ chồng")),"Mã bố không được là Vợ/con dâu. ","")&` +
    `IF(AND(G${r}<>"",${look('G', 5)}<>"",E${r}<>${look('G', 5)}+1),"Đời phải bằng đời bố + 1. ","")&` +
    `IF(AND(I${r}<>"",${look('I', 2)}<>"",NOT(AND(I${r}=G${r},${look('I', 3)}="Con gái")),OR(${look('I', 4)}<>"Nữ",${look('I', 3)}<>"Vợ")),"Mã mẹ phải là Vợ (Nữ) của bố. ","")&` +
    `IF(AND(I${r}<>"",G${r}<>"",I${r}<>G${r},${look('I', 2)}<>"",${look('I', 11)}<>G${r}),"Mẹ không phải vợ của bố đã chọn. ","")&` +
    `IF(AND(I${r}<>"",${look('I', 5)}<>"",E${r}<>${look('I', 5)}+1),"Đời phải bằng đời mẹ + 1. ","")&` +
    `IF(AND(K${r}<>"",${look('K', 2)}<>"",OR(${look('K', 4)}<>"Nam",${look('K', 3)}="Vợ",${look('K', 3)}="Con dâu chưa rõ chồng")),"Mã chồng phải là Nam, không phải Vợ/con dâu. ","")&` +
    `IF(AND(K${r}<>"",${look('K', 5)}<>"",E${r}<>${look('K', 5)}),"Vợ phải cùng đời chồng. ","")&` +
    `IF(AND(B${r}<>"",OR(M${r}<>"",N${r}<>""),COUNTIFS(${B},B${r},${M},M${r},${N},N${r})>1),"Trùng tên+năm sinh+năm mất. ","")&` +
    `IF(AND(M${r}<>"",OR(${year('M')}<1000,${year('M')}>YEAR(TODAY()))),"Năm sinh sai hoặc ở tương lai. ","")&` +
    `IF(AND(N${r}<>"",OR(${year('N')}<1000,${year('N')}>YEAR(TODAY()))),"Năm mất sai hoặc ở tương lai. ","")&` +
    `IF(AND(M${r}<>"",N${r}<>"",${year('N')}<${year('M')}),"Năm mất trước năm sinh. ","")&` +
    `IF(AND(O${r}<>"",IFERROR(OR(VALUE(LEFT(O${r},FIND("/",O${r})-1))<1,VALUE(LEFT(O${r},FIND("/",O${r})-1))>30,VALUE(MID(O${r},FIND("/",O${r})+1,2))<1,VALUE(MID(O${r},FIND("/",O${r})+1,2))>12),TRUE)),"Ngày giỗ âm ghi ngày/tháng, ngày 1-30, tháng 1-12. ","")&` +
    `IF(AND(G${r}<>"",IFERROR(MATCH(G${r},${A},0),0)>ROW()-${FIRST - 1}),"Mã bố ở dòng dưới, khai bố trước con. ","")&` +
    `IF(AND(I${r}<>"",IFERROR(MATCH(I${r},${A},0),0)>ROW()-${FIRST - 1}),"Mã mẹ ở dòng dưới, khai mẹ trước con. ","")&` +
    `IF(AND(K${r}<>"",IFERROR(MATCH(K${r},${A},0),0)>ROW()-${FIRST - 1}),"Mã chồng ở dòng dưới, khai chồng trước vợ. ","")&` +
    `IF(H${r}="Không thấy mã","Mã bố không thấy trong file, chọn lại. ","")&` +
    `IF(J${r}="Không thấy mã","Mã mẹ không thấy trong file, chọn lại. ","")&` +
    `IF(L${r}="Không thấy mã","Mã chồng không thấy trong file, chọn lại. ",""))`;
}

/** 3 sheet đúng form Excel mới nhất, sẵn sàng đưa cho write-excel-file. */
export function buildBranchWorkbook(members: Member[], sel: BranchSelection, meta: BranchExportMeta) {
  const inBranch = new Map(sel.members.map((m) => [m.id, m]));
  const capacity = branchCapacity(sel);
  const end = FIRST + capacity - 1;
  const dataRows: Cell[][] = sel.members.map((m, i) => {
    const row = FIRST + i;
    const values = branchRowValues(m, inBranch);
    const role = vaiTroLabel(m);
    const boMeMo = role === 'Con trai' || role === 'Con gái';
    const chongMo = role === 'Vợ';
    const redCols = new Set<number>([...(boMeMo ? [] : [6, 7, 8, 9]), ...(chongMo ? [] : [10, 11])]);
    return values.map((v, c) => {
      const bg = redCols.has(c) ? CELL_RED_LOCKED : undefined;
      // Vợ/con dâu không có chồng trong file (chưa rõ chồng hoặc chồng
      // ngoài nhánh): Bố/Mẹ/Chồng để trống nên công thức không suy được
      // đời — ghi sẵn số đời thật, Excel tính lại không làm mất đời.
      if (c === 3) return formulaCell(genderFormula(row), c);
      if (c === 4 && m.vai_tro === 'vo_dau' && !(m.id_chong && inBranch.has(m.id_chong))) {
        return dataCell(m.doi, c, bg);
      }
      if (c === 4) return formulaCell(doiFormula(row), c);
      if (c === 7) return formulaCell(nameFormula(row, 'G'), c, bg);
      if (c === 9) return formulaCell(nameFormula(row, 'I'), c, bg);
      if (c === 11) return formulaCell(nameFormula(row, 'K'), c, bg);
      if (c === 16) return formulaCell(checkFormula(row, end), c);
      return dataCell(v, c, bg);
    });
  });
  for (let i = sel.members.length; i < capacity; i++) {
    const row = FIRST + i;
    dataRows.push(
      Array.from({ length: 17 }, (_, c) => {
        if (c === 0) return formulaCell(newIdFormula(row), c);
        if (c === 3) return formulaCell(genderFormula(row), c);
        if (c === 4) return formulaCell(doiFormula(row), c);
        if (c === 7) return formulaCell(nameFormula(row, 'G'), c);
        if (c === 9) return formulaCell(nameFormula(row, 'I'), c);
        if (c === 11) return formulaCell(nameFormula(row, 'K'), c);
        if (c === 16) return formulaCell(checkFormula(row, end), c);
        return dataCell('', c);
      }),
    );
  }
  const startRow: Cell[] = [
    { value: 'Đời bắt đầu nhánh', type: String, fontWeight: 'bold', backgroundColor: CELL_YELLOW, align: 'center', wrap: true, height: 36, ...bordered },
    { value: sel.startDoi, type: Number, fontWeight: 'bold', backgroundColor: CELL_YELLOW, align: 'center', ...bordered },
    {
      value: 'Điền Đời bắt đầu nhánh TRƯỚC khi điền/chọn mã người: cột Đời, mã người người mới, Mã vợ/con tự nhảy theo. Trưởng chi điền Mã bố/mẹ ở cây tổng đời trước vào dòng đầu chi để nối nhánh.',
      type: String,
      format: '@',
      columnSpan: 15,
      wrap: true,
      alignVertical: 'center',
    },
  ];
  const guide = branchGuideLines(members, sel, meta).map((line, i) => [
    {
      value: line,
      type: String,
      format: '@',
      columnSpan: 8,
      fontWeight:
        i === 0 || /^(CÁCH NHẬP|QUY TẮC|LƯU Ý|[0-9]\))/.test(line) ? ('bold' as const) : undefined,
      fontSize: i === 0 ? 14 : 11,
      textColor: i === 0 ? '#FFFFFF' : undefined,
      backgroundColor:
        i === 0 ? '#C00000' : line.startsWith('🟨') ? '#FFF2CC' : /^(CÁCH NHẬP|QUY TẮC|LƯU Ý|[0-9]\))/.test(line) ? '#DDEBF7' : undefined,
      wrap: true,
      alignVertical: 'center',
      height: line.length > 220 ? 72 : line.length > 140 ? 54 : line.length > 80 ? 36 : 24,
    } satisfies Cell,
  ]);
  const pickRows: Cell[][] = [
    ['Mã bố (tự cập nhật)', 'Mã mẹ (tự cập nhật)', 'Mã chồng (tự cập nhật)', ''].map((t) => ({
      value: t,
      type: String,
      fontWeight: 'bold' as const,
      backgroundColor: HEADER_GREEN,
      wrap: true,
    })),
  ];
  for (let i = 0; i < capacity; i++) {
    const row = FIRST + i;
    pickRows.push([
      formulaCell(`=IF(AND(Dien_gia_pha!A${row}<>"",Dien_gia_pha!D${row}="Nam",Dien_gia_pha!C${row}<>"Vợ"),Dien_gia_pha!A${row},"")`, 0),
      formulaCell(`=IF(AND(Dien_gia_pha!A${row}<>"",Dien_gia_pha!D${row}="Nữ"),Dien_gia_pha!A${row},"")`, 1),
      formulaCell(`=IF(AND(Dien_gia_pha!A${row}<>"",Dien_gia_pha!D${row}="Nam",Dien_gia_pha!C${row}<>"Vợ"),Dien_gia_pha!A${row},"")`, 2),
      dataCell('', 3),
    ]);
  }
  return [
    {
      sheet: GUIDE_SHEET,
      data: guide,
      columns: Array.from({ length: 8 }, () => ({ width: 14 })),
      showGridLines: false,
    },
    {
      sheet: BRANCH_SHEET,
      data: [startRow, [{ value: '', type: String, height: 6 }], BRANCH_HEADERS.map((t, c) => headerCell(t, c)), ...dataRows],
      columns: BRANCH_COLUMN_WIDTHS.map((width) => ({ width })),
      stickyRowsCount: 3,
    },
    { sheet: PICK_SHEET, data: pickRows, columns: [{ width: 18 }, { width: 18 }, { width: 18 }, { width: 2 }] },
  ];
}

function xmlEscape(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * write-excel-file chưa hỗ trợ dropdown/ẩn sheet/giá trị đệm của công thức.
 * Hậu xử lý XML trong .xlsx: thêm validation, ẩn Danh_sach_chon, A4 dọc cho
 * Huong_dan và cached value để app nhập lại ngay cả khi chưa mở Excel tính lại.
 */

/** Khóa ô theo vai trò trong XML: ô đỏ khóa hẳn (người đã có), dòng trống
 *  dùng dropdown phụ thuộc Vai trò + tô đỏ tự động (conditional formatting)
 *  nên đổi Vai trò là ô Mã bố/mẹ/chồng tự khóa đỏ / mở vàng tương ứng. */
function lockRelationCells(
  files: Record<string, Uint8Array>,
  sheet2: string,
  sel: BranchSelection,
  capacity: number,
  end: number,
): string {
  // --- styles: thêm fill đỏ, dxf tô đỏ tự động, clone xf khóa/mở ---
  let styles = strFromU8(files['xl/styles.xml']);
  const fillsMatch = styles.match(/<fills count="(\d+)">([\s\S]*?)<\/fills>/);
  let redFillId = -1;
  if (fillsMatch) {
    redFillId = Number(fillsMatch[1]);
    styles = styles.replace(
      fillsMatch[0],
      `<fills count="${redFillId + 1}">${fillsMatch[2]}<fill><patternFill patternType="solid"><fgColor rgb="FFF8696B"/><bgColor rgb="FFF8696B"/></patternFill></fill></fills>`,
    );
  }
  if (!styles.includes('<dxfs')) {
    styles = styles.replace(
      '</styleSheet>',
      '<dxfs count="1"><dxf><font><color rgb="FF9C0006"/></font><fill><patternFill><bgColor rgb="FFF8696B"/></patternFill></fill></dxf></dxfs></styleSheet>',
    );
  }
  const xfsMatch = styles.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
  const xfList: string[] = [];
  if (xfsMatch) {
    const re = /<xf\b[^>]*(?:\/>|>[\s\S]*?<\/xf>)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(xfsMatch[2]))) xfList.push(m[0]);
  }
  const cloneCache = new Map<string, number>();
  const cloneXf = (orig: number, locked: boolean, red: boolean): number => {
    const key = `${orig}|${locked ? 1 : 0}|${red ? 1 : 0}`;
    if (cloneCache.has(key)) return cloneCache.get(key)!;
    let xf = xfList[orig] ?? '<xf/>';
    const selfClose = xf.endsWith('/>');
    let attrs = xf.replace(/^<xf/, '').replace(/\/?>$/, '');
    let inner = '';
    if (!selfClose) {
      const innerMatch = xf.match(/^<xf[^>]*>([\s\S]*)<\/xf>$/);
      inner = innerMatch ? innerMatch[1] : '';
      attrs = xf.slice(3, xf.indexOf('>'));
    }
    const setAttr = (name: string, value: string) => {
      attrs = new RegExp(`\\s${name}="[^"]*"`).test(attrs)
        ? attrs.replace(new RegExp(`\\s${name}="[^"]*"`), ` ${name}="${value}"`)
        : `${attrs} ${name}="${value}"`;
    };
    if (red && redFillId >= 0) {
      setAttr('fillId', String(redFillId));
      setAttr('applyFill', '1');
    }
    setAttr('applyProtection', '1');
    inner = inner.replace(/<protection[^>]*\/>/, '');
    inner += `<protection locked="${locked ? '1' : '0'}"/>`;
    const idx = xfList.length;
    xfList.push(`<xf${attrs}>${inner}</xf>`);
    cloneCache.set(key, idx);
    return idx;
  };

  const roleOf = (i: number) => (i < sel.members.length ? vaiTroLabel(sel.members[i]) : '');
  const isLockedRed = (col: string, row: number): boolean => {
    const i = row - FIRST;
    if (i < 0 || i >= sel.members.length) return false;
    const role = roleOf(i);
    const boMeMo = role === 'Con trai' || role === 'Con gái';
    const chongMo = role === 'Vợ';
    if (['G', 'H', 'I', 'J'].includes(col)) return !boMeMo;
    if (['K', 'L'].includes(col)) return !chongMo;
    return false;
  };
  const unlockCols = new Set(['B', 'C', 'E', 'F', 'M', 'N', 'O', 'P']);
  sheet2 = sheet2.replace(
    /<c r="([A-Z]+)(\d+)"([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g,
    (whole, col: string, rowStr: string, attrs: string, tail: string) => {
      const row = Number(rowStr);
      let locked = true;
      if (row === 1) locked = col !== 'B';
      else if (row >= FIRST && row <= end) {
        if (unlockCols.has(col)) locked = false;
        else if (['G', 'I', 'K'].includes(col)) locked = isLockedRed(col, row);
      }
      const red = row >= FIRST && row <= end && isLockedRed(col, row);
      const sMatch = attrs.match(/\ss="(\d+)"/);
      const orig = sMatch ? Number(sMatch[1]) : 0;
      const next = cloneXf(orig, locked, red);
      const nextAttrs = sMatch ? attrs.replace(/\ss="\d+"/, ` s="${next}"`) : `${attrs} s="${next}"`;
      return `<c r="${col}${row}"${nextAttrs}${tail}`;
    },
  );
  if (xfsMatch) {
    styles = styles.replace(
      /<cellXfs count="\d+">[\s\S]*?<\/cellXfs>/,
      `<cellXfs count="${xfList.length}">${xfList.join('')}</cellXfs>`,
    );
  }
  files['xl/styles.xml'] = strToU8(styles);

  // --- conditional formatting: đổi Vai trò là ô quan hệ tự đỏ ---
  const boMeFormula = `NOT(OR($C${FIRST}="Con trai",$C${FIRST}="Con gái"))`;
  const chongFormula = `$C${FIRST}<>"Vợ"`;
  const cf =
    `<conditionalFormatting sqref="G${FIRST}:H${end}"><cfRule type="expression" priority="1" dxfId="0"><formula>${xmlEscape(boMeFormula)}</formula></cfRule></conditionalFormatting>` +
    `<conditionalFormatting sqref="I${FIRST}:J${end}"><cfRule type="expression" priority="2" dxfId="0"><formula>${xmlEscape(boMeFormula)}</formula></cfRule></conditionalFormatting>` +
    `<conditionalFormatting sqref="K${FIRST}:L${end}"><cfRule type="expression" priority="3" dxfId="0"><formula>${xmlEscape(chongFormula)}</formula></cfRule></conditionalFormatting>`;
  const protection =
    '<sheetProtection sheet="1" objects="1" scenarios="1" selectLockedCells="1" formatCells="1" formatColumns="1" formatRows="1" insertRows="1" deleteRows="1" sort="1" autoFilter="1" pivotTables="1"/>';
  sheet2 = sheet2.replace('</sheetData>', `</sheetData>${protection}${cf}`);
  return sheet2;
}


/**
 * Microsoft Excel kiểm thứ tự phần tử con của worksheet rất chặt (chuẩn
 * OOXML CT_Worksheet). Hậu xử lý chèn sheetProtection/conditionalFormatting
 * ngay sau sheetData và pageSetup trước pageMargins làm Excel báo Repairs
 * "Replaced Part: sheet1.xml/sheet2.xml" dù XML vẫn đúng cú pháp và
 * LibreOffice vẫn mở được. Sắp lại các phần tử cấp 1 đúng thứ tự chuẩn:
 * ... sheetData -> sheetProtection -> mergeCells -> conditionalFormatting
 * -> dataValidations -> printOptions -> pageMargins -> pageSetup ...
 */
const WORKSHEET_CHILD_ORDER = [
  'sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'cols', 'sheetData',
  'sheetCalcPr', 'sheetProtection', 'protectedRanges', 'scenarios', 'autoFilter',
  'sortState', 'dataConsolidate', 'customSheetViews', 'mergeCells', 'phoneticPr',
  'conditionalFormatting', 'dataValidations', 'hyperlinks', 'printOptions',
  'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks', 'colBreaks',
  'customSheetProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing',
  'legacyDrawing', 'legacyDrawingHF', 'picture', 'oleObjects', 'controls',
  'webPublishItems', 'tableParts', 'extLst',
];

function splitTopLevelElements(inner: string): { name: string; xml: string }[] {
  const out: { name: string; xml: string }[] = [];
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let depth = 0;
  let start = -1;
  let startName = '';
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(inner))) {
    const [, closing, name, , selfClose] = m;
    if (depth === 0 && !closing) {
      start = m.index;
      startName = name;
      if (selfClose) {
        out.push({ name, xml: inner.slice(start, tagRe.lastIndex) });
        start = -1;
      } else depth = 1;
    } else if (!closing && !selfClose) depth++;
    else if (closing) {
      depth--;
      if (depth === 0 && start >= 0) {
        out.push({ name: startName, xml: inner.slice(start, tagRe.lastIndex) });
        start = -1;
      }
    }
  }
  return out;
}

export function normalizeWorksheetXmlOrder(xml: string): string {
  const open = xml.match(/^(<\?xml[^>]*\?>\s*<worksheet\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*)(<\/worksheet>\s*)$/);
  if (!open) return xml;
  const rank = new Map(WORKSHEET_CHILD_ORDER.map((name, i) => [name, i]));
  const children = splitTopLevelElements(open[2])
    .map((child, i) => ({ ...child, i }))
    .sort((a, b) => (rank.get(a.name) ?? 999) - (rank.get(b.name) ?? 999) || a.i - b.i);
  return `${open[1]}${children.map((c) => c.xml).join('')}${open[3]}`;
}

/** CT_Font cũng có thứ tự con cố định; write-excel-file sinh family/scheme
 *  trước color/sz nên sắp lại cho đúng chuẩn Excel. */
const FONT_CHILD_ORDER = [
  'name', 'charset', 'family', 'b', 'i', 'strike', 'outline', 'shadow',
  'condense', 'extend', 'color', 'sz', 'u', 'vertAlign', 'scheme',
];

export function normalizeStylesXmlOrder(xml: string): string {
  const rank = new Map(FONT_CHILD_ORDER.map((name, i) => [name, i]));
  return xml.replace(/<font>([\s\S]*?)<\/font>/g, (whole, inner: string) => {
    const children = splitTopLevelElements(inner)
      .map((child, i) => ({ ...child, i }))
      .sort((a, b) => (rank.get(a.name) ?? 999) - (rank.get(b.name) ?? 999) || a.i - b.i);
    return children.length ? `<font>${children.map((c) => c.xml).join('')}</font>` : whole;
  });
}

export function finalizeBranchWorkbook(bytes: Uint8Array, sel: BranchSelection): Uint8Array {
  const files = unzipSync(bytes);
  const capacity = branchCapacity(sel);
  const end = FIRST + capacity - 1;
  const inBranch = new Map(sel.members.map((m) => [m.id, m]));
  const cached = new Map<string, string | number>();
  sel.members.forEach((m, i) => {
    const row = FIRST + i;
    const values = branchRowValues(m, inBranch);
    cached.set(`D${row}`, m.vai_tro === 'xuat_dinh' ? 'Nam' : 'Nữ');
    cached.set(`E${row}`, m.doi);
    cached.set(`H${row}`, values[7]);
    cached.set(`J${row}`, values[9]);
    cached.set(`L${row}`, values[11]);
    cached.set(`Q${row}`, '');
  });
  for (let i = sel.members.length; i < capacity; i++) {
    const row = FIRST + i;
    for (const col of ['A', 'D', 'E', 'H', 'J', 'L', 'Q']) cached.set(`${col}${row}`, '');
  }
  const patchFormulaCached = (xml: string, values: Map<string, string | number>) =>
    xml.replace(/<c r="([A-Z]+\d+)"([^>]*)><f>([\s\S]*?)<\/f><\/c>/g, (whole, ref: string, attrs: string, formula: string) => {
      if (!values.has(ref)) return whole;
      const value = values.get(ref)!;
      const cleanAttrs = attrs.replace(/\s+t="[^"]*"/g, '');
      if (typeof value === 'number') return `<c r="${ref}"${cleanAttrs}><f>${formula}</f><v>${value}</v></c>`;
      return `<c r="${ref}"${cleanAttrs} t="str"><f>${formula}</f>${value ? `<v>${xmlEscape(String(value))}</v>` : ''}</c>`;
    });

  let sheet2 = strFromU8(files['xl/worksheets/sheet2.xml']);
  sheet2 = patchFormulaCached(sheet2, cached);
  sheet2 = lockRelationCells(files, sheet2, sel, capacity, end);
  // Dropdown phụ thuộc Vai trò: ô không thuộc vai trò nhận danh sách rỗng
  // (DS_Rong) + lỗi Stop nên không chọn/gán được; ô thuộc vai trò mở vàng.
  const dvParts: string[] = [
    `<dataValidation type="list" allowBlank="1" showDropDown="0" showErrorMessage="1" errorStyle="stop" errorTitle="Chọn Vai trò" sqref="C${FIRST}:C${end}"><formula1>"Cụ Tổ,Con trai,Con gái,Vợ,Con dâu chưa rõ chồng"</formula1></dataValidation>`,
  ];
  for (let row = FIRST; row <= end; row++) {
    const i = row - FIRST;
    const role = i < sel.members.length ? vaiTroLabel(sel.members[i]) : '';
    const boMeMo = role === 'Con trai' || role === 'Con gái';
    const chongMo = role === 'Vợ';
    const known = i < sel.members.length;
    const err = 'errorTitle="Ô đỏ đã khóa" error="Ô này không thuộc Vai trò đã chọn nên đã khóa đỏ. Chỉ điền ô vàng còn mở."';
    if (!known || boMeMo) {
      dvParts.push(
        `<dataValidation type="list" allowBlank="1" showDropDown="0" showErrorMessage="1" errorStyle="stop" ${err} sqref="G${row}"><formula1>INDIRECT(IF(OR($C${row}="Con trai",$C${row}="Con gái"),"DS_Bo","DS_Rong"))</formula1></dataValidation>`,
        `<dataValidation type="list" allowBlank="1" showDropDown="0" showErrorMessage="1" errorStyle="stop" ${err} sqref="I${row}"><formula1>INDIRECT(IF(OR($C${row}="Con trai",$C${row}="Con gái"),"DS_Me","DS_Rong"))</formula1></dataValidation>`,
      );
    }
    if (!known || chongMo) {
      dvParts.push(
        `<dataValidation type="list" allowBlank="1" showDropDown="0" showErrorMessage="1" errorStyle="stop" ${err} sqref="K${row}"><formula1>INDIRECT(IF($C${row}="Vợ","DS_Chong","DS_Rong"))</formula1></dataValidation>`,
      );
    }
  }
  const validations = `<dataValidations count="${dvParts.length}">${dvParts.join('')}</dataValidations>`;
  sheet2 = sheet2.includes('<pageMargins')
    ? sheet2.replace('<pageMargins', `${validations}<pageMargins`)
    : sheet2.replace('</worksheet>', `${validations}</worksheet>`);
  files['xl/worksheets/sheet2.xml'] = strToU8(sheet2);

  const pickCached = new Map<string, string | number>();
  for (let i = 0; i < capacity; i++) {
    const m = sel.members[i];
    const row = i + 2;
    pickCached.set(`A${row}`, m && m.gioi_tinh === 'Nam' && m.vai_tro !== 'vo_dau' ? m.id : '');
    pickCached.set(`B${row}`, m && m.gioi_tinh === 'Nu' ? m.id : '');
    pickCached.set(`C${row}`, m && m.gioi_tinh === 'Nam' && m.vai_tro !== 'vo_dau' ? m.id : '');
  }
  files['xl/worksheets/sheet3.xml'] = strToU8(patchFormulaCached(strFromU8(files['xl/worksheets/sheet3.xml']), pickCached));

  let guideXml = strFromU8(files['xl/worksheets/sheet1.xml']);
  if (!guideXml.includes('<pageSetup')) {
    guideXml = guideXml.replace(
      '</worksheet>',
      '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/></worksheet>',
    );
  }
  if (!guideXml.includes('fitToPage="1"')) {
    guideXml = guideXml.replace(/<sheetPr([^>]*)>/, '<sheetPr$1><pageSetUpPr fitToPage="1"/>');
    if (!guideXml.includes('<pageSetUpPr')) guideXml = guideXml.replace('<dimension', '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension');
  }
  files['xl/worksheets/sheet1.xml'] = strToU8(guideXml);

  for (const sheetFile of ['xl/worksheets/sheet1.xml', 'xl/worksheets/sheet3.xml']) {
    let xml = strFromU8(files[sheetFile]);
    if (!xml.includes('<sheetProtection')) {
      xml = xml.replace('</sheetData>', '</sheetData><sheetProtection sheet="1" objects="1" scenarios="1" formatCells="1" formatColumns="1" formatRows="1" insertRows="1" deleteRows="1" sort="1" autoFilter="1" pivotTables="1"/>');
      files[sheetFile] = strToU8(xml);
    }
  }
  let workbook = strFromU8(files['xl/workbook.xml']);
  const definedNames =
    `<definedNames>` +
    `<definedName name="DS_Bo">Danh_sach_chon!$A$2:$A$${capacity + 1}</definedName>` +
    `<definedName name="DS_Me">Danh_sach_chon!$B$2:$B$${capacity + 1}</definedName>` +
    `<definedName name="DS_Chong">Danh_sach_chon!$C$2:$C$${capacity + 1}</definedName>` +
    `<definedName name="DS_Rong">Danh_sach_chon!$D$2</definedName>` +
    `</definedNames>`;
  workbook = workbook.includes('<definedNames/>')
    ? workbook.replace('<definedNames/>', definedNames)
    : workbook.replace('</sheets>', `</sheets>${definedNames}`);
  workbook = workbook.replace(/(<sheet[^>]*name="Danh_sach_chon"[^>]*)\/>/, (whole, attrs: string) =>
    attrs.includes('state=') ? whole : `${attrs} state="hidden"/>`,
  );
  // File xuất có dữ liệu phải mở thẳng Dien_gia_pha; mở Huong_dan trước
  // làm người dùng tưởng file trống. Tính lại công thức ngay khi mở Excel.
  workbook = workbook.replace(/<workbookView([^>]*)\/>/, (_whole, attrs: string) =>
    `<workbookView${/\sactiveTab="/.test(attrs) ? attrs.replace(/\sactiveTab="[^"]*"/, ' activeTab="1"') : `${attrs} activeTab="1"`}/>`,
  );
  workbook = workbook.includes('<calcPr')
    ? workbook.replace(/<calcPr([^>]*)\/>/, (_whole, attrs: string) =>
        `<calcPr${/\sfullCalcOnLoad="/.test(attrs) ? attrs.replace(/\sfullCalcOnLoad="[^"]*"/, ' fullCalcOnLoad="1"') : `${attrs} fullCalcOnLoad="1"`}/>`,
      )
    : workbook.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
  files['xl/workbook.xml'] = strToU8(workbook);
  for (const [sheetFile, selected] of [['xl/worksheets/sheet1.xml', '0'], ['xl/worksheets/sheet2.xml', '1']] as const) {
    let xml = strFromU8(files[sheetFile]);
    xml = xml.replace(/<sheetView([^>]*)>/, (_whole, attrs: string) =>
      `<sheetView${/\stabSelected="/.test(attrs) ? attrs.replace(/\stabSelected="[^"]*"/, ` tabSelected="${selected}"`) : `${attrs} tabSelected="${selected}"`}>`,
    );
    files[sheetFile] = strToU8(xml);
  }
  // Chuẩn hoá thứ tự XML đúng OOXML trước khi đóng gói, tránh Excel Repairs.
  for (const name of Object.keys(files)) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      files[name] = strToU8(normalizeWorksheetXmlOrder(strFromU8(files[name])));
    }
  }
  if (files['xl/styles.xml']) {
    files['xl/styles.xml'] = strToU8(normalizeStylesXmlOrder(strFromU8(files['xl/styles.xml'])));
  }
  return zipSync(files, { level: 6 });
}

export function branchFileName(sel: BranchSelection, meta: BranchExportMeta): string {
  const d = meta.exportedAt;
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const rootSlug =
    sel.roots.length === 1
      ? boDau(sel.roots[0].ho_ten).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : `tu-doi-${sel.startDoi}`;
  return `gia-pha-nhanh-${rootSlug}-doi${sel.startDoi}-${stamp}.xlsx`;
}

/** Tải file .xlsx xuống máy (trình duyệt). */
export async function downloadBranchExcel(members: Member[], sel: BranchSelection, meta: BranchExportMeta): Promise<string> {
  if (!sel.members.length) throw new Error('Chưa có người nào trong phạm vi xuất, chưa tạo file trống.');
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const raw = await writeXlsxFile(buildBranchWorkbook(members, sel, meta)).toBlob();
  const bytes = finalizeBranchWorkbook(new Uint8Array(await raw.arrayBuffer()), sel);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const fileName = branchFileName(sel, meta);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Điện thoại cần thời gian nhận file; thu hồi ngay có thể làm file tải về trống.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return fileName;
}
