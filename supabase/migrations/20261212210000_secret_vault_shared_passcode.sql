create table if not exists public.secret_vault_settings (
  couple_id uuid primary key references public.couples(id) on delete cascade,
  passcode_salt text not null,
  passcode_hash text not null,
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id) on delete cascade
);

alter table public.secret_vault_settings enable row level security;

drop policy if exists "Couple members can read secret vault settings" on public.secret_vault_settings;
create policy "Couple members can read secret vault settings"
on public.secret_vault_settings
for select to authenticated
using (public.is_couple_member(couple_id));

drop policy if exists "Couple members can create secret vault settings" on public.secret_vault_settings;
create policy "Couple members can create secret vault settings"
on public.secret_vault_settings
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.is_couple_member(couple_id)
);

grant select, insert on public.secret_vault_settings to authenticated;
