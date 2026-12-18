-- Web Push storage and RPC used by push.js / send-push.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions
  add column if not exists updated_at timestamptz not null default now();
create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions"
  on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop function if exists public.save_push_subscription(text, text, text, text);

create function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default ''
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if coalesce(length(p_endpoint), 0) < 20
    or coalesce(length(p_p256dh), 0) < 20
    or coalesce(length(p_auth), 0) < 10 then
    raise exception 'Invalid push subscription';
  end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent,''),200))
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        updated_at = now()
    where public.push_subscriptions.user_id = auth.uid()
  returning id into v_id;
  if v_id is null then raise exception 'Subscription belongs to another account'; end if;
  return v_id;
end;
$$;
revoke all on function public.save_push_subscription(text,text,text,text) from public, anon;
grant execute on function public.save_push_subscription(text,text,text,text) to authenticated;

-- Server-only configuration. Populate this row through the Supabase SQL editor
-- or a trusted admin process; never expose these values to client apps.
create table if not exists public.push_config (
  id integer primary key check (id = 1),
  public_key text not null,
  private_key text not null,
  subject text not null,
  webhook_secret text not null
);
alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated;

-- Notify the partner when a chat message is inserted. Failures are intentionally
-- non-blocking so a notification outage cannot prevent sending a message.
create or replace function public.notify_new_message()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_secret text;
begin
  select webhook_secret into v_secret from public.push_config where id = 1;
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://dztyywmmpowcouuwjlwl.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret',v_secret),
    body := jsonb_build_object('record', to_jsonb(new) || jsonb_build_object('__event_type','message'))
  );
  return new;
exception when others then
  raise warning 'Coupfie push notification dispatch failed: %', sqlerrm;
  return new;
end;
$$;
drop trigger if exists messages_notify_push on public.messages;
create trigger messages_notify_push
after insert on public.messages
for each row execute function public.notify_new_message();
revoke all on function public.notify_new_message() from public, anon, authenticated;
