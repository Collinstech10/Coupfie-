create table if not exists public.message_receipts (
  message_id uuid not null references public.messages(id) on delete cascade,
  reader_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, reader_id)
);

alter table public.message_receipts enable row level security;

drop policy if exists "Couple members can view message receipts" on public.message_receipts;
create policy "Couple members can view message receipts"
on public.message_receipts for select to authenticated
using (
  exists (
    select 1
    from public.messages m
    where m.id = message_receipts.message_id
      and public.is_couple_member(m.couple_id)
  )
);

drop policy if exists "Recipients can mark messages read" on public.message_receipts;
create policy "Recipients can mark messages read"
on public.message_receipts for insert to authenticated
with check (
  reader_id = auth.uid()
  and exists (
    select 1
    from public.messages m
    where m.id = message_receipts.message_id
      and m.sender_id <> auth.uid()
      and public.is_couple_member(m.couple_id)
  )
);

grant select, insert on public.message_receipts to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_receipts'
  ) then
    alter publication supabase_realtime add table public.message_receipts;
  end if;
end;
$$;

notify pgrst, 'reload schema';
