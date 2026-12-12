alter table public.call_sessions
  add column if not exists media_mode text not null default 'video'
  check (media_mode in ('audio','video'));

create index if not exists call_sessions_incoming_idx
  on public.call_sessions(callee_id, status, created_at desc);
