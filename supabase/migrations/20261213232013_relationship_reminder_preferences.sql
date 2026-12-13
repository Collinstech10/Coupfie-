alter table public.profiles add column if not exists relationship_reminders_enabled boolean not null default true;
