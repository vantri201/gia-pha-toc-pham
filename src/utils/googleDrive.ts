// Lệnh 042: Lưu bản sao lưu lên Google Drive của người đang bấm.
// Quyền xin: drive.file (hẹp nhất) — app chỉ thấy file/thư mục do chính app tạo,
// không đọc được file nào khác trong Drive. Không lưu token: mỗi lần bấm xin lại
// (Google nhớ lựa chọn nên thường chỉ hiện 1 cửa sổ chọn tài khoản).
// Cần biến môi trường VITE_GOOGLE_CLIENT_ID (khóa OAuth "Web application" tạo trong
// Google Cloud, khai đúng tên miền Vercel ở "Authorized JavaScript origins").
// Không có biến này thì app ẩn nút Drive, chỉ còn nút tải zip về máy.

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
export const THU_MUC_DRIVE = 'Sao lưu gia phả';

export const googleClientId = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '').trim();
export const coDrive = /\.apps\.googleusercontent\.com$/.test(googleClientId);

interface TokenResponse { access_token?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void }
interface GoogleOAuth2 {
  initTokenClient: (cfg: {
    client_id: string; scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type?: string; message?: string }) => void;
  }) => TokenClient;
  revoke?: (token: string, done?: () => void) => void;
}
declare global { interface Window { google?: { accounts?: { oauth2?: GoogleOAuth2 } } } }

let napScript: Promise<void> | null = null;
function napGoogle(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!napScript) {
    napScript = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { napScript = null; reject(new Error('Không tải được phần đăng nhập Google (kiểm tra mạng).')); };
      document.head.appendChild(s);
    });
  }
  return napScript;
}

/** Gọi sớm (khi mở khung sao lưu) để cửa sổ Google bật lên ngay sau cú bấm, không bị trình duyệt chặn. */
export function napTruocGoogle(): void {
  if (coDrive) void napGoogle().catch(() => {});
}

/** Mở cửa sổ đăng nhập Google, trả access token (chỉ giữ trong bộ nhớ). */
export async function xinQuyenDrive(): Promise<string> {
  if (!coDrive) throw new Error('Bản cài này chưa có khóa đăng nhập Google (VITE_GOOGLE_CLIENT_ID).');
  await napGoogle();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Không mở được đăng nhập Google.');
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: googleClientId,
      scope: SCOPE,
      callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error(`Google từ chối: ${r.error_description || r.error || 'không rõ'}`))),
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Anh/chị đã đóng cửa sổ Google.' : e.type === 'popup_failed_to_open' ? 'Trình duyệt chặn cửa sổ Google: cho phép cửa sổ bật lên rồi bấm lại.' : `Đăng nhập Google lỗi: ${e.message || e.type || ''}`)),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function goi(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`Drive trả lỗi ${res.status}: ${t.slice(0, 200)}`);
  }
  return res;
}

/** Thư mục "Sao lưu gia phả" do app tạo (tìm lại nếu đã có). */
export async function layThuMuc(token: string): Promise<string> {
  const q = encodeURIComponent(`name = '${THU_MUC_DRIVE}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const r = await goi(token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`);
  const { files } = (await r.json()) as { files?: { id: string }[] };
  if (files?.length) return files[0].id;
  const c = await goi(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: THU_MUC_DRIVE, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return ((await c.json()) as { id: string }).id;
}

export interface FileDrive { id: string; name: string; size: number; sha256: string | null; link: string }

/** Tải file lên (resumable), rồi đọc lại cỡ + sha256 Drive tính để so với bản trên máy. */
export async function taiLenDrive(token: string, thuMuc: string, ten: string, bytes: Uint8Array): Promise<FileDrive> {
  const start = await goi(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'application/zip', 'x-upload-content-length': String(bytes.length) },
    body: JSON.stringify({ name: ten, parents: [thuMuc], mimeType: 'application/zip' }),
  });
  const loc = start.headers.get('location');
  if (!loc) throw new Error('Drive không trả địa chỉ tải lên.');
  const up = await goi(token, loc, { method: 'PUT', headers: { 'content-type': 'application/zip' }, body: bytes as BodyInit });
  const { id } = (await up.json()) as { id: string };
  let meta: { name: string; size?: string; sha256Checksum?: string; webViewLink?: string } = { name: ten };
  for (let i = 0; i < 4; i++) {
    const m = await goi(token, `https://www.googleapis.com/drive/v3/files/${id}?fields=name,size,sha256Checksum,webViewLink`);
    meta = await m.json();
    if (meta.sha256Checksum) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { id, name: meta.name, size: Number(meta.size ?? 0), sha256: meta.sha256Checksum ?? null, link: meta.webViewLink ?? '' };
}
