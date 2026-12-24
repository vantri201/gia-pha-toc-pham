// Xuất Excel theo chi/nhánh (mẫu đơn giản) -> nhập ngược parseGiaPhaRows.
// Kiểm: họ Mẫu (data/gia-pha-mau.csv) + họ Nguyễn 385 người nếu có file
// sao lưu 14/12 trên máy này (không có thì bỏ qua phần 385, vẫn PASS mẫu).
// Ghi file .xlsx thật ra thư mục tạm rồi đọc lại bằng read-excel-file.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-ignore gói không kèm type cho đường dẫn node trong test
import readXlsxFile from 'read-excel-file/node';
// @ts-ignore
import writeXlsxFile from 'write-excel-file/node';
import type { Member } from '../src/types/genealogy';
import { parseCSVToMembers } from '../src/utils/csv';
import { formatIssue, parseGiaPhaRows } from '../src/utils/excelImport';
import {
  BRANCH_HEADERS,
  branchFileName,
  branchGuideLines,
  branchRowValues,
  buildBranchWorkbook,
  collectAllMembers,
  collectBranchFromGeneration,
  collectBranchFromPerson,
  finalizeBranchWorkbook,
  type BranchSelection,
} from '../src/utils/excelBranchExport';

let failures = 0;
const check = (cond: boolean, msg: string) => {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  }
};

/** So khớp vòng tròn: nhập vào cây trống phải giữ ID/đời/thứ tự/quan hệ
 *  (trừ bố/mẹ của đầu nhánh trỏ ra ngoài file thì để trống). */
function roundTrip(label: string, all: Member[], sel: BranchSelection) {
  const inBranch = new Map(sel.members.map((m) => [m.id, m]));
  const rows: unknown[][] = [
    [...BRANCH_HEADERS],
    ...sel.members.map((m) => branchRowValues(m, inBranch).map((v) => (v === '' ? null : v))),
  ];
  const r = parseGiaPhaRows(rows, []);
  check(r.errors.length === 0, `${label}: lỗi nhập lại ${r.errors.map(formatIssue).join(' | ')}`);
  check(r.added.length === sel.members.length, `${label}: số người ${r.added.length} != ${sel.members.length}`);
  const added = new Map(r.added.map((m) => [m.id, m]));
  let mismatch = 0;
  for (const m of sel.members) {
    const a = added.get(m.id);
    if (!a) {
      mismatch++;
      continue;
    }
    const expBo = m.vai_tro === 'vo_dau' ? '' : inBranch.has(m.id_bo) ? m.id_bo : '';
    const expMe = m.vai_tro === 'vo_dau' ? '' : inBranch.has(m.id_me) ? m.id_me : '';
    const expChong = m.vai_tro === 'vo_dau' && inBranch.has(m.id_chong) ? m.id_chong : '';
    if (
      a.ho_ten !== m.ho_ten ||
      a.vai_tro !== m.vai_tro ||
      a.gioi_tinh !== m.gioi_tinh ||
      a.doi !== m.doi ||
      a.thu_tu !== (m.thu_tu || 1) ||
      a.id_bo !== expBo ||
      a.id_me !== expMe ||
      a.id_chong !== expChong ||
      (a.nam_sinh || '') !== (m.nam_sinh || '') ||
      (a.ngay_mat || '') !== (m.ngay_mat || '') ||
      (a.ngay_gio_am || '') !== (m.ngay_gio_am || '') ||
      (a.ghi_chu || '') !== (m.ghi_chu || '')
    ) {
      mismatch++;
      if (mismatch <= 3) console.error(' mismatch', label, m.id, { orig: m, added: a, expBo, expMe, expChong });
    }
  }
  check(mismatch === 0, `${label}: ${mismatch} người lệch sau vòng tròn`);
  // Nhập vào cây đã có chính những người này: cấp ID mới, giữ quan hệ, không lỗi.
  const r2 = parseGiaPhaRows(rows, all);
  check(r2.errors.length === 0, `${label} (trùng ID): lỗi ${r2.errors.map(formatIssue).join(' | ')}`);
  check(r2.added.length === sel.members.length, `${label} (trùng ID): số người lệch`);
  const ids2 = new Set(r2.added.map((m) => m.id));
  check(
    r2.added.every((m) => (!m.id_bo || ids2.has(m.id_bo)) && (!m.id_me || ids2.has(m.id_me)) && (!m.id_chong || ids2.has(m.id_chong))),
    `${label} (trùng ID): quan hệ trỏ ra ngoài file`,
  );
  console.log(
    `${label}: ${sel.members.length} người, đời bắt đầu ${sel.startDoi}, ${sel.roots.length} đầu nhánh, cảnh báo nhập lại ${r.warnings.length}`,
  );
  return rows;
}

// --- Họ Mẫu ---
const mau = parseCSVToMembers(readFileSync('data/gia-pha-mau.csv', 'utf8')).members;
check(mau.length >= 40, `họ Mẫu chỉ có ${mau.length} người`);
const mauRoot = mau.find((m) => m.doi === 2 && m.vai_tro === 'xuat_dinh')!;
roundTrip('Mẫu theo người đời 2', mau, collectBranchFromPerson(mau, mauRoot.id));
roundTrip('Mẫu theo đời 3', mau, collectBranchFromGeneration(mau, 3));
roundTrip('Mẫu toàn họ đời 1', mau, collectBranchFromGeneration(mau, 1));

// --- Họ Nguyễn 385 (nếu có sao lưu trên máy) ---
const backup385 =
  '/home/hatch/workspace/goals/nguyen-family-genealogy-digitization/hidden_files/backup-2026-12-14/gia-pha-ho-nguyen-backup-2026-12-14/members.json';
let sel385: BranchSelection | null = null;
let all385: Member[] = [];
if (existsSync(backup385)) {
  all385 = JSON.parse(readFileSync(backup385, 'utf8')) as Member[];
  check(all385.length === 385, `sao lưu 385 có ${all385.length} người`);
  // Nhánh đời 5 đông nhất + nhánh chứa con dâu chưa rõ chồng D3_010.
  const doi5 = all385.filter((m) => m.doi === 5 && m.vai_tro === 'xuat_dinh');
  const biggest = doi5
    .map((m) => collectBranchFromPerson(all385, m.id))
    .sort((a, b) => b.members.length - a.members.length)[0];
  sel385 = biggest;
  roundTrip(`385 nhánh đời 5 lớn nhất (${biggest.roots[0].ho_ten})`, all385, biggest);
  const withDau = collectBranchFromPerson(all385, 'D2_001');
  check(
    withDau.members.some((m) => m.id === 'D3_010' && m.vai_tro === 'vo_dau' && !m.id_chong),
    '385: nhánh D2_001 thiếu con dâu chưa rõ chồng D3_010',
  );
  roundTrip('385 nhánh D2_001 (có con dâu chưa rõ chồng)', all385, withDau);
  roundTrip('385 theo đời 6', all385, collectBranchFromGeneration(all385, 6));
  roundTrip('385 toàn họ đời 1', all385, collectBranchFromGeneration(all385, 1));
  check(collectAllMembers(all385).members.length === 385, 'xuất tổng phải đủ 385 người');
  roundTrip('385 xuất tổng', all385, collectAllMembers(all385));
} else {
  console.log('Bỏ qua phần 385: không thấy file sao lưu 14/12 trên máy này');
}

// --- File .xlsx thật: ghi ra rồi đọc lại ---
const sel = sel385 ?? collectBranchFromPerson(mau, mauRoot.id);
const all = sel385 ? all385 : mau;
const meta = { title: `Nhánh ${sel.roots[0].ho_ten} (đời ${sel.roots[0].doi})`, exportedAt: new Date() };
const guide = branchGuideLines(all, sel, meta).join('\n');
check(guide.includes(`Đời bắt đầu nhánh: ${sel.startDoi}`), 'Huong_dan thiếu đời bắt đầu nhánh');
check(branchFileName(sel, meta).endsWith('.xlsx'), 'tên file không phải .xlsx');
const outPath = join(tmpdir(), branchFileName(sel, meta));
const rawPath = `${outPath}.raw.xlsx`;
await writeXlsxFile(buildBranchWorkbook(all, sel, meta)).toFile(rawPath);
writeFileSync(outPath, finalizeBranchWorkbook(new Uint8Array(readFileSync(rawPath)), sel));
const sheets = await readXlsxFile(readFileSync(outPath));
check(
  JSON.stringify(sheets.map((s: any) => s.sheet)) === JSON.stringify(['Huong_dan', 'Dien_gia_pha', 'Danh_sach_chon']),
  `sheet lệch: ${sheets.map((s: any) => s.sheet).join(',')}`,
);
const data = sheets.find((s: any) => s.sheet === 'Dien_gia_pha').data;
check(data[0]?.[0] === 'Đời bắt đầu nhánh' && data[0]?.[1] === sel.startDoi, 'thiếu ô B1 Đời bắt đầu nhánh');
check(JSON.stringify(data[2]) === JSON.stringify([...BRANCH_HEADERS]), 'tiêu đề form mới không ở dòng 3');
check(data.length === sel.members.length + 3, `Dien_gia_pha ${data.length} dòng dữ liệu != ${sel.members.length + 3}`);
const rFile = parseGiaPhaRows(data, []);
check(rFile.errors.length === 0, `file thật: lỗi nhập lại ${rFile.errors.map(formatIssue).join(' | ')}`);
check(rFile.added.length === sel.members.length, 'file thật: số người lệch');
check(
  rFile.added.every((m) => sel.members.some((x) => x.id === m.id)),
  'file thật: ID không giữ nguyên',
);
const { strFromU8, unzipSync } = await import('fflate');
const zip = unzipSync(new Uint8Array(readFileSync(outPath)));
const workbookXml = strFromU8(zip['xl/workbook.xml']);
const sheet2Xml = strFromU8(zip['xl/worksheets/sheet2.xml']);
const sheet1Xml = strFromU8(zip['xl/worksheets/sheet1.xml']);
check(/name="Danh_sach_chon"[^>]*state="hidden"/.test(workbookXml), 'Danh_sach_chon chưa ẩn');
check((sheet2Xml.match(/<dataValidation /g) ?? []).length > 100, 'thiếu dropdown theo vai trò từng dòng');
check(sheet2Xml.includes('INDIRECT(IF(OR($C') && sheet2Xml.includes('DS_Rong') && sheet2Xml.includes('Cụ Tổ,Con trai,Con gái,Vợ,Con dâu chưa rõ chồng'), 'dropdown ID theo vai trò sai');
check(sheet2Xml.includes('<sheetProtection') && sheet2Xml.includes('<conditionalFormatting'), 'thiếu khóa sheet/tô đỏ tự động theo vai trò');
check(workbookXml.includes('name="DS_Bo"') && workbookXml.includes('name="DS_Chong"') && workbookXml.includes('name="DS_Rong"'), 'thiếu defined name danh sách chọn theo vai trò');
check(strFromU8(zip['xl/styles.xml']).includes('FFF8696B'), 'thiếu fill đỏ ô khóa');
check(guide.includes('ĐỎ: ô đã khóa') && guide.includes('Chọn Vai trò trước'), 'Huong_dan thiếu giải thích ô đỏ khóa');
check(guide.includes('Giới tính tự nhảy theo Vai trò') && guide.includes('trùng thứ tự vợ'), 'Huong_dan thiếu tự kiểm giới tính/thứ tự');
check(sheet2Xml.includes('Giới tính lệch Vai trò') && sheet2Xml.includes('Trùng thứ tự con cùng bố') && sheet2Xml.includes('Năm mất trước năm sinh'), 'Kiểm tra Excel thiếu logic tự kiểm mới');
check(!sheet2Xml.includes('sqref="D'), 'Giới tính còn dropdown sửa tay');
check(sheet2Xml.includes('<f>IF(B'), 'thiếu công thức xanh form mới');
check(sheet1Xml.includes('orientation="portrait"') && sheet1Xml.includes('fitToPage="1"'), 'Huong_dan chưa A4 dọc');
check(workbookXml.includes('activeTab="1"') && workbookXml.includes('fullCalcOnLoad="1"'), 'file xuất chưa mở thẳng Dien_gia_pha/tính lại công thức');
check(sheet1Xml.includes('tabSelected="0"') && sheet2Xml.includes('tabSelected="1"'), 'sheet dữ liệu chưa được chọn khi mở file');
// Microsoft Excel Repairs nếu thứ tự phần tử worksheet sai chuẩn OOXML:
// mergeCells phải trước conditionalFormatting/dataValidations,
// pageMargins phải trước pageSetup (lỗi anh chụp 19/12 sheet1/sheet2).
check(
  sheet2Xml.indexOf('<sheetProtection') < sheet2Xml.indexOf('<mergeCells') &&
    sheet2Xml.indexOf('<mergeCells') < sheet2Xml.indexOf('<conditionalFormatting') &&
    sheet2Xml.indexOf('<conditionalFormatting') < sheet2Xml.indexOf('<dataValidations'),
  'thứ tự XML sheet2 sai chuẩn Excel (protection/merge/conditional/validations)',
);
check(
  sheet1Xml.indexOf('<mergeCells') < sheet1Xml.indexOf('<pageMargins') &&
    sheet1Xml.indexOf('<pageMargins') < sheet1Xml.indexOf('<pageSetup'),
  'thứ tự XML sheet1 sai chuẩn Excel (merge/margins/setup)',
);
console.log(`File thật ${outPath}: ${sel.members.length} người, nhập lại ${rFile.added.length}, lỗi ${rFile.errors.length}`);

// Đồng bộ form mới ở cả 3 nơi anh dặn 19/12: Bảng Excel nhanh (tab nối
// nhánh) + Xuất nhập file dữ liệu + xuất chi/đời dùng chung
// downloadBranchExcel/collectBranchFromGeneration và file mẫu mới nhất.
{
  const tabPath = existsSync('src/components/AdminBranchEditorTab.tsx') ? 'src/components/AdminBranchEditorTab.tsx' : 'src/components/admin/AdminBranchEditorTab.tsx';
  const tab = readFileSync(tabPath, 'utf8');
  const modalPath = existsSync('src/components/AuthAndBackupModal.tsx') ? 'src/components/AuthAndBackupModal.tsx' : 'src/components/modals/AuthAndBackupModal.tsx';
  const modal = readFileSync(modalPath, 'utf8');
  const guide = readFileSync('src/content/huongDan.ts', 'utf8');
  check(tab.includes('Xuất Excel form mới'), 'Bảng Excel nhanh thiếu nút xuất form mới');
  check(tab.includes('downloadBranchExcel(merged, sel'), 'Bảng Excel nhanh chưa xuất bằng form mới chung');
  check(tab.includes('collectBranchFromGeneration(merged, startDoi)'), 'Bảng Excel nhanh chưa xuất theo đời đang lọc');
  check(tab.includes('dirtyEdits[m.id]'), 'xuất Bảng Excel nhanh phải gồm dòng đang sửa chưa lưu');
  check(tab.includes('href={EXCEL_TEMPLATE_URL}'), 'Bảng Excel nhanh thiếu Tải file mẫu mới');
  check(modal.includes('downloadBranchExcel(members, branchSel'), 'Xuất nhập chưa xuất form mới chung');
  check(modal.includes('Theo chi') && modal.includes('collectBranchFromPerson(members, branchRootId)') && modal.includes('Chọn người đầu chi'), 'Xuất nhập thiếu xuất theo chi chọn người đầu chi');
  check(modal.includes('collectAllMembers(members)'), 'Xuất tổng chưa lấy mọi người kể cả chi chưa nối');
  check(modal.includes('href={EXCEL_TEMPLATE_URL}'), 'Xuất nhập thiếu Tải file mẫu mới');
  check(guide.includes('Đời bắt đầu nhánh') && !guide.includes('số thứ tự (STT)'), 'hướng dẫn trong app còn form STT cũ');
}

// Vợ/con dâu: Bố/Mẹ để trống, không chữ chưa gán (anh dặn 19/12).
{
  const tabPath = existsSync('src/components/AdminBranchEditorTab.tsx') ? 'src/components/AdminBranchEditorTab.tsx' : 'src/components/admin/AdminBranchEditorTab.tsx';
  const tab = readFileSync(tabPath, 'utf8');
  check(tab.includes("col === 'id_me' && (merged.vai_tro === 'vo_dau' || Number(merged.doi) <= 1)"), 'Bảng Excel nhanh: ô Mẹ của vợ/con dâu/Cụ Tổ chưa để trống');
  check(tab.includes("col === 'id_bo' && (merged.vai_tro === 'vo_dau' || Number(merged.doi) <= 1)"), 'Bảng Excel nhanh: ô Bố của con dâu/Cụ Tổ chưa để trống');
  check(tab.includes("col === 'id_chong' && merged.vai_tro !== 'vo_dau'"), 'Bảng Excel nhanh: ô Chồng của con trai/con gái/Cụ Tổ chưa để trống');
  check(tab.includes('bg-[#F8696B]') && tab.includes('Ô đỏ đã khóa theo vai trò'), 'Bảng Excel nhanh: ô quan hệ không thuộc vai trò chưa đỏ khóa');
  check(!tab.includes('-- Chưa nối --') && !tab.includes('-- Chưa gán mẹ --'), 'Bảng Excel nhanh: còn chữ Chưa nối/Chưa gán mẹ');
  const base = {
    gioi_tinh: 'Nu', doi: 3, id_bo: 'NEO', id_chong: '', thu_tu: 1, trang_thai: 'con_song',
    nam_sinh: '', ngay_mat: '', ngay_gio_am: '', thong_tin_chong: '', nghe_nghiep: '',
    noi_cong_tac: '', hoc_vi: '', hoc_ham: '', giai_thuong: '', so_dien_thoai: '', dia_chi: '',
    ghi_chu: '', chua_xac_minh: false, id_me: 'ME_NGOAI', biet_danh: '', noi_an_tang: '',
    link_ban_do: '', hien_thi_in: true, xac_nhan: 'chua', xac_nhan_boi: '', xac_nhan_luc: null,
    version: 1,
  } as unknown as Member;
  const dau = { ...base, id: 'DAU_LE', ho_ten: 'CON DÂU MẪU', vai_tro: 'vo_dau' } as Member;
  const neo = { ...base, id: 'NEO', ho_ten: 'NGƯỜI NEO', vai_tro: 'xuat_dinh', gioi_tinh: 'Nam', doi: 2, id_bo: '', id_me: '' } as Member;
  const inBranch = new Map([[dau.id, dau], [neo.id, neo]]);
  const values = branchRowValues(dau, inBranch);
  check(values[6] === '' && values[7] === '' && values[8] === '' && values[9] === '', 'xuất Excel: Bố/Mẹ con dâu chưa trống');
  const guideText = branchGuideLines([neo, dau], { members: [neo, dau], roots: [neo], startDoi: 2 }, { title: 'Mẫu', exportedAt: new Date() }).join('\n');
  check(guideText.includes('để trống cả Mã bố, Mã mẹ và Mã chồng'), 'guide xuất chưa dặn con dâu trống Bố/Mẹ/Chồng');
  check(!guideText.includes('chưa gán'), 'guide xuất còn chữ chưa gán');
  const wb = buildBranchWorkbook([neo, dau], { members: [neo, dau], roots: [neo], startDoi: 2 }, { title: 'Mẫu', exportedAt: new Date() });
  const data = wb.find((x: any) => x.sheet === 'Dien_gia_pha')!.data as any[][];
  const dauRow = data[4];
  check(dauRow[4].value === 3 && dauRow[4].type === Number, 'con dâu chưa rõ chồng: đời ghi sẵn, không mất khi Excel tính lại');
  check(String(dauRow[16].value).includes('C5<>"Con dâu chưa rõ chồng"'), 'Kiểm tra còn báo Thiếu Mã bố cho con dâu');
}

if (failures) {
  console.error(`${failures} kiểm tra lỗi`);
  process.exit(1);
}
console.log('PASS xuất Excel nhánh -> nhập ngược giữ ID/quan hệ');
