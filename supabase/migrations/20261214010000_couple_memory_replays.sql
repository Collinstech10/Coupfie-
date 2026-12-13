alter table public.couples
  add column if not exists memory_replay_days smallint not null default 3
  check (memory_replay_days in (3, 7));

grant update (memory_replay_days) on public.couples to authenticated;

create table if not exists public.couple_memory_replays (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  memory_ids uuid[] not null,
  generated_at timestamptz not null default now()
);
create index if not exists couple_memory_replays_couple_generated_idx
  on public.couple_memory_replays(couple_id, generated_at desc);

create table if not exists public.couple_memory_replay_views (
  replay_id uuid not null references public.couple_memory_replays(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (replay_id, user_id)
);
alter table public.couple_memory_replays enable row level security;
alter table public.couple_memory_replay_views enable row level security;
drop policy if exists "Couple members can read memory replays" on public.couple_memory_replays;
create policy "Couple members can read memory replays" on public.couple_memory_replays
  for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Couple members can create memory replays" on public.couple_memory_replays;
create policy "Couple members can create memory replays" on public.couple_memory_replays
  for insert to authenticated with check (public.is_couple_member(couple_id));
drop policy if exists "Users can read their replay views" on public.couple_memory_replay_views;
create policy "Users can read their replay views" on public.couple_memory_replay_views
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users can mark their replay views" on public.couple_memory_replay_views;
create policy "Users can mark their replay views" on public.couple_memory_replay_views
  for insert to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.couple_memory_replays r
      where r.id = replay_id and public.is_couple_member(r.couple_id)
    )
  );
grant select, insert on public.couple_memory_replays to authenticated;
grant select, insert on public.couple_memory_replay_views to authenticated;

create or replace function public.get_or_create_couple_memory_replay()
returns table(replay_id uuid, memory_ids uuid[], generated_at timestamptz)
language plpgsql security invoker set search_path = public
as $$
declare
  v_couple_id uuid;
  v_days integer;
  v_latest public.couple_memory_replays%rowtype;
  v_previous uuid[];
  v_ids uuid[];
  v_new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required'; end if;
  select couple_id into v_couple_id from public.profiles where id = auth.uid();
  if v_couple_id is null then return; end if;
  select coalesce(memory_replay_days, 3) into v_days from public.couples where id = v_couple_id and public.is_couple_member(id) for update;
  if not found then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_couple_id::text, 0));
  if v_days is null then return; end if;

  select * into v_latest from public.couple_memory_replays
    where couple_id = v_couple_id order by generated_at desc limit 1;

  if v_latest.id is not null and v_latest.generated_at > now() - make_interval(days => v_days) then
    if exists (select 1 from public.couple_memory_replay_views where replay_id = v_latest.id and user_id = auth.uid()) then
      return;
    end if;
    return query select v_latest.id, v_latest.memory_ids, v_latest.generated_at;
    return;
  end if;

  v_previous := coalesce(v_latest.memory_ids, '{}'::uuid[]);
  select array_agg(picked.id) into v_ids from (
    select m.id from public.memories m
    where m.couple_id = v_couple_id and nullif(m.image, '') is not null
      and (m.type in ('photo', 'video') or m.media_type like 'image/%' or m.media_type like 'video/%')
    order by (m.id = any(v_previous)) asc, random()
    limit 12
  ) picked;
  if coalesce(array_length(v_ids, 1), 0) = 0 then return; end if;

  insert into public.couple_memory_replays(couple_id, memory_ids)
    values (v_couple_id, v_ids) returning id into v_new_id;
  return query select r.id, r.memory_ids, r.generated_at
    from public.couple_memory_replays r where r.id = v_new_id;
end;
$$;

create or replace function public.dismiss_couple_memory_replay(p_replay_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare v_couple_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required'; end if;
  select couple_id into v_couple_id from public.profiles where id = auth.uid();
  if v_couple_id is null then raise exception 'Couple not found'; end if;
  insert into public.couple_memory_replay_views(replay_id, user_id)
    select id, auth.uid() from public.couple_memory_replays
    where id = p_replay_id and couple_id = v_couple_id
    on conflict (replay_id, user_id) do nothing;
  if not found then raise exception 'Replay not found'; end if;
end;
$$;

revoke all on function public.get_or_create_couple_memory_replay() from public, anon;
revoke all on function public.dismiss_couple_memory_replay(uuid) from public, anon;
grant execute on function public.get_or_create_couple_memory_replay() to authenticated;
grant execute on function public.dismiss_couple_memory_replay(uuid) to authenticated;
