import React, { useId } from 'react';
import { changeContextLockReason } from '../../utils/changeLog';

interface Props {
  /** "Bạn là ai" — tên người sửa, lưu localStorage để lần sau khỏi nhập lại. */
  editorName: string;
  onEditorNameChange: (name: string) => void;
  /** "Người xác nhận / nguồn" — bắt buộc cho mỗi lần sửa trực tiếp. */
  confirmedBy: string;
  onConfirmedByChange: (value: string) => void;
  compact?: boolean;
  /** Caller cuộn/focus tới đúng ô còn thiếu thay vì alert cụt. */
  editorNameInputRef?: React.RefObject<HTMLInputElement | null>;
  confirmedByInputRef?: React.RefObject<HTMLInputElement | null>;
  /** Ô vừa bị nhắc thiếu: viền đỏ để mắt tìm thấy ngay sau khi cuộn tới. */
  invalidField?: 'editor' | 'confirmed' | null;
  /** Caller tự hiện nhắc inline tại ô thiếu thì ẩn dòng nhắc chung, tránh trùng. */
  hideLockReason?: boolean;
}

/**
 * Hai ô bắt buộc để ghi nhật ký sửa kể cả Admin. Thiếu một trong hai thì
 * nút Lưu bị khóa (caller dùng changeContextLockReason) và hiện nhắc rõ ở đây.
 */
export const ChangeContextFields: React.FC<Props> = ({
  editorName,
  onEditorNameChange,
  confirmedBy,
  onConfirmedByChange,
  compact = false,
  editorNameInputRef,
  confirmedByInputRef,
  invalidField = null,
  hideLockReason = false,
}) => {
  const lockReason = changeContextLockReason(editorName, confirmedBy);
  const uid = useId();
  const inputClass = (invalid: boolean) =>
    `w-full px-3 py-2.5 min-h-[44px] border-2 rounded-lg bg-white text-[16px] outline-none ${
      invalid
        ? 'border-rose-600 ring-2 ring-rose-300'
        : 'border-stone-300 focus:border-red-700'
    }`;
  return (
    <div
      className={`rounded-xl border border-amber-300 bg-amber-50/80 ${
        compact ? 'px-3 py-2' : 'px-3.5 py-3'
      } space-y-2`}
    >
      <div className="font-bold text-amber-950">
        Nhật ký sửa — ghi rõ ai sửa, ai xác nhận
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor={`${uid}-editor`} className="block font-bold text-stone-700 mb-1">
            Bạn là ai? <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${uid}-editor`}
            ref={editorNameInputRef}
            type="text"
            autoComplete="name"
            aria-invalid={invalidField === 'editor'}
            value={editorName}
            onChange={(e) => onEditorNameChange(e.target.value)}
            placeholder="Họ tên người đang sửa (lưu lại cho lần sau)"
            className={inputClass(invalidField === 'editor')}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-confirmed`} className="block font-bold text-stone-700 mb-1">
            Người xác nhận / nguồn <span className="text-rose-700">*</span>
          </label>
          <input
            id={`${uid}-confirmed`}
            ref={confirmedByInputRef}
            type="text"
            autoComplete="name"
            aria-invalid={invalidField === 'confirmed'}
            value={confirmedBy}
            onChange={(e) => onConfirmedByChange(e.target.value)}
            placeholder="Họ tên người xác nhận / nguồn (vd: Cụ X xác nhận, phả cũ trang…)"
            className={inputClass(invalidField === 'confirmed')}
          />
        </div>
      </div>
      {lockReason && !hideLockReason && <p className="font-semibold text-rose-800">{lockReason}</p>}
    </div>
  );
};
