create or replace function public.dispatch_couple_moment_reminders()
returns void
language plpgsql
security definer
set search_path = public, extensions, net, cron
as $function$
declare
  c record;
  v_secret text;
  v_year int := extract(year from current_date)::int;
  v_event_date date;
  v_days int;
  v_key text;
  v_title text;
  v_body text;
  v_event text;
  v_slot text;
  v_inserted bigint;
  v_recipients uuid[];
  v_month_index int;
  v_month_date date;
begin
  select webhook_secret into v_secret from public.push_config where id = 1;
  if v_secret is null then return; end if;

  for c in
    select id, anniversary_date, birthday_owner, birthday_partner
    from public.couples
    where anniversary_date is not null
       or birthday_owner is not null
       or birthday_partner is not null
  loop
    select array_agg(id) into v_recipients
    from public.profiles where couple_id = c.id;
    if coalesce(array_length(v_recipients, 1), 0) = 0 then continue; end if;

    for v_slot, v_event, v_event_date in
      select 'anniversary', 'anniversary', c.anniversary_date
      where c.anniversary_date is not null
      union all
      select 'owner', 'birthday', c.birthday_owner
      where c.birthday_owner is not null
      union all
      select 'partner', 'birthday', c.birthday_partner
      where c.birthday_partner is not null
    loop
      v_event_date := make_date(v_year, extract(month from v_event_date)::int,
        least(extract(day from v_event_date)::int,
          extract(day from (date_trunc('month', make_date(v_year, extract(month from v_event_date)::int, 1))
            + interval '1 month - 1 day'))::int));
      if v_event_date < current_date then
        v_event_date := make_date(v_year + 1, extract(month from v_event_date)::int,
          least(extract(day from v_event_date)::int,
            extract(day from (date_trunc('month', make_date(v_year + 1, extract(month from v_event_date)::int, 1))
              + interval '1 month - 1 day'))::int));
      end if;
      v_days := v_event_date - current_date;
      if v_days not in (30, 7, 1, 0) then continue; end if;

      v_key := v_event || ':' || v_slot || ':' || extract(year from v_event_date)::int || ':' || v_days;
      insert into public.moment_reminder_deliveries(couple_id, event_key)
        values (c.id, v_key) on conflict do nothing returning id into v_inserted;
      if v_inserted is null then continue; end if;

      if v_event = 'anniversary' then
        v_title := case when v_days = 0 then 'Happy Anniversary ❤️' else 'Your anniversary is coming ❤️' end;
        v_body := case when v_days = 0
          then 'May your love keep growing. What are you both doing to celebrate today?'
          else 'Your special day is ' || v_days || ' days away. Have you planned something lovely together?'
        end;
      else
        v_title := case when v_days = 0 then 'Happy Birthday 🎂' else 'A birthday is coming 🎉' end;
        v_body := case when v_days = 0
          then 'Wishing your love a beautiful year ahead. Make today special!'
          else 'A birthday in your couple space is ' || v_days || ' days away. Start planning a sweet surprise.'
        end;
      end if;

      perform net.http_post(
        url := 'https://dztyywmmpowcouuwjlwl.supabase.co/functions/v1/send-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
        body := jsonb_build_object('record', jsonb_build_object(
          '__event_type', 'moment', 'couple_id', c.id,
          'recipient_ids', to_jsonb(v_recipients),
          'title', v_title, 'body', v_body,
          'url', '/moments', 'tag', 'moment-' || c.id || '-' || v_key
        ))
      );
      v_inserted := null;
    end loop;

    if c.anniversary_date is not null and current_date >= c.anniversary_date then
      v_month_index :=
        (extract(year from current_date)::int - extract(year from c.anniversary_date)::int) * 12
        + extract(month from current_date)::int - extract(month from c.anniversary_date)::int;
      v_month_index := greatest(1, v_month_index);
      v_month_date := (c.anniversary_date + make_interval(months => v_month_index))::date;
      if v_month_date < current_date then
        v_month_index := v_month_index + 1;
        v_month_date := (c.anniversary_date + make_interval(months => v_month_index))::date;
      end if;

      v_days := v_month_date - current_date;
      if v_month_index >= 1 and v_days in (7, 1, 0) then
        v_key := 'monthly-anniversary:' || v_month_index || ':' || v_month_date::text || ':' || v_days;
        insert into public.moment_reminder_deliveries(couple_id, event_key)
          values (c.id, v_key) on conflict do nothing returning id into v_inserted;

        if v_inserted is not null then
          if v_days = 0 then
            v_title := case
              when v_month_index = 1 then 'Happy 1 Month Together 💗'
              when v_month_index = 12 then 'Happy 1 Year Together ❤️'
              else 'Happy ' || v_month_index || ' Months Together 💗'
            end;
            v_body := case
              when v_month_index = 1 then 'Your first month together! Celebrate the little moments, share a love note and save a memory today.'
              else 'Another month in your story. Take a moment to celebrate, appreciate each other and make a new memory.'
            end;
          else
            v_title := case
              when v_month_index = 1 then 'Your first month is almost here 💗'
              else 'Your monthly anniversary is coming ❤️'
            end;
            v_body := 'Your ' || v_month_index || '-month milestone is ' || v_days
              || case when v_days = 1 then ' day away.' else ' days away.' end
              || ' Plan a little surprise, a love note or a memory together.';
          end if;

          perform net.http_post(
            url := 'https://dztyywmmpowcouuwjlwl.supabase.co/functions/v1/send-push',
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
            body := jsonb_build_object('record', jsonb_build_object(
              '__event_type', 'moment', 'couple_id', c.id,
              'recipient_ids', to_jsonb(v_recipients),
              'title', v_title, 'body', v_body,
              'url', '/moments',
              'tag', 'moment-' || c.id || '-' || v_key
            ))
          );
        end if;
      end if;
    end if;
  end loop;
end;
$function$;

revoke all on function public.dispatch_couple_moment_reminders() from public, anon, authenticated;
