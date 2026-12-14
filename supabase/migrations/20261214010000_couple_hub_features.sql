create table if not exists public.couple_hub_items (id uuid primary key default gen_random_uuid(),couple_id uuid not null references public.couples(id) on delete cascade,created_by uuid not null references auth.users(id) on delete cascade,kind text not null check(kind in ('event','love_note','mood','date_idea','bucket_item','love_tap','quiz','voice_note')),title text not null default '',body text not null default '',payload jsonb not null default '{}'::jsonb,event_at timestamptz,completed_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create index if not exists couple_hub_items_couple_kind_created_idx on public.couple_hub_items(couple_id,kind,created_at desc);
alter table public.couple_hub_items enable row level security;
drop policy if exists "Couple members read hub items" on public.couple_hub_items;
create policy "Couple members read hub items" on public.couple_hub_items for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id=couple_hub_items.couple_id));
drop policy if exists "Couple members create hub items" on public.couple_hub_items;
create policy "Couple members create hub items" on public.couple_hub_items for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id=couple_hub_items.couple_id));
drop policy if exists "Couple members update hub items" on public.couple_hub_items;
create policy "Couple members update hub items" on public.couple_hub_items for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id=couple_hub_items.couple_id)) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id=couple_hub_items.couple_id));
drop policy if exists "Couple members delete hub items" on public.couple_hub_items;
create policy "Couple members delete hub items" on public.couple_hub_items for delete to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id=couple_hub_items.couple_id));
grant select,insert,update,delete on public.couple_hub_items to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('couple-voice-notes','couple-voice-notes',false,10485760,array['audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav']) on conflict(id) do nothing;
drop policy if exists "Couple members upload voice notes" on storage.objects;
create policy "Couple members upload voice notes" on storage.objects for insert to authenticated with check(bucket_id='couple-voice-notes' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id::text=(storage.foldername(name))[1]));
drop policy if exists "Couple members read voice notes" on storage.objects;
create policy "Couple members read voice notes" on storage.objects for select to authenticated using(bucket_id='couple-voice-notes' and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.couple_id::text=(storage.foldername(name))[1]));
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='couple_hub_items') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.couple_hub_items;
  END IF;
END $$;
