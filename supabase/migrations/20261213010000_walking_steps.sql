create table if not exists public.walking_steps (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  step_date date not null,
  steps integer not null default 0 check (steps >= 0 and steps <= 100000),
  updated_at timestamptz not null default now(),
  primary key (couple_id, user_id, step_date)
);

alter table public.walking_steps enable row level security;

drop policy if exists "Couple members can read walking steps" on public.walking_steps;
create policy "Couple members can read walking steps"
on public.walking_steps for select to authenticated
using (public.is_couple_member(couple_id));

drop policy if exists "Users can add their own walking steps" on public.walking_steps;
create policy "Users can add their own walking steps"
on public.walking_steps for insert to authenticated
with check (user_id = (select auth.uid()) and public.is_couple_member(couple_id));

drop policy if exists "Users can update their own walking steps" on public.walking_steps;
create policy "Users can update their own walking steps"
on public.walking_steps for update to authenticated
using (user_id = (select auth.uid()) and public.is_couple_member(couple_id))
with check (user_id = (select auth.uid()) and public.is_couple_member(couple_id));

grant select, insert, update on public.walking_steps to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'walking_steps'
     ) then
    alter publication supabase_realtime add table public.walking_steps;
  end if;
end $$;
