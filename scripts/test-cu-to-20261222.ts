// Kiểm nhãn Cụ Tổ (22/12/2026): CỤ TỔ MẪU đời 1 hiện "Cụ Tổ",
// không hiện "Suất đinh / Con thứ 1"; vợ đời 1 hiện "Vợ Cụ Tổ".
// Dữ liệu nội bộ giữ xuat_dinh/vo_dau nên thống kê màu đỏ không đổi.
import { isCuTo, isVoCuTo, thuTuHienThi, vaiTroHienThi } from '../src/types/genealogy';
import { computeStatistics } from '../src/utils/statistics';
import type { Member } from '../src/types/genealogy';

let passed = 0;
let failed = 0;
function check(label: string, ok: boolean, detail = '') {
  if (ok) { passed += 1; console.log(`ĐẠT ${label}`); }
  else { failed += 1; console.log(`KHÔNG ĐẠT ${label} ${detail}`); }
}

function member(p: Partial<Member>): Member {
  return {
    id: 'T', ho_ten: 'Người thử', vai_tro: 'xuat_dinh', gioi_tinh: 'Nam', doi: 1,
    id_bo: '', id_chong: '', thu_tu: 1, trang_thai: 'da_mat', nam_sinh: '', ngay_mat: '',
    ngay_gio_am: '', thong_tin_chong: '', nghe_nghiep: '', noi_cong_tac: '', hoc_vi: '',
    hoc_ham: '', giai_thuong: '', so_dien_thoai: '', dia_chi: '', ghi_chu: '',
    chua_xac_minh: false, id_me: '', biet_danh: '', noi_an_tang: '', link_ban_do: '',
    hien_thi_in: true, ...p,
  } as Member;
}

const cuTo = member({ id: 'D1_001', ho_ten: 'CỤ TỔ MẪU', vai_tro: 'xuat_dinh', doi: 1, thu_tu: 1 });
const voCuTo = member({ id: 'D1_001_V1', ho_ten: 'VỢ CỤ TỔ MẪU', vai_tro: 'vo_dau', gioi_tinh: 'Nu', doi: 1, id_chong: 'D1_001', thu_tu: 1 });
const conTrai = member({ id: 'D2_001', vai_tro: 'xuat_dinh', doi: 2, thu_tu: 1, id_bo: 'D1_001' });
const voThuong = member({ id: 'D2_001_V1', vai_tro: 'vo_dau', gioi_tinh: 'Nu', doi: 2, id_chong: 'D2_001', thu_tu: 1 });
const conGai = member({ id: 'D2_002', vai_tro: 'con_gai', gioi_tinh: 'Nu', doi: 2, thu_tu: 2, id_bo: 'D1_001' });

check('Cụ Tổ nhận diện đời 1 suất đinh', isCuTo(cuTo) && !isCuTo(conTrai));
check('Nhãn Cụ Tổ', vaiTroHienThi(cuTo) === 'Cụ Tổ', vaiTroHienThi(cuTo));
check('Cụ Tổ không Con thứ 1', thuTuHienThi(cuTo) === 'Cụ Tổ dòng tộc', thuTuHienThi(cuTo));
check('Vợ Cụ Tổ nhận diện', isVoCuTo(voCuTo) && !isVoCuTo(voThuong));
check('Nhãn Vợ Cụ Tổ', vaiTroHienThi(voCuTo) === 'Vợ Cụ Tổ', vaiTroHienThi(voCuTo));
check('Thứ tự vợ Cụ Tổ', thuTuHienThi(voCuTo) === 'Vợ Cụ Tổ', thuTuHienThi(voCuTo));
check('Con trai đời 2 vẫn Suất đinh/Con thứ 1', vaiTroHienThi(conTrai) === 'Suất đinh' && thuTuHienThi(conTrai) === 'Con thứ 1');
check('Vợ thường vẫn Vợ/Con dâu, Vợ thứ 1', vaiTroHienThi(voThuong) === 'Vợ / Con dâu' && thuTuHienThi(voThuong) === 'Vợ thứ 1');
check('Con gái giữ nguyên', vaiTroHienThi(conGai) === 'Con gái' && thuTuHienThi(conGai) === 'Con thứ 2');

const stats = computeStatistics([cuTo, voCuTo, conTrai, voThuong, conGai]);
check('Thống kê vẫn đếm Cụ Tổ vào cột đỏ', stats.totals.xuat_dinh === 2 && stats.totals.vo_dau === 2 && stats.totals.con_gai === 1,
  JSON.stringify(stats.totals));
const doi1 = stats.byGeneration.find(([doi]) => doi === 1)?.[1];
check('Đời 1 thống kê 1 đỏ + 1 đen', doi1?.xuat_dinh === 1 && doi1?.vo_dau === 1);

console.log(`\n${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
