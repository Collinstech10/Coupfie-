alter table public.messages
  add column if not exists media_path text not null default '',
  add column if not exists media_type text not null default '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'couple-chat',
  'couple-chat',
  false,
  26214400,
  array['image/jpeg','image/png','image/webp','image/gif','image/heic','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Couple members can read chat media" on storage.objects;
create policy "Couple members can read chat media"
on storage.objects for select to authenticated
using (
  bucket_id = 'couple-chat'
  and public.is_couple_member((storage.foldername(name))[1]::uuid)
);

drop policy if exists "Couple members can upload chat media" on storage.objects;
create policy "Couple members can upload chat media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'couple-chat'
  and public.is_couple_member((storage.foldername(name))[1]::uuid)
);

drop policy if exists "Couple members can delete chat media" on storage.objects;
create policy "Couple members can delete chat media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'couple-chat'
  and public.is_couple_member((storage.foldername(name))[1]::uuid)
);
