import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, List, ShieldCheck, X } from 'lucide-react';
import type { Member, MemberConfirmation, PendingRequest } from '../../types/genealogy';
import { XAC_NHAN_LABELS } from '../../types/genealogy';
import {
  allDisputes,
  branchProgress,
  confirmationCounts,
  distinctDungNames,
  progressByGeneration,
} from '../../utils/confirmation';
import { confirmationStatusBadgeClass } from '../common/ConfirmationPage';
import { chiNam } from '../../utils/genealogyRules';
import { isPrintVisible } from '../../utils/printVisibility';
import { XAC_NHAN_NOT_ACTIVATED_MSG } from '../../hooks/useGenealogyStore';

interface Props {
  open: boolean;
  members: Member[];
  confirmations: MemberConfirmation[];
  pendingRequests: PendingRequest[];
  available: boolean;
  editorName: string;
  onEditorNameChange: (name: string) => void;
  onApproveConfirmation: (member: Member, adminName: string) => Promise<boolean>;
  onConfirmMember: (member: Member, byName: string) => Promise<unknown>;
  onOpenMember: (member: Member) => void;
  onClose: () => void;
  /**
   * Lệnh 037 + anh Hán 16/12: Thành viên cũng mở được bảng này, xem tiến độ
   * và xem danh sách từng chi. false (mặc định) = ẩn danh sách chờ
   * duyệt/tranh chấp và nút Duyệt. Chỉ App truyền true khi role là admin.
   * Ô "Bạn là ai" ở đầu bảng hiện cho cả hai vai để bấm XÁC NHẬN một chạm.
   */
  isAdmin?: boolean;
}

/**
 * Bảng "Tiến độ xác nhận" (mục 4). Admin: đủ chức năng. Thành viên: xem
 * số liệu Tổng, theo chi (bấm Hiển thị danh sách, lọc Tất cả/Đã/Chưa),
 * theo đời; danh sách chờ
 * duyệt/tranh chấp cùng nút Duyệt vẫn chỉ dành cho Admin.
 * Anh Hán 21:23 16/12: tên người xác nhận ghi một lần ở ô "Bạn là ai" đầu
 * bảng, bấm nút cam XÁC NHẬN là chuyển xanh luôn, không gõ tên từng hàng.
 */
export function ConfirmationProgressModal({
  open,
  members,
  confirmations,
  pendingRequests,
  available,
  editorName,
  onEditorNameChange,
  onApproveConfirmation,
  onConfirmMember,
  onOpenMember,
  onClose,
  isAdmin = false,
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loc, setLoc] = useState<'tat_ca' | 'da' | 'chua'>('tat_ca');
  const [chiMo, setChiMo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [confirmName, setConfirmName] = useState(() => {
    try { return localStorage.getItem('gia_pha_xac_nhan_name_v1') ?? ''; } catch { return ''; }
  });
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState('');
  const [justConfirmedIds, setJustConfirmedIds] = useState<Set<string>>(new Set());

  const visibleMembers = useMemo(() => members.filter(isPrintVisible), [members]);
  const counts = useMemo(() => confirmationCounts(members), [members]);
  const progress = useMemo(() => branchProgress(members), [members]);
  const byGeneration = useMemo(() => progressByGeneration(members), [members]);
  const disputes = useMemo(() => allDisputes(pendingRequests), [pendingRequests]);
  const waitingList = useMemo(
    () => visibleMembers.filter((m) => m.xac_nhan === 'cho_duyet'),
    [visibleMembers],
  );
  const disputeList = useMemo(
    () =>
      visibleMembers.filter(
        (m) => m.xac_nhan === 'tranh_chap' || disputes.has(m.id),
      ),
    [visibleMembers, disputes],
  );

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  if (!open) return null;


  const approve = async (member: Member) => {
    if (!isAdmin) return;
    setErrorMsg('');
    if (!editorName.trim()) {
      setErrorMsg('Cần điền "Bạn là ai" (tên Admin) ở ô phía trên trước khi duyệt xác nhận.');
      return;
    }
    setBusyId(member.id);
    try {
      await onApproveConfirmation(member, editorName);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không duyệt được xác nhận.');
    } finally {
      setBusyId(null);
    }
  };

  const danhSachChi = (memberIds: Set<string>) =>
    [...memberIds]
      .map((id) => byId.get(id))
      .filter((m): m is Member => Boolean(m))
      .filter((m) =>
        loc === 'tat_ca'
          ? true
          : loc === 'da'
            ? m.xac_nhan === 'da_xac_nhan'
            : m.xac_nhan !== 'da_xac_nhan' || justConfirmedIds.has(m.id),
      )
      .sort((a, b) => a.doi - b.doi || a.thu_tu - b.thu_tu || a.ho_ten.localeCompare(b.ho_ten, 'vi'));

  const confirmFromList = async (member: Member) => {
    // Một chạm: dùng đúng tên đã ghi ở ô "Bạn là ai" phía trên.
    const name = isAdmin ? editorName.trim() : confirmName.trim();
    setConfirmError('');
    if (!name) {
      setConfirmError('Cần điền "Bạn là ai" (họ tên người xác nhận) ở ô phía trên trước, rồi bấm XÁC NHẬN.');
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nameInputRef.current?.focus();
      return;
    }
    setConfirmBusyId(member.id);
    try {
      const ok = await onConfirmMember(member, name);
      if (ok === false) throw new Error('Không lưu được lượt xác nhận.');
      try { localStorage.setItem('gia_pha_xac_nhan_name_v1', name); } catch { /* ignore */ }
      setJustConfirmedIds((prev) => new Set(prev).add(member.id));
    } catch (err: any) {
      setConfirmError(err?.message || 'Không lưu được lượt xác nhận.');
    } finally {
      setConfirmBusyId(null);
    }
  };

  const danhSach = (memberIds: Set<string>) => {
    const list = danhSachChi(memberIds);
    if (list.length === 0)
      return <p className="px-3 py-2 text-xs text-stone-500">Không có người nào ở lựa chọn này.</p>;
    return (
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {list.map((m) => {
          const isConfirmed = m.xac_nhan === 'da_xac_nhan';
          return (
            <li key={m.id} className="px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => onOpenMember(m)} className="min-w-0 flex-1 text-left cursor-pointer">
                  <span className="block break-words text-sm font-bold text-stone-900">{m.ho_ten}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-stone-600">
                    Đời {m.doi} • Năm sinh: {chiNam(m.nam_sinh) || '—'} • Năm mất: {chiNam(m.ngay_mat) || '—'} • Ngày giỗ: {m.ngay_gio_am ? `${m.ngay_gio_am} ÂL` : '—'}
                  </span>
                </button>
                {isConfirmed ? (
                  <span data-da-xac-nhan-xanh className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white">
                    <Check className="h-4 w-4" /> Đã xác nhận
                  </span>
                ) : (
                  <button
                    type="button"
                    data-xac-nhan-cam
                    disabled={!available || confirmBusyId === m.id}
                    onClick={() => { void confirmFromList(m); }}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-orange-500 px-3 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-orange-600 disabled:opacity-45 cursor-pointer"
                  >
                    <Check className="h-4 w-4" /> {confirmBusyId === m.id ? 'Đang lưu…' : 'XÁC NHẬN'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  const nutDanhSach = (key: string) => (
    <button
      type="button"
      data-hien-thi-danh-sach-chi
      aria-expanded={chiMo === key}
      onClick={() => setChiMo(chiMo === key ? null : key)}
      className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
    >
      <List className="h-4 w-4" /> {chiMo === key ? 'Ẩn danh sách' : 'Hiển thị danh sách'}
      {chiMo === key ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
    </button>
  );

  const memberRow = (m: Member, action?: React.ReactNode) => (
    <div
      key={m.id}
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2"
    >
      <button
        type="button"
        onClick={() => onOpenMember(m)}
        className="text-left min-w-0 cursor-pointer"
        title="Mở thẻ chi tiết"
      >
        <span className="font-bold text-stone-900 text-sm">{m.ho_ten}</span>
        <span className="block text-xs text-stone-500">
          Đời {m.doi} • {distinctDungNames(confirmations, m.id).length} lượt "Đúng" khác người
          {disputes.has(m.id) &&
            ` • Tranh chấp ô: ${disputes.get(m.id)!.map((c) => c.field).join(', ')}`}
        </span>
      </button>
      <div className="flex items-center gap-2 shrink-0">
        <span
          className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${confirmationStatusBadgeClass(m.xac_nhan)}`}
        >
          {XAC_NHAN_LABELS[m.xac_nhan ?? 'chua']}
        </span>
        {action}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div
        className="bg-[#fdfaf3] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-stone-200 sticky top-0 bg-[#fdfaf3] rounded-t-2xl z-10">
          <h2 className="flex items-center gap-2 font-bold text-lg text-red-900">
            <ShieldCheck className="w-5 h-5" /> Tiến độ xác nhận cả họ
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 sm:p-5 space-y-5 text-sm">
          {!available && (
            <div className="rounded-xl border border-amber-400 bg-amber-50 p-3.5 text-amber-950">
              <strong>Chưa kích hoạt.</strong> {XAC_NHAN_NOT_ACTIVATED_MSG} Bảng dưới đây vẫn tính
              theo dữ liệu hiện có (mọi người "Chưa xác nhận") để xem trước cách chia chi.
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-2">
            <div className="font-bold text-stone-900">
              Tổng: Đã xác nhận {counts.da_xac_nhan}/{visibleMembers.length} • Chờ duyệt {counts.cho_duyet}{' '}
              • Tranh chấp {counts.tranh_chap} • Chưa xác nhận {counts.chua}
            </div>
            {isAdmin ? (
              <p className="text-xs text-stone-600 leading-relaxed">
                {progress.note} Tên người xác nhận là <strong>tự khai</strong> — lượt "Đúng" là{' '}
                <strong>gợi ý</strong> cho Admin, <strong>không phải bằng chứng</strong>; chỉ Admin
                chuyển "Đã xác nhận" sau khi tự kiểm tra.
              </p>
            ) : (
              <p data-tien-do-thanh-vien className="text-xs text-stone-600 leading-relaxed">
                {progress.note} Bấm "Hiển thị danh sách" ở từng chi để xem người trong chi theo lựa chọn Tất cả / Đã xác nhận / Chưa xác nhận. Điền họ tên ở ô "Bạn là ai" phía trên một lần, thông tin đúng thì bấm nút cam "XÁC NHẬN", người đó chuyển "Đã xác nhận" màu xanh lá ngay.
              </p>
            )}
            <label className="block text-xs">
              <span className="font-bold text-stone-700">{isAdmin ? 'Bạn là ai? (tên Admin duyệt xác nhận)' : 'Bạn là ai? (họ tên người xác nhận)'}</span>
              <input
                ref={nameInputRef}
                data-ten-nguoi-xac-nhan
                value={isAdmin ? editorName : confirmName}
                onChange={(e) => {
                  if (isAdmin) onEditorNameChange(e.target.value);
                  else setConfirmName(e.target.value);
                  setConfirmError('');
                }}
                placeholder={isAdmin ? 'Họ tên Admin (lưu lại cho lần sau, ghi vào nhật ký)' : 'Họ tên bạn (điền một lần, máy tự nhớ)'}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
              />
            </label>
            {confirmError && <div className="text-rose-700 font-semibold text-xs">{confirmError}</div>}
            {isAdmin && errorMsg && <div className="text-rose-700 font-semibold text-xs">{errorMsg}</div>}
          </div>

          <section>
            <h3 className="font-bold text-stone-900 mb-2">Theo chi (đầu chi đời {progress.headDoi})</h3>
            <div className="mb-2 grid grid-cols-3 gap-1 rounded-xl border border-stone-200 bg-white p-1" role="group" aria-label="Lọc danh sách theo xác nhận">
              {([
                ['tat_ca', 'Tất cả'],
                ['da', 'Đã xác nhận'],
                ['chua', 'Chưa xác nhận'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  data-loc-tien-do={value}
                  aria-pressed={loc === value}
                  onClick={() => setLoc(value)}
                  className={`min-h-11 rounded-lg px-1 py-2 text-xs font-bold cursor-pointer ${loc === value ? 'bg-red-900 text-white' : 'text-stone-700 hover:bg-stone-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {progress.ancestors.total > 0 && (
                <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="font-bold text-stone-900">Đời trên đầu chi (Cụ Tổ…)</div>
                      <div className="text-xs text-stone-600">Đã xác nhận {progress.ancestors.confirmed}/{progress.ancestors.total}</div>
                    </div>
                    {nutDanhSach('ancestors')}
                  </div>
                  {chiMo === 'ancestors' && danhSach(progress.ancestors.memberIds)}
                </div>
              )}
              {progress.branches.map((b) => (
                <div key={b.head.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => onOpenMember(b.head)} className="text-left font-bold text-red-900 hover:underline cursor-pointer">
                        {b.head.ho_ten}
                      </button>
                      <div className="text-xs text-stone-600">
                        Đời {b.head.doi} • Đã xác nhận {b.confirmed}/{b.total}
                        {b.waiting > 0 && ` • Chờ duyệt ${b.waiting}`}
                        {b.disputed > 0 && ` • Tranh chấp ${b.disputed}`}
                      </div>
                    </div>
                    {nutDanhSach(b.head.id)}
                  </div>
                  {chiMo === b.head.id && danhSach(b.memberIds)}
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="font-bold text-stone-900 mb-2">Theo đời</h3>
            <div className="flex flex-wrap gap-1.5">
              {byGeneration.map((g) => (
                <span key={g.doi} className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white text-xs font-semibold">
                  Đời {g.doi}: {g.confirmed}/{g.total}
                  {g.waiting > 0 && ` • chờ ${g.waiting}`}
                  {g.disputed > 0 && ` • tranh chấp ${g.disputed}`}
                </span>
              ))}
            </div>
          </section>

          {isAdmin && (
          <>
          <section>
            <h3 className="font-bold text-stone-900 mb-2">
              Chờ Admin duyệt xác nhận ({waitingList.length})
            </h3>
            {waitingList.length === 0 ? (
              <p className="text-stone-500 text-xs">
                Chưa có ai đủ 2 lượt "Đúng" của 2 người khác nhau (và không còn đề xuất sửa đang chờ).
              </p>
            ) : (
              <div className="space-y-1.5">
                {waitingList.map((m) =>
                  memberRow(
                    m,
                    <button
                      type="button"
                      disabled={!available || busyId === m.id}
                      onClick={() => void approve(m)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Duyệt Đã xác nhận
                    </button>,
                  ),
                )}
              </div>
            )}
          </section>

          <section>
            <h3 className="font-bold text-stone-900 mb-2">Tranh chấp ({disputeList.length})</h3>
            {disputeList.length === 0 ? (
              <p className="text-stone-500 text-xs">
                Không có tranh chấp (2 đề xuất đang chờ khác giá trị ở cùng một ô).
              </p>
            ) : (
              <div className="space-y-1.5">
                {disputeList.map((m) => memberRow(m))}
                <p className="text-xs text-stone-600">
                  Phân xử ở hàng chờ Duyệt: chọn một giá trị + bắt buộc ghi lý do (lý do vào nhật ký sửa).
                </p>
              </div>
            )}
          </section>
          </>
          )}
        </div>
      </div>
    </div>
  );
}
