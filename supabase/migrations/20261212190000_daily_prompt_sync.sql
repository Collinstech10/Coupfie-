alter table public.prompts
  add column if not exists prompt_date date not null default current_date;

create unique index if not exists prompts_couple_prompt_date_uidx
  on public.prompts(couple_id, prompt_date);

create or replace function public.enforce_prompt_answer_ownership()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  couple_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  select owner_id into couple_owner
  from public.couples
  where id = new.couple_id;

  if couple_owner is null then
    raise exception 'Couple not found';
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() = couple_owner then
      if new.answer_b is not null then raise exception 'You can only submit your own answer'; end if;
    else
      if new.answer_a is not null then raise exception 'You can only submit your own answer'; end if;
    end if;
  else
    if new.couple_id is distinct from old.couple_id
      or new.question is distinct from old.question
      or new.prompt_date is distinct from old.prompt_date then
      raise exception 'Daily prompt details cannot be changed';
    end if;
    if auth.uid() = couple_owner then
      if new.answer_b is distinct from old.answer_b then raise exception 'You can only update your own answer'; end if;
    else
      if new.answer_a is distinct from old.answer_a then raise exception 'You can only update your own answer'; end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists prompts_answer_owner_guard on public.prompts;
create trigger prompts_answer_owner_guard
before insert or update on public.prompts
for each row execute function public.enforce_prompt_answer_ownership();

alter table public.prompts replica identity full;
