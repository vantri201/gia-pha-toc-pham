// Nối chi đơn giản: thay lối vào sơ đồ "Kéo – Ngắt – Nối" khó hiểu.
// Một danh sách dọc, 3 bước rõ ràng:
//   1. Chọn đầu chi chưa nối bố/mẹ (thấy số người trong chi)
//   2. Chọn bố (gõ tìm theo tên) rồi chọn mẹ trong các vợ của bố
//   3. Xem trước (số người, đời mới)
//   4. Điền Bạn là ai + Người xác nhận/nguồn ngay trong thẻ, trước nút Nối
//      (có cảnh báo trùng thì tích xác nhận tại đây) -> bấm Nối -> màn So sánh.
// Thiếu ô nào bấm Nối sẽ cuộn/focus tới đúng ô đó, không alert cụt: ô xác
// nhận từng nằm trên cùng ngoài panel, người dùng không thấy để điền.
// Hoàn tác dùng ngăn xếp hoàn tác chung của tab (nút ở đây + thanh công cụ).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Link2, RotateCcw, Search } from 'lucide-react';
import type { Member } from '../../types/genealogy';
import { branchHeads, branchLinkDuplicateWarnings, previewBranchLink } from '../../utils/branchLink';
import { boDau, PersonIndex, readTenBoMarker, tenDep } from '../../utils/lineage';
import { wivesOfHusband } from '../../utils/wifeOrder';
import { PersonPicker } from '../common/PersonPicker';
import { ChangeContextFields } from './ChangeContextFields';

interface Props {
  members: Member[];
  index: PersonIndex;
  /** Mở màn So sánh với các hàng sắp ghi (luồng lưu chung của tab). */
  onLink: (rows: Member[], label: string) => void;
  onUndo: () => void;
  undoCount: number;
  undoLabel?: string;
  onOpenMember: (member: Member) => void;
  /** Nhật ký sửa: điền ngay trong panel trước nút Nối, không để trên cùng tab. */
  editorName: string;
  onEditorNameChange: (name: string) => void;
  confirmedBy: string;
  onConfirmedByChange: (value: string) => void;
}

const wifeLabel = (pos: number) => (pos === 0 ? 'Vợ cả' : pos === 1 ? 'Vợ hai' : `Vợ thứ ${pos + 1}`);

export const BranchLinkPanel: React.FC<Props> = ({
  members,
  index,
  onLink,
  onUndo,
  undoCount,
  undoLabel,
  onOpenMember,
  editorName,
  onEditorNameChange,
  confirmedBy,
  onConfirmedByChange,
}) => {
  const heads = useMemo(() => branchHeads(members), [members]);
  const [filter, setFilter] = useState('');
  const [headId, setHeadId] = useState('');
  const [fatherId, setFatherId] = useState('');
  // null = chưa chọn mẹ; '' = đã chọn "Chưa rõ mẹ"; còn lại là id vợ của bố.
  const [motherChoice, setMotherChoice] = useState<string | null>(null);
  // Có cảnh báo trùng lặp thì phải điền người xác nhận + tích đã kiểm tra
  // ngay trước nút Nối mới nối được.
  const [ackDuplicate, setAckDuplicate] = useState(false);
  // Ô còn thiếu vừa bị nhắc: viền đỏ + câu nhắc inline, cuộn/focus tới ô.
  const [missingField, setMissingField] = useState<'editor' | 'confirmed' | 'ack' | null>(null);
  const editorNameInputRef = useRef<HTMLInputElement | null>(null);
  const confirmedByInputRef = useRef<HTMLInputElement | null>(null);
  const ackDuplicateRef = useRef<HTMLInputElement | null>(null);
  const focusField = (el: HTMLInputElement | null) => {
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // focus sau cuộn, preventScroll để không giật ngược lên đầu panel.
    window.setTimeout(() => el.focus({ preventScroll: true }), 250);
  };
  const resetAck = () => {
    setAckDuplicate(false);
    setMissingField(null);
  };

  const info = heads.find((h) => h.head.id === headId) ?? null;
  const father = fatherId ? index.byId.get(fatherId) : undefined;
  const wives = useMemo(
    () => (father ? wivesOfHusband(members, father.id) : []),
    [father, members],
  );

  // Đầu chi đã nối xong (biến mất khỏi danh sách) thì đóng thẻ đang mở.
  useEffect(() => {
    if (headId && !heads.some((h) => h.head.id === headId)) {
      setHeadId('');
      setFatherId('');
      setMotherChoice(null);
      resetAck();
    }
    // resetAck chỉ set state, không phụ thuộc giá trị nào.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heads, headId]);

  const pickHead = (id: string) => {
    setHeadId((cur) => (cur === id ? '' : id));
    setFatherId('');
    setMotherChoice(null);
    resetAck();
  };

  const pickFather = (id: string) => {
    setFatherId(id);
    resetAck();
    const ws = id ? wivesOfHusband(members, id) : [];
    // Bố đúng 1 vợ thì chọn sẵn mẹ là vợ đó; nhiều vợ phải tự chọn,
    // không đoán vợ cả. Bố chưa có vợ thì mẹ để trống.
    setMotherChoice(ws.length === 1 ? ws[0].id : ws.length === 0 ? '' : null);
  };

  const preview =
    info && fatherId && motherChoice !== null
      ? previewBranchLink(members, info.head.id, fatherId, motherChoice)
      : null;

  // Cảnh báo trùng lặp hiện ngay khi mở đầu chi (trùng tên+năm với người đã
  // có trên app) và cập nhật theo bố/mẹ sắp chọn (trùng ID bố/mẹ, trùng
  // bố/mẹ) — luôn trước khi bấm Nối.
  const duplicateWarnings = useMemo(
    () =>
      info
        ? branchLinkDuplicateWarnings(members, info.head.id, fatherId, motherChoice ?? '')
        : [],
    [info, members, fatherId, motherChoice],
  );

  const q = boDau(filter);
  const visible = q
    ? heads.filter((h) =>
        boDau(`${h.head.ho_ten} ${h.head.biet_danh ?? ''} ${readTenBoMarker(h.head.ghi_chu)}`).includes(q),
      )
    : heads;

  return (
    <div className="flex-1 overflow-y-auto bg-[#fdf8ef]">
      <div className="max-w-3xl mx-auto px-3 sm:px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-red-900 flex items-center gap-2">
              <Link2 className="w-5 h-5" /> Nối chi
            </h2>
            <p className="text-sm text-stone-600">
              Đầu chi chưa nối bố/mẹ: <strong>{heads.length} chi</strong>. Chọn một chi, chọn bố,
              chọn mẹ, xem trước rồi bấm <strong>Nối</strong>. Cả chi theo đầu chi vào cây.
            </p>
          </div>
          <button
            type="button"
            onClick={onUndo}
            disabled={undoCount === 0}
            title={undoLabel ? `Hoàn tác: ${undoLabel}` : 'Chưa có thao tác cần hoàn tác'}
            className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 text-stone-800 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Hoàn tác ({undoCount})
          </button>
        </div>

        {heads.length > 3 ? (
          <label className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2 focus-within:border-red-700">
            <Search className="w-5 h-5 text-stone-400 shrink-0" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Tìm đầu chi theo tên (không cần dấu)"
              className="flex-1 min-w-0 outline-none text-[16px] bg-transparent"
            />
          </label>
        ) : null}

        {heads.length === 0 ? (
          <div className="bg-white rounded-2xl border border-emerald-200 px-4 py-8 text-center text-emerald-800 font-semibold flex flex-col items-center gap-2">
            <CheckCircle2 className="w-6 h-6" />
            Không còn đầu chi chưa nối bố/mẹ. Mọi chi đã vào cây.
          </div>
        ) : visible.length === 0 ? (
          <p className="text-sm text-stone-600 bg-white rounded-xl border border-stone-200 px-4 py-4">
            Không thấy đầu chi nào khớp “{filter}”.
          </p>
        ) : (
          visible.map((h) => {
            const head = h.head;
            const open = head.id === headId;
            const tenBo = readTenBoMarker(head.ghi_chu);
            return (
              <div
                key={head.id}
                className={`bg-white rounded-2xl border-2 ${open ? 'border-red-800' : 'border-stone-200'}`}
              >
                <button
                  type="button"
                  onClick={() => pickHead(head.id)}
                  className="w-full text-left px-4 py-3 cursor-pointer"
                  aria-expanded={open}
                >
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-extrabold text-[17px] text-stone-900">{tenDep(head)}</span>
                    {head.biet_danh ? <span className="text-stone-600">({head.biet_danh})</span> : null}
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                      Chưa nối bố/mẹ
                    </span>
                  </span>
                  <span className="block text-sm text-stone-600 mt-0.5">
                    Đời {head.doi}
                    {head.nam_sinh ? ` · s. ${head.nam_sinh}` : ''} · Chi này có{' '}
                    <strong>{h.count} người</strong> (gồm vợ và con cháu)
                    {tenBo ? ` · Tên bố đã ghi: ${tenBo}` : ''}
                  </span>
                </button>

                {open ? (
                  <div className="px-4 pb-4 space-y-4 border-t border-stone-100 pt-3">
                    {duplicateWarnings.length > 0 ? (
                      <div className="rounded-xl bg-rose-50 border-2 border-rose-400 px-3.5 py-3 text-[15px] text-rose-950 space-y-2">
                        <div className="font-extrabold flex items-center gap-2">
                          <AlertTriangle className="w-5 h-5 shrink-0" />
                          Cảnh báo trùng lặp ({duplicateWarnings.length}) — kiểm tra trước khi nối
                        </div>
                        <ul className="list-disc pl-5 space-y-1.5">
                          {duplicateWarnings.slice(0, 8).map((w, i) => (
                            <li key={i}>
                              <strong>{w.title}:</strong> {w.detail}
                            </li>
                          ))}
                        </ul>
                        {duplicateWarnings.length > 8 ? (
                          <p className="font-semibold">
                            Còn {duplicateWarnings.length - 8} cảnh báo trùng nữa trong chi này.
                          </p>
                        ) : null}
                        <p className="font-semibold">
                          Điền họ tên người xác nhận và tích xác nhận ở bước 4 ngay trước nút
                          Nối bên dưới mới nối được.
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <div className="font-bold text-[15px] mb-1.5">
                        1. Chọn bố của {tenDep(head)}
                      </div>
                      <PersonPicker
                        index={index}
                        value={fatherId}
                        onChange={pickFather}
                        title={`Chọn bố của ${tenDep(head)}`}
                        placeholder="Bấm để gõ tìm tên bố"
                        vaiTro={['xuat_dinh']}
                        defaultDoi={head.doi > 1 ? head.doi - 1 : null}
                        excludeIds={h.branchIds}
                      />
                    </div>

                    {father ? (
                      <div>
                        <div className="font-bold text-[15px] mb-1.5">
                          2. Chọn mẹ (vợ của ông {tenDep(father)})
                        </div>
                        {wives.length === 0 ? (
                          <p className="text-sm text-stone-600">
                            Ông chưa có vợ trong gia phả — mẹ để trống, bổ sung sau.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {wives.map((w, i) => (
                              <label
                                key={w.id}
                                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer ${
                                  motherChoice === w.id
                                    ? 'border-red-800 bg-red-50'
                                    : 'border-stone-200 hover:bg-amber-50'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`me-${head.id}`}
                                  className="w-5 h-5 shrink-0"
                                  checked={motherChoice === w.id}
                                  onChange={() => { setMotherChoice(w.id); resetAck(); }}
                                />
                                <span className="text-[15px]">
                                  <strong>{wifeLabel(i)}</strong> — bà {tenDep(w)}
                                  {w.nam_sinh ? <span className="text-stone-500"> · s. {w.nam_sinh}</span> : null}
                                </span>
                              </label>
                            ))}
                            <label
                              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer ${
                                motherChoice === ''
                                  ? 'border-red-800 bg-red-50'
                                  : 'border-stone-200 hover:bg-amber-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`me-${head.id}`}
                                className="w-5 h-5 shrink-0"
                                checked={motherChoice === ''}
                                onChange={() => { setMotherChoice(''); resetAck(); }}
                              />
                              <span className="text-[15px]">Chưa rõ mẹ (để trống, chọn sau)</span>
                            </label>
                            {motherChoice === null ? (
                              <p className="text-sm font-semibold text-amber-800">
                                Ông có {wives.length} vợ — chọn mẹ ở trên rồi mới nối được.
                              </p>
                            ) : null}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {preview ? (
                      preview.ok ? (
                        <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-3 text-[15px] text-stone-800 space-y-1">
                          <div className="font-bold">3. Xem trước khi nối</div>
                          <p>
                            Chi <strong>{tenDep(head)}</strong> ({preview.count} người) nối vào ông{' '}
                            <strong>{tenDep(preview.father)}</strong>
                            {preview.mother ? (
                              <>
                                {' '}
                                và bà <strong>{tenDep(preview.mother)}</strong>
                              </>
                            ) : (
                              ' (chưa rõ mẹ)'
                            )}
                            .
                          </p>
                          <p>
                            Đời đầu chi: <strong>{preview.oldDoi} → {preview.newDoi}</strong>
                            {preview.delta === 0
                              ? ' — cả chi giữ nguyên đời.'
                              : ` — cả ${preview.count} người trong chi dịch ${
                                  preview.delta > 0 ? '+' : ''
                                }${preview.delta} đời (đời sâu nhất thành ${preview.maxDoiAfter}).`}
                          </p>
                          <p>
                            {tenDep(head)} xếp Thứ {preview.thuTu} trong nhà ông{' '}
                            {tenDep(preview.father)} (cuối anh chị em hiện có; trên cây con vợ cả
                            bên trái, con vợ hai bên phải).
                          </p>
                          <p className="text-sm text-stone-600">
                            Bấm Nối sẽ mở màn So sánh để kiểm tra trước khi lưu. Lưu xong vẫn
                            Hoàn tác được.
                          </p>
                        </div>
                      ) : (
                        <p className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-3 text-[15px] font-semibold text-rose-900">
                          {preview.error}
                        </p>
                      )
                    ) : null}

                    {/* Bước 4: người xác nhận nằm ngay trong panel, trước nút
                        Nối — không để trên cùng ngoài màn hình nối chi. */}
                    <div className="space-y-2">
                      <div className="font-bold text-[15px]">
                        4. Người xác nhận trước khi nối
                      </div>
                      <ChangeContextFields
                        hideLockReason
                        editorName={editorName}
                        onEditorNameChange={(name) => {
                          onEditorNameChange(name);
                          if (missingField === 'editor') setMissingField(null);
                        }}
                        confirmedBy={confirmedBy}
                        onConfirmedByChange={(value) => {
                          onConfirmedByChange(value);
                          if (missingField === 'confirmed') setMissingField(null);
                        }}
                        editorNameInputRef={editorNameInputRef}
                        confirmedByInputRef={confirmedByInputRef}
                        invalidField={
                          missingField === 'editor' || missingField === 'confirmed'
                            ? missingField
                            : null
                        }
                      />
                      {duplicateWarnings.length > 0 ? (
                        <label
                          className={`flex items-start gap-2.5 rounded-xl border-2 px-3.5 py-3 font-semibold cursor-pointer ${
                            missingField === 'ack'
                              ? 'border-rose-600 bg-rose-50 ring-2 ring-rose-300'
                              : 'border-rose-300 bg-rose-50'
                          }`}
                        >
                          <input
                            ref={ackDuplicateRef}
                            type="checkbox"
                            aria-invalid={missingField === 'ack'}
                            className="mt-0.5 w-6 h-6 shrink-0"
                            checked={ackDuplicate}
                            onChange={(e) => {
                              setAckDuplicate(e.target.checked);
                              if (e.target.checked && missingField === 'ack') {
                                setMissingField(null);
                              }
                            }}
                          />
                          <span>
                            Tôi đã kiểm tra {duplicateWarnings.length} cảnh báo trùng lặp trên,
                            vẫn nối chi này.
                          </span>
                        </label>
                      ) : null}
                      {missingField ? (
                        <p role="alert" className="font-bold text-rose-800 text-[15px]">
                          {missingField === 'editor'
                            ? 'Chưa nối được: điền "Bạn là ai" ở ô vừa cuộn tới.'
                            : missingField === 'confirmed'
                              ? 'Chưa nối được: điền họ tên "Người xác nhận / nguồn" ở ô vừa cuộn tới.'
                              : 'Chưa nối được: tích xác nhận đã kiểm tra cảnh báo trùng lặp ở ô vừa cuộn tới.'}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!preview?.ok}
                        onClick={() => {
                          if (!preview?.ok) return;
                          // Thiếu xác nhận thì cuộn/focus tới đúng ô, không
                          // alert cụt và không nối. Đủ mới nối.
                          if (!editorName.trim()) {
                            setMissingField('editor');
                            focusField(editorNameInputRef.current);
                            return;
                          }
                          if (!confirmedBy.trim()) {
                            setMissingField('confirmed');
                            focusField(confirmedByInputRef.current);
                            return;
                          }
                          if (duplicateWarnings.length > 0 && !ackDuplicate) {
                            setMissingField('ack');
                            focusField(ackDuplicateRef.current);
                            return;
                          }
                          setMissingField(null);
                          onLink(
                            preview.rows,
                            `🔗 Nối chi ${tenDep(head)} (${preview.count} người) vào ông ${tenDep(preview.father)} (Đời ${preview.newDoi})${
                              duplicateWarnings.length > 0
                                ? ` — đã kiểm tra ${duplicateWarnings.length} cảnh báo trùng, người xác nhận: ${confirmedBy.trim()}`
                                : ''
                            }`,
                          );
                        }}
                        className="px-5 py-2.5 rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-40 text-white font-extrabold text-[16px] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Link2 className="w-5 h-5" /> Nối
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMember(head)}
                        className="px-4 py-2.5 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold cursor-pointer"
                      >
                        Sửa hồ sơ đầu chi
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
