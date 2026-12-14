alter table public.couple_hub_items drop constraint if exists couple_hub_items_kind_check;
alter table public.couple_hub_items add constraint couple_hub_items_kind_check check (kind = any (array[
'event','love_note','mood','date_idea','bucket_item','love_tap','quiz','voice_note',
'open_letter','capsule','surprise','distance','arcade','watch','checkin','playlist','map','diary','emergency','goals','truth'
]::text[]));
