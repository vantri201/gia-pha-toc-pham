import { useId, useState } from 'react';
import { TRO_GIUP_THEO_O } from '../../content/huongDan';
import { FIELD_LABELS, type CsvColumnKey } from '../../types/genealogy';
import { HUSBAND_FIELDS, readHusbandProfile, writeHusbandProfile } from '../../utils/husbandProfile';
import { HelpButton } from '../modals/Guide';

type Field = keyof typeof HUSBAND_FIELDS;

const profileColumns: Partial<Record<Field, CsvColumnKey>> = {
  name: 'ho_ten',
  alias: 'biet_danh',
  status: 'trang_thai',
  birth: 'nam_sinh',
  death: 'ngay_mat',
  memorial: 'ngay_gio_am',
  phone: 'so_dien_thoai',
  address: 'dia_chi',
  burial: 'noi_an_tang',
  map: 'link_ban_do',
  note: 'ghi_chu',
};

const inputClass = 'w-full px-3 py-1.5 border border-stone-300 rounded-lg bg-white';
const yearInput = { inputMode: 'numeric', pattern: '[0-9]{4}', title: 'Nhập năm có 4 chữ số' } as const;

export function HusbandProfileFields({
  initialValue, onChange, dedicated = false,
}: {
  initialValue: string;
  onChange: (value: string) => void;
  dedicated?: boolean;
}) {
  const formId = useId();
  const [initialProfile] = useState(() => readHusbandProfile(initialValue).profile);
  const [profile, setProfile] = useState(initialProfile);
  const status = profile.status || 'Còn sống';
  const hasDeathInformation = Boolean(profile.death?.trim() || profile.memorial?.trim());
  const update = (field: Field, value: string) => {
    const next = { ...profile, [field]: value };
    if ((field === 'death' || field === 'memorial') && value.trim()) next.status = 'Đã mất';
    if (next.name?.trim() && !next.status) next.status = 'Còn sống';
    setProfile(next);
    onChange(writeHusbandProfile(next));
  };

  const label = (field: Field) => {
    const column = profileColumns[field];
    const help = column && TRO_GIUP_THEO_O[column];
    return (
      <div className="mb-1 font-semibold text-stone-700">
        <label htmlFor={formId + field}>{column ? FIELD_LABELS[column] : HUSBAND_FIELDS[field]}</label>
        {help && <HelpButton topic={help} className="ml-1" />}
      </div>
    );
  };

  const input = (field: Field, options: React.InputHTMLAttributes<HTMLInputElement> = {}, layout = '') => (
    <div className={layout}>
      {label(field)}
      <input id={formId + field} className={inputClass} value={profile[field] ?? ''} onChange={(event) => update(field, event.target.value)} {...options} />
    </div>
  );

  const textarea = (field: 'note' | 'family') => (
    <div className="sm:col-span-2">
      {label(field)}
      <textarea id={formId + field} className={inputClass} rows={2} value={profile[field] ?? ''} onChange={(event) => update(field, event.target.value)} />
    </div>
  );

  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-3 sm:col-span-full sm:grid-cols-2 sm:grid-flow-row-dense">
      {!dedicated && <legend className="mb-2 font-bold text-red-900">Thông tin chồng</legend>}
      {input('name', { required: dedicated, pattern: '.*\\S.*', placeholder: 'VD: MẪU VĂN AN' })}
      {input('alias', { placeholder: 'VD: Cụ Cả, ông Tư, tên ở nhà' })}
      <div>
        {label('status')}
        <select id={formId + 'status'} className={inputClass + ' font-semibold'} value={status} onChange={(event) => update('status', event.target.value)}>
          <option disabled={hasDeathInformation}>Còn sống</option>
          <option>Đã mất</option>
        </select>
      </div>
      {input('birth', { ...yearInput, placeholder: 'VD: 1937' })}
      {input('death', {
        ...(initialProfile.death && profile.death === initialProfile.death ? {} : yearInput),
        placeholder: 'VD: 1903',
      }, 'sm:col-start-2')}
      {input('memorial', { placeholder: 'VD: 24/01' }, 'sm:col-start-1')}
      {status === 'Còn sống' && input('phone', { type: 'tel' }, 'sm:col-start-1')}
      {status === 'Còn sống' && input('address', {}, 'sm:col-span-2')}
      {input('burial', { placeholder: 'VD: Nghĩa trang thôn, khu B, hàng 3' }, 'sm:col-span-2')}
      {input('map', { type: 'url', placeholder: 'https://maps.app.goo.gl/... (link vị trí mộ)' }, 'sm:col-span-2')}
      {textarea('note')}
      {(initialProfile.family || profile.family) && textarea('family')}
    </fieldset>
  );
}
