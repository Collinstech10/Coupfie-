alter table public.profiles add column if not exists relationship_reminders_enabled boolean not null default true;\n\nalter table public.couples
  add column if not exists anniversary_date date,
  add column if not exists birthday_owner date,
  add column if not exists birthday_partner date,
  add column if not exists menu_refresh_days smallint not null default 7
    check (menu_refresh_days in (3, 7));

grant update (anniversary_date, birthday_owner, birthday_partner, menu_refresh_days)
  on public.couples to authenticated;

create table if not exists public.couple_moment_checkins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  week_start date not null,
  question text not null default 'What are you both doing for fun this week?',
  answer_owner text,
  answer_partner text,
  updated_at timestamptz not null default now(),
  unique (couple_id, week_start)
);
alter table public.couple_moment_checkins enable row level security;
drop policy if exists "Couple members read moment checkins" on public.couple_moment_checkins;
create policy "Couple members read moment checkins" on public.couple_moment_checkins for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Couple members create moment checkins" on public.couple_moment_checkins;
create policy "Couple members create moment checkins" on public.couple_moment_checkins for insert to authenticated with check (public.is_couple_member(couple_id));
drop policy if exists "Couple members update moment checkins" on public.couple_moment_checkins;
create policy "Couple members update moment checkins" on public.couple_moment_checkins for update to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
grant select, insert on public.couple_moment_checkins to authenticated;
grant update (answer_owner, answer_partner, updated_at) on public.couple_moment_checkins to authenticated;

create or replace function public.guard_moment_checkin_answers()
returns trigger language plpgsql security invoker set search_path = public
as $$
declare v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required'; end if;
  select owner_id into v_owner from public.couples where id = new.couple_id;
  if v_owner is null then raise exception 'Couple not found'; end if;
  if tg_op = 'INSERT' then
    if auth.uid() = v_owner and new.answer_partner is not null then raise exception 'You can only submit your own answer';
    elsif auth.uid() <> v_owner and new.answer_owner is not null then raise exception 'You can only submit your own answer'; end if;
  else
    if new.couple_id is distinct from old.couple_id or new.week_start is distinct from old.week_start or new.question is distinct from old.question then
      raise exception 'Check-in details cannot be changed';
    end if;
    if auth.uid() = v_owner and new.answer_partner is distinct from old.answer_partner then raise exception 'You can only update your own answer';
    elsif auth.uid() <> v_owner and new.answer_owner is distinct from old.answer_owner then raise exception 'You can only update your own answer'; end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists moment_checkin_answer_guard on public.couple_moment_checkins;
create trigger moment_checkin_answer_guard before insert or update on public.couple_moment_checkins for each row execute function public.guard_moment_checkin_answers();
alter table public.couple_moment_checkins replica identity full;
do $ begin alter publication supabase_realtime add table public.couple_moment_checkins; exception when duplicate_object then null; end $;

create table if not exists public.moment_reminder_deliveries (
  id bigint generated always as identity primary key,
  couple_id uuid not null references public.couples(id) on delete cascade,
  event_key text not null,
  delivered_at timestamptz not null default now(),
  unique (couple_id, event_key)
);
alter table public.moment_reminder_deliveries enable row level security;
revoke all on public.moment_reminder_deliveries from anon, authenticated;

create or replace function public.dispatch_couple_moment_reminders()
returns void language plpgsql security definer set search_path = public, extensions, net, cron
as $$
declare
  c record; v_secret text; v_year int := extract(year from current_date)::int;
  v_event_date date; v_days int; v_key text; v_title text; v_body text;
  v_event text; v_slot text; v_inserted bigint; v_recipients uuid[];
begin
  select webhook_secret into v_secret from public.push_config where id = 1;
  if v_secret is null then return; end if;
  for c in select id, anniversary_date, birthday_owner, birthday_partner from public.couples
    where anniversary_date is not null or birthday_owner is not null or birthday_partner is not null
  loop
    select array_agg(id) into v_recipients from public.profiles where couple_id = c.id;
    if coalesce(array_length(v_recipients, 1), 0) = 0 then continue; end if;
    for v_slot, v_event, v_event_date in
      select 'anniversary', 'anniversary', c.anniversary_date where c.anniversary_date is not null
      union all select 'owner', 'birthday', c.birthday_owner where c.birthday_owner is not null
      union all select 'partner', 'birthday', c.birthday_partner where c.birthday_partner is not null
    loop
      v_event_date := make_date(v_year, extract(month from v_event_date)::int,
        least(extract(day from v_event_date)::int,
          extract(day from (date_trunc('month', make_date(v_year, extract(month from v_event_date)::int, 1)) + interval '1 month - 1 day'))::int));
      if v_event_date < current_date then
        v_event_date := make_date(v_year + 1, extract(month from v_event_date)::int,
          least(extract(day from v_event_date)::int,
            extract(day from (date_trunc('month', make_date(v_year + 1, extract(month from v_event_date)::int, 1)) + interval '1 month - 1 day'))::int));
      end if;
      v_days := v_event_date - current_date;
      if v_days not in (30, 7, 1, 0) then continue; end if;
      v_key := v_event || ':' || v_slot || ':' || extract(year from v_event_date)::int || ':' || v_days;
      insert into public.moment_reminder_deliveries(couple_id, event_key) values (c.id, v_key)
        on conflict do nothing returning id into v_inserted;
      if v_inserted is null then continue; end if;
      if v_event = 'anniversary' then
        v_title := case when v_days = 0 then 'Happy Anniversary ❤️' else 'Your anniversary is coming ❤️' end;
        v_body := case when v_days = 0 then 'May your love keep growing. What are you both doing to celebrate today?'
          else 'Your special day is ' || v_days || ' days away. Have you planned something lovely together?' end;
      else
        v_title := case when v_days = 0 then 'Happy Birthday 🎂' else 'A birthday is coming 🎉' end;
        v_body := case when v_days = 0 then 'Wishing your love a beautiful year ahead. Make today special!'
          else 'A birthday in your couple space is ' || v_days || ' days away. Start planning a sweet surprise.' end;
      end if;
      perform net.http_post(url := 'https://dztyywmmpowcouuwjlwl.supabase.co/functions/v1/send-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
        body := jsonb_build_object('record', jsonb_build_object('__event_type','moment','couple_id',c.id,
          'recipient_ids',to_jsonb(v_recipients),'title',v_title,'body',v_body,'url','/moments','tag','moment-'||c.id||'-'||v_key)));
      v_inserted := null;
    end loop;
  end loop;
end;
$$;
revoke all on function public.dispatch_couple_moment_reminders() from public, anon, authenticated;
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'coupfie-daily-moment-reminders';
  perform cron.schedule('coupfie-daily-moment-reminders', '0 8 * * *', 'select public.dispatch_couple_moment_reminders();');
end $$;
