// Lệnh 039: /api/remind-gio bắt buộc CRON_SECRET và không trả email người nhận.
// Chạy không cần Supabase: fetch được thay bằng hàm giả đếm số lần gọi.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GET } from '../api/remind-gio';

let passed = 0;
let failed = 0;
function check(label: string, ok: boolean) {
  if (ok) {
    passed += 1;
    console.log(`ĐẠT ${label}`);
  } else {
    failed += 1;
    console.log(`KHÔNG ĐẠT ${label}`);
  }
}

let fetchCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (async () => {
  fetchCalls += 1;
  return new Response('[]', { status: 200 });
}) as typeof fetch;

const realError = console.error;
console.error = () => {};

function setEnv(vars: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

const url = 'https://vi-du.vercel.app/api/remind-gio';

try {
  // 1. Thiếu CRON_SECRET: từ chối, không gọi Supabase/Resend.
  setEnv({ CRON_SECRET: undefined, SUPABASE_URL: 'https://x.invalid', SUPABASE_SERVICE_ROLE_KEY: 'k', RESEND_API_KEY: 'r' });
  fetchCalls = 0;
  let res = await GET(new Request(url));
  check('thiếu CRON_SECRET → 503', res.status === 503);
  check('thiếu CRON_SECRET → không gọi mạng', fetchCalls === 0);

  // 2. CRON_SECRET chỉ có dấu cách: coi như thiếu.
  setEnv({ CRON_SECRET: '   ' });
  fetchCalls = 0;
  res = await GET(new Request(url, { headers: { authorization: 'Bearer    ' } }));
  check('CRON_SECRET toàn dấu cách → 503', res.status === 503 && fetchCalls === 0);

  // 3. Có CRON_SECRET, không gửi header: 401.
  setEnv({ CRON_SECRET: 'bi-mat-thu-039' });
  fetchCalls = 0;
  res = await GET(new Request(url));
  check('không có Authorization → 401', res.status === 401 && fetchCalls === 0);

  // 4. Sai mã: 401.
  fetchCalls = 0;
  res = await GET(new Request(url, { headers: { authorization: 'Bearer sai' } }));
  check('Authorization sai → 401', res.status === 401 && fetchCalls === 0);

  // 5. Đúng mã, chưa có RESEND_API_KEY: chạy qua cổng, bỏ qua êm, không gọi mạng.
  setEnv({ RESEND_API_KEY: undefined });
  fetchCalls = 0;
  res = await GET(new Request(url, { headers: { authorization: 'Bearer bi-mat-thu-039' } }));
  const body = (await res.json()) as { skipped?: string };
  check('Authorization đúng → qua cổng (chưa cấu hình Resend thì bỏ qua)', res.status === 200 && body.skipped === 'chua-cau-hinh-resend');

  // 6. Mã nguồn không còn trả email người nhận trong JSON phản hồi.
  const src = readFileSync(join(process.cwd(), 'api', 'remind-gio.ts'), 'utf8');
  check('phản hồi không chứa "to: reminderEmail"', !/json\(\{[^}]*to:\s*reminderEmail/.test(src));
} finally {
  globalThis.fetch = realFetch;
  console.error = realError;
}

console.log(`test-nhac-gio-cron-039: ${passed} đạt, ${failed} không đạt`);
if (failed > 0) process.exit(1);
