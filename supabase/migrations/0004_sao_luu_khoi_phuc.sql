-- Migration 0004: Sao lưu 1 chạm + Khôi phục (lệnh 042, v1.3.0, 23/12/2026).
-- Chạy sau 0003. Chạy lại nhiều lần không lỗi. KHÔNG xóa, KHÔNG đổi dữ liệu nào:
-- chỉ thêm 2 hàm. Chỉ tài khoản Admin (hoặc chủ database chạy trong SQL Editor/
-- Management API) gọi được.
--
-- 1) public.sao_luu_du_lieu(): trả về MỘT ảnh chụp nhất quán của 9 bảng
--    + danh sách ảnh trong kho + email/vai trò tài khoản (KHÔNG có mật khẩu)
--    + số kiểm (số dòng, md5). Cùng định dạng file với script 041b của MU HDT.
-- 2) public.khoi_phuc_du_lieu(p, p_xac_nhan): thay 9 bảng bằng dữ liệu trong
--    file, trong MỘT giao dịch. Sai số dòng hoặc md5 ở bất kỳ bảng nào thì hủy
--    toàn bộ, dữ liệu cũ giữ nguyên. Project đang có người thì phải gõ đúng
--    "GHI DE <số người hiện có>".
--
-- Không bao giờ đưa vào file sao lưu: các cột mật khẩu chữ cũ trong app_settings
-- (admin, member, admin_password, member_password, mat_khau...). Email nhận nhắc
-- giỗ của project đích được giữ nguyên khi khôi phục (nếu đích đã có).

create or replace function public._sl_quyen_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_role_name() = 'admin'
      or session_user in ('postgres', 'supabase_admin')
$$;
revoke execute on function public._sl_quyen_ok() from anon, public;
grant execute on function public._sl_quyen_ok() to authenticated;

-- Các khóa không bao giờ sao lưu (mật khẩu chữ cũ) và các khóa không tính md5.
create or replace function public._sl_bo_khoa(p_bang text, p_dong jsonb) returns jsonb
language sql immutable as $$
  select case when p_bang = 'app_settings'
    then p_dong - 'admin' - 'member' - 'admin_password' - 'member_password'
                - 'mat_khau' - 'mat_khau_admin' - 'mat_khau_thanh_vien' - 'password'
    else p_dong end
$$;

create or replace function public._sl_md5_khoa(p_bang text, p_dong jsonb) returns jsonb
language sql immutable as $$
  select case when p_bang = 'app_settings'
    then public._sl_bo_khoa(p_bang, p_dong) - 'reminder_email' - 'reminder_days_before'
    else p_dong end
$$;

create or replace function public.sao_luu_du_lieu() returns jsonb
language plpgsql stable security definer
set search_path = public set timezone = 'UTC' as $$
declare
  bang text[] := array['members','pending_requests','app_settings','print_editions','member_media',
                       'member_stories','member_changes','member_confirmations','exports'];
  t text;
  du_lieu jsonb := '{}'::jsonb;
  kiem_bang jsonb := '{}'::jsonb;
  rows jsonb;
  n bigint;
  h text;
begin
  if not public._sl_quyen_ok() then raise exception 'Chi Admin duoc sao luu'; end if;
  foreach t in array bang loop
    execute format(
      'select coalesce(jsonb_agg(public._sl_bo_khoa(%L, to_jsonb(x))), ''[]''::jsonb), count(*),
              md5(coalesce(string_agg(public._sl_md5_khoa(%L, to_jsonb(x))::text, ''|''
                  order by public._sl_md5_khoa(%L, to_jsonb(x))::text), ''''))
         from public.%I x', t, t, t, t)
      into rows, n, h;
    du_lieu := du_lieu || jsonb_build_object(t, rows);
    kiem_bang := kiem_bang || jsonb_build_object(t, jsonb_build_object('so_dong', n, 'md5', h));
  end loop;
  return jsonb_build_object(
    'loai', 'sao-luu-gia-pha', 'phien_ban', 2, 'luc', now(),
    'kiem', jsonb_build_object(
      'bang', kiem_bang,
      'anh', (select coalesce(jsonb_agg(jsonb_build_object('ten', name, 'byte', (metadata->>'size')::bigint) order by name), '[]'::jsonb)
                from storage.objects where bucket_id = 'gia-pha-media'),
      'tai_khoan', (select coalesce(jsonb_object_agg(vt, c), '{}'::jsonb)
                      from (select coalesce(raw_app_meta_data->>'role', '(trong)') vt, count(*) c from auth.users group by 1) a)),
    'tai_khoan', (select coalesce(jsonb_agg(jsonb_build_object('email', email, 'vai_tro', raw_app_meta_data->>'role') order by email), '[]'::jsonb)
                    from auth.users),
    'du_lieu', du_lieu);
end $$;
revoke execute on function public.sao_luu_du_lieu() from anon, public;
grant execute on function public.sao_luu_du_lieu() to authenticated;

-- md5 của một mảng dòng, chỉ tính các khóa trong p_cols (null = mọi khóa).
create or replace function public._sl_md5_mang(p_bang text, p_mang jsonb, p_cols text[]) returns text
language sql immutable as $$
  select md5(coalesce(string_agg(k::text, '|' order by k::text), ''))
    from (select public._sl_md5_khoa(p_bang,
            case when p_cols is null then e
                 else (select coalesce(jsonb_object_agg(j.key, j.value), '{}'::jsonb)
                         from jsonb_each(e) j where j.key = any(p_cols)) end) k
            from jsonb_array_elements(p_mang) e) s
$$;

-- Bỏ khóa mật khẩu khỏi từng dòng trước khi chèn (file cũ của script 041b có thể còn).
create or replace function public._sl_bo_khoa_mang(p_bang text, p_mang jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(public._sl_bo_khoa(p_bang, e)), '[]'::jsonb) from jsonb_array_elements(p_mang) e
$$;

create or replace function public.khoi_phuc_du_lieu(p jsonb, p_xac_nhan text) returns jsonb
language plpgsql volatile security definer
set search_path = public set timezone = 'UTC' as $$
declare
  bang text[] := array['members','pending_requests','app_settings','print_editions','member_media',
                       'member_stories','member_changes','member_confirmations','exports'];
  t text;
  cols text[];
  mang jsonb;
  dich jsonb;
  n_hien_co bigint;
  n bigint;
  ket_qua jsonb := '{}'::jsonb;
begin
  if not public._sl_quyen_ok() then raise exception 'Chi Admin duoc khoi phuc'; end if;
  if p is null or p->>'loai' is distinct from 'sao-luu-gia-pha' then
    raise exception 'File khong phai ban sao luu gia pha';
  end if;
  -- Kiểm file TRƯỚC khi đụng vào dữ liệu: đủ dòng, đúng md5 lúc sao lưu.
  foreach t in array bang loop
    mang := p->'du_lieu'->t;
    if jsonb_typeof(mang) is distinct from 'array'
       or jsonb_array_length(mang) <> (p->'kiem'->'bang'->t->>'so_dong')::bigint then
      raise exception 'File hong: bang % khong du dong', t;
    end if;
    -- File phiên bản 1 (script 041b) tính md5 app_settings khác cách: bỏ qua riêng bảng đó.
    if not (t = 'app_settings' and coalesce((p->>'phien_ban')::int, 1) < 2)
       and public._sl_md5_mang(t, mang, null) is distinct from p->'kiem'->'bang'->t->>'md5' then
      raise exception 'File hong hoac da bi sua: bang % sai so kiem md5', t;
    end if;
  end loop;

  select count(*) into n_hien_co from public.members;
  if n_hien_co > 0 and coalesce(trim(p_xac_nhan), '') <> 'GHI DE ' || n_hien_co then
    raise exception 'Chua go dung xac nhan: phai go GHI DE %', n_hien_co;
  end if;

  create temp table _sl_giu on commit drop as
    select id, reminder_email, reminder_days_before from public.app_settings
     where coalesce(reminder_email, '') <> '';

  alter table public.members disable trigger members_log_change;
  truncate public.members, public.pending_requests, public.app_settings, public.print_editions,
           public.member_media, public.member_stories, public.member_changes,
           public.member_confirmations, public.exports;

  foreach t in array bang loop
    mang := public._sl_bo_khoa_mang(t, p->'du_lieu'->t);
    -- Chỉ chèn các cột vừa có trong file vừa có ở bảng đích; cột khác lấy mặc định.
    select array_agg(c.column_name::text order by c.ordinal_position) into cols
      from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = t
       and exists (select 1 from jsonb_array_elements(mang) e where e ? c.column_name);
    if cols is not null then
      execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::public.%1$I, $1)',
                     t, (select string_agg(format('%I', x), ',') from unnest(cols) x))
        using mang;
    end if;
    -- Kiểm sau khi nạp: số dòng + md5 so với chính file, trên đúng các cột đã nạp.
    execute format('select count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t)
      into n, dich;
    if n <> jsonb_array_length(mang) then
      raise exception 'Bang % nap % dong, file co %', t, n, jsonb_array_length(mang);
    end if;
    if n > 0 and public._sl_md5_mang(t, dich, cols) is distinct from public._sl_md5_mang(t, mang, cols) then
      raise exception 'Bang % nap xong nhung noi dung khac file', t;
    end if;
    ket_qua := ket_qua || jsonb_build_object(t, n);
  end loop;

  update public.app_settings a set reminder_email = g.reminder_email, reminder_days_before = g.reminder_days_before
    from _sl_giu g where g.id = a.id;
  alter table public.members enable trigger members_log_change;
  return jsonb_build_object('so_dong', ket_qua, 'ghi_de', n_hien_co);
end $$;

revoke execute on function public.khoi_phuc_du_lieu(jsonb, text) from anon, public;
grant execute on function public.khoi_phuc_du_lieu(jsonb, text) to authenticated;
revoke execute on function public._sl_bo_khoa(text, jsonb), public._sl_md5_khoa(text, jsonb),
  public._sl_bo_khoa_mang(text, jsonb), public._sl_md5_mang(text, jsonb, text[]) from anon, public;
grant execute on function public._sl_bo_khoa(text, jsonb), public._sl_md5_khoa(text, jsonb),
  public._sl_bo_khoa_mang(text, jsonb), public._sl_md5_mang(text, jsonb, text[]) to authenticated;
