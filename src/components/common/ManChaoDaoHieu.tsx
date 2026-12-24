import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { CHAM_NGON_DAO_HIEU } from '../../content/chamNgonDaoHieu';

const KHOA_CAU_TRUOC = 'gia-pha-cau-dao-hieu-truoc';
const KHOA_DA_VAO = 'gia-pha-da-vao-phien-nay';

// Mỗi lần mở app hiện ngẫu nhiên 1 trong 100 câu châm ngôn đạo hiếu,
// tránh lặp lại câu của lần mở trước. Bấm "Vào xem gia phả" là vào luôn,
// không cản người dùng.
export function danhDauDaXemChao() {
  try { sessionStorage.setItem(KHOA_DA_VAO, '1'); } catch { /* vẫn vào bình thường */ }
}

export function useCauDaoHieu(): string {
  return useMemo(() => {
    let truoc = -1;
    try { truoc = Number(localStorage.getItem(KHOA_CAU_TRUOC) ?? -1); } catch { truoc = -1; }
    let i = Math.floor(Math.random() * CHAM_NGON_DAO_HIEU.length);
    if (CHAM_NGON_DAO_HIEU.length > 1 && i === truoc) i = (i + 1) % CHAM_NGON_DAO_HIEU.length;
    try { localStorage.setItem(KHOA_CAU_TRUOC, String(i)); } catch { /* vẫn hiện câu */ }
    return CHAM_NGON_DAO_HIEU[i];
  }, []);
}

export function ManChaoDaoHieu({ cau, tenHo }: { cau: string; tenHo?: string }) {
  const [daVao, setDaVao] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(KHOA_DA_VAO) === '1';
    } catch {
      return false;
    }
  });
  const vaoGiaPha = () => {
    try {
      sessionStorage.setItem(KHOA_DA_VAO, '1');
    } catch {
      // Không lưu được thì vẫn vào bình thường.
    }
    setDaVao(true);
  };

  if (daVao) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-gradient-to-b from-red-950 via-red-900 to-red-950 px-5 py-8 text-center"
      role="dialog"
      aria-label="Màn chào đạo hiếu"
    >
      <button
        type="button"
        onClick={vaoGiaPha}
        aria-label="Đóng màn chào"
        className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/50 text-amber-200 cursor-pointer"
      >
        <X className="h-5 w-5" />
      </button>
      <img
        src="/images/ui-title-banner.png"
        alt="Gia phả dòng tộc"
        className="w-full max-w-md h-auto rounded-xl shadow-lg border-2 border-amber-500/50"
      />
      <div className="cover-do-vang-kim mt-8 w-full max-w-md rounded-3xl p-7 sm:p-8">
        <h1 className="chu-vang-kim font-chieu-thu uppercase leading-none">
          <span className="block text-[2rem] sm:text-4xl tracking-[0.06em]">GIA PHẢ DÒNG TỘC</span>
          {tenHo?.trim() ? (
            <span className="mt-1.5 block text-4xl sm:text-5xl tracking-[0.1em]">HỌ {tenHo.trim().toLocaleUpperCase('vi-VN')}</span>
          ) : null}
        </h1>
        <p className="font-thu-phap mt-4 text-[2rem] sm:text-4xl font-bold leading-snug text-black [text-shadow:0_1px_0_rgba(255,220,140,0.45)]">
          “{cau}”
        </p>
        <button
          type="button"
          onClick={vaoGiaPha}
          className="nut-vao-gia-pha mt-7 min-h-[52px] w-full rounded-2xl px-6 py-3 cursor-pointer transition"
        >
          <span className="chu-vang-kim text-lg font-extrabold tracking-wide">Vào xem gia phả</span>
        </button>
      </div>
    </div>
  );
}
