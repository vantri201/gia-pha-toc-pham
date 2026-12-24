export const HUSBAND_FIELDS = {
  name: 'Họ và tên',
  alias: 'Biệt danh',
  status: 'Tình trạng',
  birth: 'Năm sinh',
  death: 'Ngày hoặc năm mất',
  memorial: 'Ngày giỗ âm lịch',
  phone: 'Số điện thoại',
  address: 'Địa chỉ',
  burial: 'Nơi an táng',
  map: 'Link bản đồ',
  note: 'Ghi chú',
  family: 'Thông tin nhà chồng đã ghi',
} as const;

type HusbandField = keyof typeof HUSBAND_FIELDS;
type HusbandProfile = Partial<Record<HusbandField, string>>;

const fields = Object.entries(HUSBAND_FIELDS) as [HusbandField, string][];
const header = 'Thông tin chồng';
const deceased = 'Đã mất';

export function readHusbandProfile(value: string): { profile: HusbandProfile; legacy: boolean } {
  const [first, ...lines] = value.trim().split(/\r?\n/);
  if (first !== header) return { profile: { family: value }, legacy: true };

  const profile: HusbandProfile = {};
  let field: HusbandField | undefined;
  for (const line of lines) {
    if (field && line.startsWith('\t')) {
      profile[field] += '\n' + line.slice(1);
      continue;
    }
    const entry = fields.find(([, label]) => line.startsWith(label + ': '));
    field = entry?.[0];
    if (entry) profile[entry[0]] = line.slice(entry[1].length + 2);
  }
  return { profile, legacy: false };
}

export function writeHusbandProfile(profile: HusbandProfile): string {
  const lines = fields.flatMap(([field, label]) => {
    const value = profile[field]?.trim();
    return value ? [label + ': ' + value.replace(/\r?\n/g, '\n\t')] : [];
  });
  return lines.length ? [header, ...lines].join('\n') : '';
}

export function husbandCardText(value: string) {
  const { profile, legacy } = readHusbandProfile(value);
  const deathYear = profile.death?.match(/\d{4}$/)?.[0] ?? '';
  const life = profile.birth && deathYear
    ? [profile.birth, deathYear].join('–')
    : profile.birth ? 'Sinh ' + profile.birth : deathYear ? 'Mất ' + deathYear : '';
  return {
    name: legacy ? value : profile.name || profile.family || '',
    life: life || (profile.status === deceased ? deceased : ''),
  };
}
