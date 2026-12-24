import { EXCEL_TEMPLATE_URL, formatIssue, parseGiaPhaRows, readImportFileRows, type ExcelIssue } from '../../utils/excelImport';
import {
  branchExportLosses,
  collectAllMembers,
  collectBranchFromGeneration,
  collectBranchFromPerson,
  downloadBranchExcel,
} from '../../utils/excelBranchExport';
import { HelpButton } from './Guide';
import React, { useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  Download,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { Member, MemberChange, PendingRequest, UserRole } from '../../types/genealogy';
import { CompareChangesModal } from '../admin/CompareChangesModal';
import { SaoLuuPanel } from '../admin/SaoLuuPanel';
import type { FinalExportReason } from '../print/FinalExportSection';
import { buildMemberDiff, SelectedWritePlan } from '../../utils/diffCompare';
import { PasswordInput } from '../common/PasswordInput';
import {
  ExportRecord,
  MemberChangesResult,
  VersionConflictError,
} from '../../hooks/useGenealogyStore';

interface LoginModalProps {
  open: boolean;
  currentRole: UserRole;
  onLogin: (password: string, asAdmin?: boolean) => Promise<UserRole | null>;
  onLogout: () => void;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  currentRole,
  onLogin,
  onLogout,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;
  // Lệnh 037: một ô mật khẩu, một nút ĐĂNG NHẬP. App tự thử tài khoản
  // Thành viên rồi Admin; mật khẩu nào khớp vào đúng quyền đó, sai báo chung.
  const doLogin = async () => {
    if (busy) return;
    setBusy(true);
    const matched = await onLogin(password);
    setBusy(false);
    if (!matched) {
      setErr('Mật khẩu không đúng. Vui lòng kiểm tra lại.');
      return;
    }
    setPassword('');
    setErr('');
    onClose();
  };
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void doLogin();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div className="bg-[#fdfaf3] w-full max-w-md rounded-2xl shadow-2xl border border-amber-900/20 overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-red-900 to-stone-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-300" />
            <h2 className="font-bold text-base">Đăng Nhập Phân Quyền Gia Phả</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-white border border-stone-200 space-y-1.5">
            <div className="text-stone-500">Quyền hiện tại của bạn:</div>
            <div className="font-extrabold text-sm text-red-900 flex items-center justify-between">
              <span>
                {currentRole === 'admin'
                  ? '🛡️ Quản trị viên (Admin)'
                  : currentRole === 'member'
                  ? '👤 Thành viên dòng họ'
                  : '👁️ Khách xem (Mặc định)'}
              </span>
              {currentRole !== 'guest' && (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Đăng xuất
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-stone-700 mb-1">
              Nhập mật khẩu Thành viên hoặc Admin:
            </label>
            <PasswordInput
              value={password}
              onChange={setPassword}
              placeholder="Nhập mật khẩu để nâng quyền..."
              autoFocus
            />
            {err && <p className="text-red-700 font-semibold mt-1.5">{err}</p>}
          </div>

          {/* 16/12/2026 anh Hán chốt: dưới ô mật khẩu chỉ 1 nút ĐĂNG NHẬP.
              Mật khẩu của vai trò nào thì vào đúng tư cách đó
              (loginWithPassword tự thử cả hai, quyền lấy từ app_metadata). */}
          <button
            type="submit"
            disabled={busy}
            data-nut-dang-nhap
            className="w-full px-4 py-2.5 rounded-xl bg-red-800 hover:bg-red-900 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'ĐANG ĐĂNG NHẬP…' : 'ĐĂNG NHẬP'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface AdminBackupModalProps {
  open: boolean;
  members: Member[];
  requests: PendingRequest[];
  supabaseNeedsSeed: boolean;
  isSupabaseConfigured: boolean;
  editorName: string;
  onEditorNameChange: (name: string) => void;
  onSeedBundledToSupabase: () => Promise<void>;
  /** Ghi theo kế hoạch đã xác nhận ở màn hình So sánh (mục 2). */
  onCommitImport: (
    plan: SelectedWritePlan,
    label: string,
    ctx: { confirmedBy: string; changedBy: string },
  ) => Promise<void>;
  /** Đọc toàn bộ nhật ký sửa để xuất kèm; chưa kích hoạt thì available=false. */
  fetchAllMemberChanges?: () => Promise<MemberChangesResult>;
  fetchChangesForMembers?: (ids: string[]) => Promise<MemberChangesResult>;
  fetchChangesSince?: (sinceIso: string | null) => Promise<MemberChangesResult>;
  fetchFreshMembers?: () => Promise<Member[]>;
  getLastExportAt?: () => Promise<string | null>;
  recordExport?: (record: ExportRecord) => Promise<void>;
  prepareProposed?: (proposed: Member[], replaceAll: boolean) => Member[];
  /** Kiểm tra mật khẩu Admin (thay toàn bộ phải nhập lại). */
  /** Lệnh 024: kiểm thật mật khẩu Admin cho bước Thay toàn bộ. */
  onCheckAdminPassword?: (password?: string) => Promise<boolean>;
  /** Mục 4: ghi lý do xuất bản cuối vào nhật ký (trước khi tải file). */
  onLogFinalExportReasons?: (reasons: FinalExportReason[]) => Promise<void>;
  onClose: () => void;
}

export const AdminBackupModal: React.FC<AdminBackupModalProps> = ({
  open,
  members,
  supabaseNeedsSeed,
  isSupabaseConfigured,
  editorName,
  onEditorNameChange,
  onSeedBundledToSupabase,
  onCommitImport,
  fetchChangesForMembers,
  fetchFreshMembers,
  prepareProposed,
  onCheckAdminPassword,
  onClose,
}) => {
  const replaceAllMode = false;
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);
  // Màn hình So sánh trước khi nhập (mục 2): hủy = không ghi gì.
  const [compareState, setCompareState] = useState<{
    current: Member[];
    proposed: Member[];
    label: string;
    fileName: string;
    history: MemberChange[];
    historyAvailable: boolean;
    notice?: string;
    /** Lệnh 013: id người mới nhập Excel chưa có bố (R2 điền sẵn lý do). */
    unlinkedNewIds?: string[];
    nonce: number;
  } | null>(null);
  // Lệnh 013 (Excel): hook phải đứng trước câu return bên dưới, kẻo mở hộp là trang trắng.
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [excelIssues, setExcelIssues] = useState<{ errors: ExcelIssue[]; warnings: ExcelIssue[] } | null>(null);
  // Xuất file: tổng gia phả hoặc theo đời chọn.
  const [branchMode, setBranchMode] = useState<'total' | 'generation' | 'branch'>('total');
  const [branchRootId, setBranchRootId] = useState('');
  const [branchSearch, setBranchSearch] = useState('');
  const [branchDoi, setBranchDoi] = useState<number>(1);
  const doiOptions = useMemo(
    () => [...new Set(members.map((m) => m.doi))].sort((a, b) => a - b),
    [members],
  );
  const branchRoots = useMemo(
    () => members.filter((m) => m.vai_tro !== 'vo_dau').sort((a, b) => a.doi - b.doi || a.ho_ten.localeCompare(b.ho_ten, 'vi')),
    [members],
  );
  const branchSel = useMemo(
    () =>
      branchMode === 'branch'
        ? collectBranchFromPerson(members, branchRootId)
        : branchMode === 'total'
          ? collectAllMembers(members)
          : collectBranchFromGeneration(members, branchDoi),
    [members, branchMode, branchDoi, branchRootId, doiOptions],
  );

  if (!open) return null;

  const handleExportBranch = async () => {
    if (!branchSel.members.length || busy) return;
    setBusy(true);
    try {
      const root = branchRoots.find((m) => m.id === branchRootId);
      const title = branchMode === 'total' ? 'Tổng gia phả' : branchMode === 'branch' ? `Nhánh ${root?.ho_ten ?? ''} (đời ${root?.doi ?? ''})` : `Từ đời ${branchDoi}`;
      const fileName = await downloadBranchExcel(members, branchSel, { title, exportedAt: new Date() });
      setStatusMsg(
        `✅ Đã xuất ${branchSel.members.length} người ra ${fileName}.`,
      );
    } catch (err: any) {
      setStatusMsg(`❌ Chưa xuất được: ${err?.message || 'lỗi không rõ'}`);
    } finally {
      setBusy(false);
    }
  };

  // Nhập gia phả từ file Excel mẫu (cột STT). Chỉ thêm người mới.
  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (/\.xlsx$/i.test(file.name) && file.size > 5 * 1024 * 1024) {
      setStatusMsg('File Excel trên 5MB: lưu dạng file bảng tính nhẹ (CSV) rồi nhập lại giúp em.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    setExcelIssues(null);
    try {
      const rows = await readImportFileRows(file);
      const res = parseGiaPhaRows(rows, members);
      setExcelIssues({ errors: res.errors, warnings: res.warnings });
      if (res.errors.length > 0) {
        setStatusMsg(`Chưa nhập được: file có ${res.errors.length} lỗi (chữ đỏ bên dưới). Sửa trong Excel rồi tải lại.`);
        return;
      }
      const base = [...members, ...res.added];
      const proposed = prepareProposed ? prepareProposed(base, false) : base;
      setCompareState({
        current: members,
        proposed,
        label: `Nhập Excel "${file.name}" (thêm ${res.added.length} người${res.unlinkedCount ? `, ${res.unlinkedCount} chưa nối` : ''})`,
        fileName: file.name,
        history: [],
        historyAvailable: false,
        notice: res.warnings.length
          ? `${res.warnings.length} cảnh báo vàng (vẫn lưu được): ${res.warnings.slice(0, 3).map(formatIssue).join(' | ')}${res.warnings.length > 3 ? ' …' : ''}`
          : undefined,
        unlinkedNewIds: res.added.filter((m) => m.vai_tro !== 'vo_dau' && !m.id_bo && m.doi > 1).map((m) => m.id),
        nonce: Date.now(),
      });
    } catch (err: any) {
      setStatusMsg(`Chưa nhập được: ${err?.message || 'file không đọc được'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async (plan: SelectedWritePlan) => {
    if (!compareState) return;
    try {
      await onCommitImport(plan, compareState.label, {
        // Nhật ký: nguồn import_csv, người xác nhận = tên file nhập.
        confirmedBy: compareState.fileName,
        changedBy: editorName.trim(),
      });
      setCompareState(null);
      setStatusMsg(`✅ Đã nhập theo các thay đổi đã giữ từ file "${compareState.fileName}".`);
    } catch (err: any) {
      if (err instanceof VersionConflictError && fetchFreshMembers) {
        // Dữ liệu đã đổi trên máy khác: mở lại So sánh với bản mới nhất.
        const fresh = await fetchFreshMembers();
        const diff = buildMemberDiff(fresh, compareState.proposed, {
          mode: replaceAllMode ? 'replaceAll' : 'partial',
        });
        const involvedIds = [...new Set(diff.cells.map((c) => c.memberId))];
        let history = compareState.history;
        let historyAvailable = compareState.historyAvailable;
        if (fetchChangesForMembers && involvedIds.length > 0) {
          const res = await fetchChangesForMembers(involvedIds);
          history = res.rows;
          historyAvailable = res.available;
        }
        setCompareState({
          ...compareState,
          current: fresh,
          history,
          historyAvailable,
          notice: err.message,
          nonce: Date.now(),
        });
        return;
      }
      throw err;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div className="bg-[#fdfaf3] w-full max-w-lg rounded-2xl shadow-2xl border border-amber-900/20 overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-stone-900 to-red-900 text-white flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">Xuất nhập file dữ liệu</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[calc(100dvh-9rem)] overflow-y-auto">
          {isSupabaseConfigured && supabaseNeedsSeed && (
            <div className="p-3.5 rounded-xl bg-amber-100 border border-amber-400 text-amber-950 space-y-2">
              <div className="font-bold">
                ☁️ Bảng `members` trên Supabase hiện đang trống (0 bản ghi)!
              </div>
              <p>
                Bạn có thể bấm nút bên dưới để nạp ngay toàn bộ thành viên mẫu lên
                Supabase (tương đương chạy lệnh <code>npm run seed</code>).
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onSeedBundledToSupabase();
                    setStatusMsg('✅ Đã đồng bộ thành viên mẫu lên Supabase thành công!');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-red-800 hover:bg-red-900 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" /> Nạp thành viên mẫu lên Supabase ngay
              </button>
            </div>
          )}

          {isSupabaseConfigured && <SaoLuuPanel />}

          <a
            href={EXCEL_TEMPLATE_URL}
            download="mau-nhap-gia-pha.xlsx"
            className="min-h-[48px] p-3 rounded-xl border border-sky-400 bg-white hover:bg-sky-50 text-sky-950 font-bold flex items-center justify-center gap-2 text-sm"
          >
            <Download className="w-4 h-4" /> Tải file mẫu
          </a>

          <div className="bg-white rounded-xl border border-amber-300 p-4 space-y-2.5">
            <div className="font-bold text-stone-900 text-sm">Xuất file</div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => setBranchMode('total')} className={`min-h-[44px] p-2 rounded-xl font-bold cursor-pointer border ${branchMode === 'total' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-stone-800 border-stone-300 hover:bg-amber-50'}`}>Tổng gia phả</button>
              <button type="button" onClick={() => setBranchMode('generation')} className={`min-h-[44px] p-2 rounded-xl font-bold cursor-pointer border ${branchMode === 'generation' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-stone-800 border-stone-300 hover:bg-amber-50'}`}>Theo đời</button>
              <button type="button" onClick={() => setBranchMode('branch')} className={`min-h-[44px] p-2 rounded-xl font-bold cursor-pointer border ${branchMode === 'branch' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-stone-800 border-stone-300 hover:bg-amber-50'}`}>Theo chi</button>
            </div>
            {branchMode === 'generation' && (
              <select value={branchDoi} onChange={(e) => setBranchDoi(Number(e.target.value))} className="w-full min-h-[44px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-sm" aria-label="Chọn đời bắt đầu">
                {doiOptions.map((d) => (<option key={d} value={d}>Từ đời {d}</option>))}
              </select>
            )}
            {branchMode === 'branch' && (
              <div className="space-y-2">
                <input value={branchSearch} onChange={(e) => setBranchSearch(e.target.value)} placeholder="Tìm người đầu chi theo tên (không cần dấu)" className="w-full min-h-[44px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-sm" aria-label="Tìm người đầu chi" />
                <select value={branchRootId} onChange={(e) => setBranchRootId(e.target.value)} className="w-full min-h-[44px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-sm" aria-label="Chọn người đầu chi">
                  <option value="">— Chọn người đầu chi —</option>
                  {branchRoots
                    .filter((m) => !branchSearch.trim() || m.ho_ten.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(branchSearch.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
                    .slice(0, 200)
                    .map((m) => (<option key={m.id} value={m.id}>{m.ho_ten} — đời {m.doi}{m.nam_sinh ? `, sinh ${m.nam_sinh}` : ''}</option>))}
                </select>
                {branchRootId && <p className="text-stone-600">Chi này có <strong>{branchSel.members.length} người</strong> (đầu chi, vợ và con cháu).</p>}
              </div>
            )}
            {branchExportLosses(branchSel).map((l, i) => (<p key={i} className="text-amber-800">⚠️ {l}</p>))}
            <button type="button" disabled={busy || branchSel.members.length === 0} onClick={() => void handleExportBranch()} className="w-full min-h-[48px] p-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer">
              <FileSpreadsheet className="w-4 h-4" /> Xuất file{branchSel.members.length ? ` (${branchSel.members.length} người)` : ''}
            </button>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-4 space-y-2.5">
            <div className="font-bold text-stone-900 text-sm flex items-center gap-1">Nhập file <HelpButton topic="nhap_excel" /></div>
            <input value={editorName} onChange={(e) => onEditorNameChange(e.target.value)} placeholder="Họ tên người nhập file" className="w-full min-h-[44px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-sm" />
            <input ref={excelInputRef} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={handleExcelFile} className="hidden" />
            <button type="button" disabled={busy} onClick={() => excelInputRef.current?.click()} className="w-full min-h-[48px] p-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 text-sm cursor-pointer">
              <Upload className="w-4 h-4" /> Nhập file Excel đã điền
            </button>
            <p className="text-xs text-stone-500">File Excel trên 5MB: lưu dạng file bảng tính nhẹ (CSV) rồi nhập.</p>
            {excelIssues && (excelIssues.errors.length > 0 || excelIssues.warnings.length > 0) ? (
              <div className="max-h-48 overflow-y-auto rounded-lg bg-white border border-stone-200 p-2 space-y-1 text-sm">
                {excelIssues.errors.slice(0, 50).map((x, i) => (<div key={`e${i}`} className="text-rose-700 font-semibold">• {formatIssue(x)}</div>))}
                {excelIssues.errors.length > 50 ? <div className="text-rose-700">… và {excelIssues.errors.length - 50} lỗi nữa.</div> : null}
                {excelIssues.warnings.slice(0, 50).map((x, i) => (<div key={`w${i}`} className="text-amber-800">• {formatIssue(x)}</div>))}
              </div>
            ) : null}
          </div>

          {statusMsg && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 font-semibold text-stone-800">
              {statusMsg}
            </div>
          )}
        </div>
      </div>

      {compareState && (
        <CompareChangesModal
          key={compareState.nonce}
          open
          title={compareState.label}
          current={compareState.current}
          proposed={compareState.proposed}
          mode={replaceAllMode ? 'replaceAll' : 'partial'}
          history={compareState.history}
          historyAvailable={compareState.historyAvailable}
          notice={compareState.notice}
          defaultBypassReason={
            compareState.unlinkedNewIds?.length
              ? (issue) =>
                  issue.rule === 'R2' && compareState.unlinkedNewIds!.includes(issue.memberId) && /chưa nối bố/.test(issue.message)
                    ? 'Nhập Excel: chưa biết bố, để ở hàng Chưa nối'
                    : ''
              : undefined
          }
          requireAdminPassword={replaceAllMode}
          onCheckAdminPassword={onCheckAdminPassword}
          onCancel={() => {
            setCompareState(null);
            setStatusMsg('Đã hủy nhập file — không ghi thay đổi nào.');
          }}
          onConfirm={handleConfirmImport}
        />
      )}
    </div>
  );
};

interface PwaInstallModalProps {
  open: boolean;
  canNativeInstall: boolean;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  open,
  canNativeInstall,
  onTriggerNativeInstall,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div className="bg-[#fdfaf3] w-full max-w-md rounded-2xl shadow-2xl border border-amber-900/20 overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-red-900 to-amber-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-amber-300" />
            <h2 className="font-bold text-base">Cài Đặt Ứng Dụng Gia Phả Ra Màn Hình Chính</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs text-stone-700">
          {canNativeInstall && (
            <button
              type="button"
              onClick={() => {
                onTriggerNativeInstall();
                onClose();
              }}
              className="w-full py-3 rounded-xl bg-red-800 hover:bg-red-900 text-white font-bold text-sm cursor-pointer shadow"
            >
              📲 Cài đặt ngay lên thiết bị này
            </button>
          )}

          <div className="bg-white rounded-xl border border-stone-200 p-3.5 space-y-1.5">
            <div className="font-bold text-stone-900">🍎 Điện thoại iPhone / iPad (Safari):</div>
            <p>
              1. Bấm nút <strong>Chia sẻ (Share ↑)</strong> ở thanh dưới cùng Safari.
              <br />
              2. Cuộn xuống chọn <strong>"Thêm vào MH chính" (Add to Home Screen)</strong> → bấm{' '}
              <strong>Thêm</strong>.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-3.5 space-y-1.5">
            <div className="font-bold text-stone-900">🤖 Điện thoại Android (Chrome):</div>
            <p>
              Bấm biểu tượng <strong>⋮ (3 chấm góc phải trên)</strong> → chọn{' '}
              <strong>"Cài đặt ứng dụng"</strong> hoặc <strong>"Thêm vào màn hình chính"</strong>.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-3.5 space-y-1.5">
            <div className="font-bold text-stone-900">💻 Máy tính Windows / Mac (Chrome, Edge):</div>
            <p>
              Bấm biểu tượng <strong>Cài đặt (🖥️↓)</strong> ở góc phải thanh địa chỉ URL để ghim
              App ra Desktop / Taskbar như phần mềm độc lập.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
