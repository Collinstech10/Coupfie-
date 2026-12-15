-- Call signaling
create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('offer','answer','candidate','hangup')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_couple_created_idx on public.call_signals(couple_id, created_at);

-- Real location sharing
create table if not exists public.locations (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  latitude double precision,
  longitude double precision,
  sharing_enabled boolean not null default false,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (couple_id, user_id)
);

alter table public.call_signals enable row level security;
alter table public.locations enable row level security;

drop policy if exists "Couple members view call signals" on public.call_signals;
create policy "Couple members view call signals" on public.call_signals
  for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members send call signals" on public.call_signals;
create policy "Members send call signals" on public.call_signals
  for insert to authenticated with check (sender_id = auth.uid() and public.is_couple_member(couple_id));

drop policy if exists "Members view locations" on public.locations;
create policy "Members view locations" on public.locations
  for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members manage own location" on public.locations;
create policy "Members manage own location" on public.locations
  for all to authenticated
  using (user_id = auth.uid() and public.is_couple_member(couple_id))
  with check (user_id = auth.uid() and public.is_couple_member(couple_id));

grant select, insert on public.call_signals to authenticated;
grant select, insert, update, delete on public.locations to authenticated;
