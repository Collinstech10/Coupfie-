create or replace function public.notify_new_call()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_secret text;
begin
  if new.status <> 'ringing' then return new; end if;
  select webhook_secret into v_secret from public.push_config where id = 1;
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://dztyywmmpowcouuwjlwl.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    body := jsonb_build_object('record', to_jsonb(new) || jsonb_build_object('__event_type', 'call'))
  );
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists call_sessions_notify_push on public.call_sessions;
create trigger call_sessions_notify_push
after insert on public.call_sessions
for each row execute function public.notify_new_call();
revoke all on function public.notify_new_call() from public, anon, authenticated;
