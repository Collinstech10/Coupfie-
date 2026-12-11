create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid references auth.users(id) on delete cascade,
  status text not null default 'ringing',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);

alter table public.call_sessions
  add column if not exists couple_id uuid references public.couples(id) on delete cascade,
  add column if not exists caller_id uuid references auth.users(id) on delete cascade,
  add column if not exists callee_id uuid references auth.users(id) on delete cascade,
  add column if not exists status text not null default 'ringing',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists ended_at timestamptz;

create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.call_signals
  add column if not exists call_id uuid references public.call_sessions(id) on delete cascade,
  add column if not exists sender_id uuid references auth.users(id) on delete cascade,
  add column if not exists kind text,
  add column if not exists payload jsonb,
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'call_signals'
      and column_name = 'couple_id'
  ) then
    alter table public.call_signals alter column couple_id drop not null;
  end if;
end;
$$;

create index if not exists call_sessions_callee_status_idx
  on public.call_sessions(callee_id, status, created_at desc);
create index if not exists call_signals_call_created_idx
  on public.call_signals(call_id, created_at);

alter table public.call_sessions enable row level security;
alter table public.call_signals enable row level security;

drop policy if exists "Couple members read call sessions" on public.call_sessions;
create policy "Couple members read call sessions"
on public.call_sessions for select to authenticated
using (public.is_couple_member(couple_id));

drop policy if exists "Members create own calls" on public.call_sessions;
create policy "Members create own calls"
on public.call_sessions for insert to authenticated
with check (
  caller_id = auth.uid()
  and public.is_couple_member(couple_id)
);

drop policy if exists "Participants update calls" on public.call_sessions;
create policy "Participants update calls"
on public.call_sessions for update to authenticated
using (
  (caller_id = auth.uid() or callee_id = auth.uid())
  and public.is_couple_member(couple_id)
)
with check (
  (caller_id = auth.uid() or callee_id = auth.uid())
  and public.is_couple_member(couple_id)
);

drop policy if exists "Participants read call signals" on public.call_signals;
create policy "Participants read call signals"
on public.call_signals for select to authenticated
using (
  exists (
    select 1 from public.call_sessions call_row
    where call_row.id = call_signals.call_id
      and (call_row.caller_id = auth.uid() or call_row.callee_id = auth.uid())
  )
);

drop policy if exists "Participants send call signals" on public.call_signals;
create policy "Participants send call signals"
on public.call_signals for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.call_sessions call_row
    where call_row.id = call_signals.call_id
      and (call_row.caller_id = auth.uid() or call_row.callee_id = auth.uid())
  )
);

grant select, insert, update on public.call_sessions to authenticated;
grant select, insert on public.call_signals to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'call_sessions'
  ) then
    alter publication supabase_realtime add table public.call_sessions;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'call_signals'
  ) then
    alter publication supabase_realtime add table public.call_signals;
  end if;
end;
$$;

notify pgrst, 'reload schema';
