/* Interactive, shared couple games */
create table if not exists public.couple_game_answers (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  game_id text not null,
  round integer not null check (round >= 0),
  player_id uuid not null references auth.users(id) on delete cascade,
  answer text not null check (char_length(answer) between 1 and 1000),
  updated_at timestamptz not null default now(),
  unique (couple_id, game_id, round, player_id)
);
create index if not exists couple_game_answers_lookup_idx on public.couple_game_answers(couple_id, game_id, round);
alter table public.couple_game_answers enable row level security;
drop policy if exists "Couple members can read game answers" on public.couple_game_answers;
create policy "Couple members can read game answers" on public.couple_game_answers for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members can add own game answers" on public.couple_game_answers;
create policy "Members can add own game answers" on public.couple_game_answers for insert to authenticated with check (player_id = auth.uid() and public.is_couple_member(couple_id));
drop policy if exists "Members can update own game answers" on public.couple_game_answers;
create policy "Members can update own game answers" on public.couple_game_answers for update to authenticated using (player_id = auth.uid() and public.is_couple_member(couple_id)) with check (player_id = auth.uid() and public.is_couple_member(couple_id));
grant select, insert, update on public.couple_game_answers to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.couple_game_answers;
exception when duplicate_object then null;
end $$;

/* The passcode is never stored. Secret content is client-side AES-GCM ciphertext. */
create table if not exists public.secret_messages (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  encrypted_payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists secret_messages_couple_created_idx on public.secret_messages(couple_id, created_at desc);
alter table public.secret_messages enable row level security;
drop policy if exists "Couple members can read encrypted secrets" on public.secret_messages;
create policy "Couple members can read encrypted secrets" on public.secret_messages for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members can send encrypted secrets as themselves" on public.secret_messages;
create policy "Members can send encrypted secrets as themselves" on public.secret_messages for insert to authenticated with check (sender_id = auth.uid() and public.is_couple_member(couple_id));
grant select, insert on public.secret_messages to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.secret_messages;
exception when duplicate_object then null;
end $$;
