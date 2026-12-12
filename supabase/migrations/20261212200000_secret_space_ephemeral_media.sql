create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.secret_media (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  mime_type text not null check (mime_type like 'image/%' or mime_type like 'video/%'),
  file_size bigint not null check (file_size > 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists secret_media_expiry_idx on public.secret_media(expires_at);
create index if not exists secret_media_couple_created_idx on public.secret_media(couple_id, created_at desc);
alter table public.secret_media enable row level security;

create policy "Couple members can view unexpired secret media" on public.secret_media
for select to authenticated using (public.is_couple_member(couple_id) and expires_at > now());
create policy "Couple members can upload secret media as themselves" on public.secret_media
for insert to authenticated with check (sender_id = (select auth.uid()) and public.is_couple_member(couple_id) and expires_at > now());
create policy "Senders can delete their own secret media" on public.secret_media
for delete to authenticated using (sender_id = (select auth.uid()) and public.is_couple_member(couple_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('couple-secrets', 'couple-secrets', false, 52428800,
  array['image/jpeg','image/png','image/webp','image/gif','image/heic','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public=false, file_size_limit=52428800, allowed_mime_types=excluded.allowed_mime_types;

create policy "Couple members can read unexpired secret media files" on storage.objects
for select to authenticated using (
  bucket_id = 'couple-secrets'
  and public.is_couple_member(((storage.foldername(name))[1])::uuid)
  and exists (select 1 from public.secret_media sm where sm.object_path = name and sm.expires_at > now())
);
create policy "Couple members can upload secret media files" on storage.objects
for insert to authenticated with check (
  bucket_id = 'couple-secrets'
  and public.is_couple_member(((storage.foldername(name))[1])::uuid)
);
create policy "Couple members can delete secret media files" on storage.objects
for delete to authenticated using (
  bucket_id = 'couple-secrets'
  and public.is_couple_member(((storage.foldername(name))[1])::uuid)
);