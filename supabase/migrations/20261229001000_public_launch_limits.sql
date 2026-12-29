-- Лимиты на пользователя: 10 МБ, 3000 записей, 240 записей в минуту. Один аккаунт не может забить или положить базу.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bytes bigint not null default 0, docs int not null default 0,
  minute timestamptz not null default date_trunc('minute', now()), hits int not null default 0
);
alter table private.usage enable row level security;

create function private.guard_docs() returns trigger language plpgsql security definer set search_path = '' as $$
declare u private.usage; db bigint; dn int;
begin
  db := case tg_op when 'INSERT' then octet_length(new.data::text) when 'DELETE' then -octet_length(old.data::text) else octet_length(new.data::text) - octet_length(old.data::text) end;
  dn := case tg_op when 'INSERT' then 1 when 'DELETE' then -1 else 0 end;
  if tg_op = 'DELETE' then
    update private.usage set bytes = greatest(0, bytes + db), docs = greatest(0, docs + dn) where user_id = old.user_id; return null;
  end if;
  insert into private.usage as x (user_id, bytes, docs, hits) values (new.user_id, greatest(0, db), greatest(0, dn), 1)
  on conflict (user_id) do update set bytes = greatest(0, x.bytes + db), docs = x.docs + dn,
    hits = case when x.minute = date_trunc('minute', now()) then x.hits + 1 else 1 end, minute = date_trunc('minute', now())
  returning * into u;
  if u.hits > 240 then raise sqlstate 'PT429' using message = 'too many writes'; end if;
  if db > 0 and (u.bytes > 10485760 or u.docs > 3000) then raise sqlstate 'PT413' using message = 'quota exceeded'; end if;
  return null;
end $$;
revoke all on function private.guard_docs() from public, anon, authenticated;
create trigger docs_guard after insert or update or delete on public.docs for each row execute function private.guard_docs();

-- PDF остаются только на устройстве: доступ к хранилищу закрыт для всех
drop policy "own pdf: read" on storage.objects; drop policy "own pdf: insert" on storage.objects;
drop policy "own pdf: update" on storage.objects; drop policy "own pdf: delete" on storage.objects;

-- Пользователь может полностью удалить свой аккаунт вместе с данными
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
