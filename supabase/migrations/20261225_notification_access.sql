-- Ensure notification writes and reads are available only to the intended participants.
alter table public.notifications enable row level security;

drop policy if exists "Users can read notifications sent to them" on public.notifications;
create policy "Users can read notifications sent to them"
  on public.notifications for select to authenticated
  using (auth.uid() = recipient_id);

drop policy if exists "Users can create notifications as themselves" on public.notifications;
create policy "Users can create notifications as themselves"
  on public.notifications for insert to authenticated
  with check (auth.uid() = actor_id and recipient_id <> actor_id);

drop policy if exists "Users can mark their notifications as read" on public.notifications;
create policy "Users can mark their notifications as read"
  on public.notifications for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

grant select, insert, update on public.notifications to authenticated;
