// Lệnh 042 (v1.3.0): khung "Sao lưu đầy đủ" trong hộp Xuất nhập file (chỉ Admin thấy hộp này).
// - Lưu lên Google Drive (khi bản cài có VITE_GOOGLE_CLIENT_ID)
// - Tải file .zip về máy (luôn có, là đường dự phòng)
// - Khôi phục từ file .zip (gõ "GHI DE <số người>" nếu project đang có người;
//   trước khi ghi đè, app tự tải bản sao lưu hiện tại về máy)
import React, { useEffect, useRef, useState } from 'react';
import { CloudUpload, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  demNguoiHienCo,
  docGoiSaoLuu,
  khoiPhucGoi,
  refTuUrl,
  taiVeMay,
  taoGoiSaoLuu,
  type GoiDaDoc,
  type KetQuaSaoLuu,
} from '../../utils/saoLuu';
import { coDrive, layThuMuc, napTruocGoogle, taiLenDrive, THU_MUC_DRIVE, xinQuyenDrive } from '../../utils/googleDrive';

const NGUON = refTuUrl((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '');
const MB = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;

export const SaoLuuPanel: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [tienDo, setTienDo] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [goi, setGoi] = useState<{ ten: string; goi: GoiDaDoc; nguoiHienCo: number } | null>(null);
  const [xacNhan, setXacNhan] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => napTruocGoogle(), []);

  if (!supabase) return null;
  const sb = supabase;
  const td = (viec: string, xong?: number, tong?: number) =>
    setTienDo(tong ? `${viec} ${Math.min((xong ?? 0) + 1, tong)}/${tong}…` : `${viec}…`);

  const taoGoi = async (): Promise<KetQuaSaoLuu> => taoGoiSaoLuu(sb, NGUON, td);

  const luuDrive = async () => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      // Xin quyền Google trước (cửa sổ bật lên phải đi ngay sau cú bấm).
      td('Đang mở đăng nhập Google');
      const token = await xinQuyenDrive();
      const kq = await taoGoi();
      td('Đang tải lên Drive');
      const thuMuc = await layThuMuc(token);
      const f = await taiLenDrive(token, thuMuc, kq.ten, kq.bytes);
      if (f.size !== kq.bytes.length) throw new Error(`Drive nhận ${f.size} byte, bản trên máy ${kq.bytes.length} byte. Bấm lại.`);
      const shaOk = f.sha256 === kq.sha256;
      setMsg({
        ok: shaOk || !f.sha256,
        text: `✅ Đã lưu lên Drive, thư mục "${THU_MUC_DRIVE}": ${f.name} (${MB(f.size)}, ${kq.soNguoi} người, ${kq.soAnh} ảnh). `
          + (shaOk ? 'Đã kiểm mã sha256 trên Drive: khớp.' : f.sha256 ? '❌ Mã sha256 trên Drive KHÔNG khớp, hãy bấm lại.' : 'Drive chưa tính xong mã sha256; cỡ file khớp.'),
      });
    } catch (e) {
      setMsg({ ok: false, text: `❌ Chưa lưu lên Drive: ${(e as Error).message}. Có thể bấm "Tải file sao lưu về máy" rồi tự kéo lên Drive.` });
    } finally {
      setBusy(false); setTienDo('');
    }
  };

  const taiMay = async () => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const kq = await taoGoi();
      taiVeMay(kq.bytes, kq.ten);
      setMsg({ ok: true, text: `✅ Đã tải ${kq.ten} (${MB(kq.bytes.length)}, ${kq.soNguoi} người, ${kq.soAnh} ảnh). Lưu file này lên Drive, không sửa, không giải nén rồi nén lại.` });
    } catch (e) {
      setMsg({ ok: false, text: `❌ Chưa sao lưu được: ${(e as Error).message}` });
    } finally {
      setBusy(false); setTienDo('');
    }
  };

  const chonFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file || busy) return;
    setBusy(true); setMsg(null); setGoi(null); setXacNhan('');
    try {
      td('Đang kiểm file');
      const g = await docGoiSaoLuu(file.name, new Uint8Array(await file.arrayBuffer()));
      const n = await demNguoiHienCo(sb);
      setGoi({ ten: file.name, goi: g, nguoiHienCo: n });
    } catch (e) {
      setMsg({ ok: false, text: `❌ File không dùng được, chưa ghi gì: ${(e as Error).message}` });
    } finally {
      setBusy(false); setTienDo('');
    }
  };

  const canGo = goi && goi.nguoiHienCo > 0 ? `GHI DE ${goi.nguoiHienCo}` : '';
  const khoiPhuc = async () => {
    if (!goi || busy) return;
    if (canGo && xacNhan.trim() !== canGo) return;
    setBusy(true); setMsg(null);
    try {
      if (goi.nguoiHienCo > 0) {
        // Lưới an toàn: giữ một bản dữ liệu hiện tại trên máy trước khi ghi đè.
        td('Đang sao lưu dữ liệu hiện tại trước khi ghi đè');
        const truoc = await taoGoi();
        taiVeMay(truoc.bytes, truoc.ten.replace('sao-luu-gia-pha-', 'truoc-khoi-phuc-'));
      }
      const kq = await khoiPhucGoi(sb, goi.goi, canGo, td);
      setGoi(null);
      setMsg({
        ok: kq.anhLoi.length === 0,
        text: `✅ Đã khôi phục ${kq.soDong.members ?? 0} người, ${kq.soDong.member_changes ?? 0} dòng nhật ký; ảnh: đẩy ${kq.anhDay}/${goi.goi.anh.length}`
          + (kq.anhLoi.length ? `, lỗi ${kq.anhLoi.length} (${kq.anhLoi.slice(0, 2).join('; ')})` : '')
          + (goi.goi.coAnh ? '' : ' (file không kèm ảnh)')
          + '. Bấm "Tải lại app" để xem dữ liệu mới.',
      });
    } catch (e) {
      setMsg({ ok: false, text: `❌ ${(e as Error).message}` });
    } finally {
      setBusy(false); setTienDo('');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-emerald-400 p-4 space-y-2.5">
      <div className="font-bold text-stone-900 text-sm flex items-center gap-1.5">
        <ShieldCheck className="w-4 h-4 text-emerald-700" /> Sao lưu đầy đủ (dữ liệu + ảnh)
      </div>
      <p className="text-stone-600">
        Một file .zip có toàn bộ người, nhật ký sửa, xác nhận, đề xuất, ảnh, cài đặt và một file CSV mở bằng Excel.
        Không chứa mật khẩu. Nên sao lưu mỗi tuần và trước mỗi lần cập nhật app.
      </p>
      {coDrive && (
        <button type="button" disabled={busy} onClick={() => void luuDrive()} className="w-full min-h-[48px] p-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer">
          <CloudUpload className="w-4 h-4" /> Sao lưu lên Google Drive
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => void taiMay()} className={`w-full min-h-[48px] p-3 rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${coDrive ? 'border border-emerald-600 text-emerald-900 bg-white hover:bg-emerald-50' : 'bg-emerald-700 hover:bg-emerald-800 text-white'}`}>
        <Download className="w-4 h-4" /> Tải file sao lưu về máy
      </button>

      <input ref={fileRef} type="file" accept=".zip,.json,application/zip,application/json" onChange={(e) => void chonFile(e)} className="hidden" />
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
        <RotateCcw className="w-4 h-4" /> Khôi phục từ bản sao lưu
      </button>

      {goi && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-400 space-y-2 text-amber-950">
          <p>
            File <strong>{goi.ten}</strong> đạt kiểm tra: {goi.goi.b.kiem.bang.members.so_dong} người, sao lưu lúc {String(goi.goi.b.luc).slice(0, 16).replace('T', ' ')} (giờ UTC){goi.goi.coAnh ? `, ${goi.goi.anh.length} ảnh` : ', không kèm ảnh'}.
          </p>
          {goi.nguoiHienCo > 0 ? (
            <>
              <p className="font-bold text-red-800">
                App này đang có {goi.nguoiHienCo} người. Khôi phục sẽ THAY TOÀN BỘ dữ liệu hiện tại bằng dữ liệu trong file.
                App sẽ tự tải bản hiện tại về máy trước khi thay.
              </p>
              <p>Gõ đúng <code className="font-bold">{canGo}</code> để xác nhận:</p>
              <input value={xacNhan} onChange={(e) => setXacNhan(e.target.value)} placeholder={canGo} className="w-full min-h-[44px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-sm" aria-label="Câu xác nhận ghi đè" />
            </>
          ) : (
            <p>App này đang trống, khôi phục sẽ nạp toàn bộ dữ liệu trong file.</p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => { setGoi(null); setXacNhan(''); }} className="min-h-[44px] rounded-xl border border-stone-300 bg-white font-bold cursor-pointer">Hủy</button>
            <button type="button" disabled={busy || (canGo !== '' && xacNhan.trim() !== canGo)} onClick={() => void khoiPhuc()} className="min-h-[44px] rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-50 text-white font-bold cursor-pointer">Khôi phục</button>
          </div>
        </div>
      )}

      {tienDo && <p className="text-stone-700 font-bold">⏳ {tienDo}</p>}
      {msg && (
        <div className={`p-2.5 rounded-lg ${msg.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}>
          <p>{msg.text}</p>
          {msg.text.includes('Tải lại app') && (
            <button type="button" onClick={() => window.location.reload()} className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer">Tải lại app</button>
          )}
        </div>
      )}
    </div>
  );
};
