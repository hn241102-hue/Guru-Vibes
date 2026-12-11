-- Chạy sau 01-schema.sql và 02-security.sql của Guru Vibes.
begin;
alter table gv.members add column if not exists entered_without_code boolean not null default false;
-- Lần cài đầu mở trạm theo yêu cầu. Chạy lại giữ lựa chọn quản trị viên đã lưu.
update gv.config set settings = settings || '{"requireOfficeCode":false}'
where id=1 and not (settings ? 'requireOfficeCode');

create or replace function gv.allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from gv.members m cross join gv.config c
    where c.id=1 and m.uid=auth.uid() and m.joined and not m.blocked
      and (m.admin or not m.entered_without_code or c.settings->'requireOfficeCode'='false'::jsonb)
  )
$$;

create or replace function public.join_station(code text default '') returns boolean
language plpgsql security definer set search_path='' as $$
declare
  member gv.members;
  station gv.config;
begin
  if auth.uid() is null then return false; end if;
  insert into gv.members(uid) values(auth.uid()) on conflict do nothing;
  select * into member from gv.members where uid=auth.uid() for update;
  if member.blocked then return false; end if;
  select * into station from gv.config where id=1;
  if member.joined and (member.admin or not member.entered_without_code) then return true; end if;
  if member.admin or station.settings->'requireOfficeCode'='false'::jsonb then
    update gv.members set joined=true, entered_without_code=not member.admin, attempts=0 where uid=member.uid;
    return true;
  end if;
  if member.attempts>=6 and member.attempt_at>now()-interval '10 minutes' then return false; end if;
  if coalesce(code,'')='' then return false; end if;
  if station.code is not null and station.code=extensions.crypt(left(code,128),station.code) then
    update gv.members set joined=true,entered_without_code=false,attempts=0 where uid=member.uid;
    return true;
  end if;
  update gv.members set attempts=case when attempt_at>now()-interval '10 minutes' then attempts+1 else 1 end,
    attempt_at=now() where uid=member.uid;
  return false;
end
$$;
create or replace function gv.check_office_code() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.settings->'requireOfficeCode'='true'::jsonb and new.code is null then
    raise exception 'Hãy đặt mã văn phòng trong Supabase trước khi bật yêu cầu mã (README, mục 3).';
  end if;
  return new;
end
$$;
drop trigger if exists check_office_code on gv.config;
create trigger check_office_code before update of settings,code on gv.config
for each row execute function gv.check_office_code();
commit;
