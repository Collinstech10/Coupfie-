alter table public.couple_hub_items drop constraint if exists couple_hub_items_kind_check;
alter table public.couple_hub_items add constraint couple_hub_items_kind_check check (kind = any (array[
'event','love_note','mood','date_idea','bucket_item','love_tap','quiz','voice_note',
'open_letter','capsule','surprise','distance','arcade','watch','checkin','playlist','map','emergency','goals','truth'
]::text[]));
create table if not exists public.couple_private_diary (
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null,
 body text not null default '',
 created_at timestamptz not null default now()
);
create index if not exists couple_private_diary_owner_created_idx on public.couple_private_diary(user_id,created_at desc);
alter table public.couple_private_diary enable row level security;
drop policy if exists "Users read own private diary" on public.couple_private_diary;
create policy "Users read own private diary" on public.couple_private_diary for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists "Users create own private diary" on public.couple_private_diary;
create policy "Users create own private diary" on public.couple_private_diary for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id=couple_private_diary.couple_id));
drop policy if exists "Users delete own private diary" on public.couple_private_diary;
create policy "Users delete own private diary" on public.couple_private_diary for delete to authenticated using(user_id=(select auth.uid()));
grant select,insert,delete on public.couple_private_diary to authenticated;
