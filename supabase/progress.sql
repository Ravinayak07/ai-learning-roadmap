-- Run once in the Supabase SQL editor. The function uses the caller's permissions.
begin;
create table if not exists public.roadmap_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  done jsonb not null default '{}'::jsonb
    check (jsonb_typeof(done) = 'object' and octet_length(done::text) <= 65536)
);
alter table public.roadmap_progress enable row level security;
revoke all on public.roadmap_progress from public, anon, authenticated;
grant select, insert, update on public.roadmap_progress to authenticated;
drop policy if exists "Manage own roadmap" on public.roadmap_progress;
create policy "Manage own roadmap" on public.roadmap_progress
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A check is true and an uncheck is null. Omitted keys keep their current
-- value, so independent devices can make changes without losing one another's work.
create or replace function public.sync_roadmap_progress(
  account_id uuid, changes jsonb default '{}'::jsonb, replace_all boolean default false
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  result jsonb;
begin
  -- Reject an outstanding request if the browser has since switched accounts.
  if auth.uid() is null or account_id is distinct from auth.uid() then
    raise exception 'Wrong account' using errcode = '42501';
  end if;
  if jsonb_typeof(changes) is distinct from 'object' or octet_length(changes::text) > 65536 then
    raise exception 'Invalid progress';
  end if;
  if exists (
    select 1 from jsonb_each(changes)
    where key !~ '^[a-zA-Z0-9_-]{1,100}$' or value not in ('true'::jsonb, 'null'::jsonb)
  ) then
    raise exception 'Invalid checkmark';
  end if;

  if changes = '{}'::jsonb and not replace_all then
    select done into result from public.roadmap_progress where user_id = account_id;
    return coalesce(result, '{}'::jsonb);
  end if;

  insert into public.roadmap_progress as progress (user_id, done)
    values (account_id, jsonb_strip_nulls(changes))
    on conflict (user_id) do update
    set done = case when replace_all then excluded.done
                    else jsonb_strip_nulls(progress.done || changes) end
    returning done into result;
  return result;
end;
$$;
revoke all on function public.sync_roadmap_progress(uuid, jsonb, boolean) from public, anon;
grant execute on function public.sync_roadmap_progress(uuid, jsonb, boolean) to authenticated;
commit;
