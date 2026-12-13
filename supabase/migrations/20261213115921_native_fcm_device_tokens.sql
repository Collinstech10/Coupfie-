create table if not exists public.fcm_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  couple_id uuid,
  token text not null unique,
  platform text not null check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists fcm_device_tokens_user_id_idx
  on public.fcm_device_tokens(user_id);
create index if not exists fcm_device_tokens_couple_id_idx
  on public.fcm_device_tokens(couple_id);

alter table public.fcm_device_tokens enable row level security;

drop policy if exists "Users can view own FCM device tokens" on public.fcm_device_tokens;
create policy "Users can view own FCM device tokens"
  on public.fcm_device_tokens for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own FCM device tokens" on public.fcm_device_tokens;
create policy "Users can delete own FCM device tokens"
  on public.fcm_device_tokens for delete to authenticated
  using ((select auth.uid()) = user_id);
