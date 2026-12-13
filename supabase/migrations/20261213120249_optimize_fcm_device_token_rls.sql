drop policy if exists "Users can view own FCM device tokens" on public.fcm_device_tokens;
create policy "Users can view own FCM device tokens"
on public.fcm_device_tokens
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own FCM device tokens" on public.fcm_device_tokens;
create policy "Users can delete own FCM device tokens"
on public.fcm_device_tokens
for delete
to authenticated
using ((select auth.uid()) = user_id);
