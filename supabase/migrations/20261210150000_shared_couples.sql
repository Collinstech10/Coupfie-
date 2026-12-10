create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid references auth.users(id) on delete set null,
  name_a text not null,
  name_b text not null,
  invite_code text not null unique,
  created_at timestamptz not null default now(),
  constraint couples_distinct_members check (partner_id is null or partner_id <> owner_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  couple_id uuid references public.couples(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 5000),
  type text not null default 'text',
  created_at timestamptz not null default now()
);
create index if not exists messages_couple_created_idx on public.messages(couple_id, created_at);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  note text not null default '',
  image text not null default '',
  type text not null default 'note',
  at date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists memories_couple_created_idx on public.memories(couple_id, created_at desc);

create or replace function public.is_couple_member(target_couple uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.couple_id = target_couple
  );
$$;

create or replace function public.create_couple(p_name_a text, p_name_b text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  new_couple public.couples;
  invite text;
begin
  if current_user_id is null then raise exception 'Sign in is required'; end if;
  if exists (select 1 from public.profiles where id = current_user_id and couple_id is not null) then
    raise exception 'Your account is already paired';
  end if;
  if length(trim(coalesce(p_name_a, ''))) = 0 or length(trim(coalesce(p_name_b, ''))) = 0 then
    raise exception 'Enter both names';
  end if;
  invite := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.couples(owner_id, name_a, name_b, invite_code)
  values (current_user_id, trim(p_name_a), trim(p_name_b), invite)
  returning * into new_couple;
  insert into public.profiles(id, display_name, couple_id)
  values (current_user_id, trim(p_name_a), new_couple.id)
  on conflict (id) do update set display_name = excluded.display_name, couple_id = excluded.couple_id;
  return jsonb_build_object('id', new_couple.id, 'invite_code', new_couple.invite_code,
    'name_a', new_couple.name_a, 'name_b', new_couple.name_b, 'owner_id', new_couple.owner_id);
end;
$$;

create or replace function public.join_couple(p_invite_code text, p_display_name text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  target public.couples;
begin
  if current_user_id is null then raise exception 'Sign in is required'; end if;
  if length(trim(coalesce(p_display_name, ''))) = 0 then raise exception 'Enter your name'; end if;
  if exists (select 1 from public.profiles where id = current_user_id and couple_id is not null) then
    raise exception 'Your account is already paired';
  end if;
  select * into target from public.couples
    where invite_code = upper(trim(p_invite_code)) for update;
  if target.id is null then raise exception 'Invite code not found'; end if;
  if target.partner_id is not null and target.partner_id <> current_user_id then
    raise exception 'This invite has already been used';
  end if;
  if target.owner_id = current_user_id then raise exception 'You cannot join your own invite'; end if;
  update public.couples set partner_id = current_user_id where id = target.id;
  update public.couples set name_b = trim(p_display_name) where id = target.id returning * into target;
  insert into public.profiles(id, display_name, couple_id)
  values (current_user_id, trim(p_display_name), target.id)
  on conflict (id) do update set display_name = excluded.display_name, couple_id = excluded.couple_id;
  return jsonb_build_object('id', target.id, 'invite_code', target.invite_code,
    'name_a', target.name_a, 'name_b', target.name_b, 'owner_id', target.owner_id);
end;
$$;

alter table public.couples enable row level security;
alter table public.profiles enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;

drop policy if exists "Couple members can read their couple" on public.couples;
create policy "Couple members can read their couple" on public.couples for select to authenticated using (public.is_couple_member(id));
drop policy if exists "Users can read own and partner profiles" on public.profiles;
create policy "Users can read own and partner profiles" on public.profiles for select to authenticated using (id = auth.uid() or (couple_id is not null and public.is_couple_member(couple_id)));
drop policy if exists "Couple members can read messages" on public.messages;
create policy "Couple members can read messages" on public.messages for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members can send as themselves" on public.messages;
create policy "Members can send as themselves" on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.is_couple_member(couple_id));
drop policy if exists "Couple members can read memories" on public.memories;
create policy "Couple members can read memories" on public.memories for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members can add memories" on public.memories;
create policy "Members can add memories" on public.memories for insert to authenticated with check (creator_id = auth.uid() and public.is_couple_member(couple_id));

grant select on public.couples, public.profiles, public.messages, public.memories to authenticated;
grant insert on public.messages, public.memories to authenticated;
revoke all on function public.create_couple(text, text) from public, anon;
revoke all on function public.join_couple(text, text) from public, anon;
grant execute on function public.create_couple(text, text) to authenticated;
grant execute on function public.join_couple(text, text) to authenticated;
grant execute on function public.is_couple_member(uuid) to authenticated;

alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.memories;
