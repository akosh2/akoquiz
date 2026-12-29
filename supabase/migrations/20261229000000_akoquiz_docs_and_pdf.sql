-- Документы пользователя: вопросы, прогресс, история, настройки. Каждый видит только свои строки.
create table public.docs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (key ~ '^(meta|(materials|questions|progress|history|texts)/[A-Za-z0-9_-]{1,80})$'),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 1500000),
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, key)
);
create index docs_user_updated on public.docs (user_id, updated_at);
alter table public.docs enable row level security;
revoke all on public.docs from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
create policy "own docs: read" on public.docs for select to authenticated using ((select auth.uid()) = user_id);
create policy "own docs: insert" on public.docs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own docs: update" on public.docs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own docs: delete" on public.docs for delete to authenticated using ((select auth.uid()) = user_id);

create function public.touch_docs() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger docs_touch before insert or update on public.docs for each row execute function public.touch_docs();

-- Слияние вложенных объектов: ответы с телефона и компьютера не затирают друг друга
create function public.jsonb_merge(a jsonb, b jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb;
begin
  if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(b) is distinct from 'object' then return b; end if;
  for k, v in select * from jsonb_each(b) loop
    a := a || jsonb_build_object(k, case when jsonb_typeof(v) = 'object' and jsonb_typeof(a -> k) = 'object' then public.jsonb_merge(a -> k, v) else v end);
  end loop;
  return a;
end $$;

create function public.merge_doc(p_key text, p_patch jsonb) returns void language sql security invoker set search_path = '' as $$
  insert into public.docs as d (user_id, key, data) values (auth.uid(), p_key, p_patch)
  on conflict (user_id, key) do update set data = case when d.deleted then excluded.data else public.jsonb_merge(d.data, excluded.data) end, deleted = false;
$$;
revoke all on function public.merge_doc(text, jsonb), public.jsonb_merge(jsonb, jsonb), public.touch_docs() from public, anon;
grant execute on function public.merge_doc(text, jsonb), public.jsonb_merge(jsonb, jsonb) to authenticated;

-- Закрытое хранилище PDF: папка с id пользователя, до 50 МБ на файл
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('pdf', 'pdf', false, 52428800, array['application/pdf']);
create policy "own pdf: read" on storage.objects for select to authenticated using (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own pdf: insert" on storage.objects for insert to authenticated with check (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own pdf: update" on storage.objects for update to authenticated using (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own pdf: delete" on storage.objects for delete to authenticated using (bucket_id = 'pdf' and (storage.foldername(name))[1] = (select auth.uid())::text);
