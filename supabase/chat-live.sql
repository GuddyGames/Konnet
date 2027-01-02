-- Instant messages and read ticks. Run once, after follows-and-requests.sql.
begin;
alter table public.conversation_members add column if not exists last_delivered_at timestamptz;

do $$ begin alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.conversation_members;
exception when duplicate_object then null; end $$;

-- Times come from the server, so a wrong phone clock cannot break the ticks.
create or replace function public.mark_delivered() returns void
language sql security definer set search_path = public as $$
  update conversation_members set last_delivered_at = now() where user_id = auth.uid()
$$;
create or replace function public.mark_read(chat uuid) returns void
language sql security definer set search_path = public as $$
  update conversation_members set last_read_at = now(), last_delivered_at = now()
  where user_id = auth.uid() and conversation_id = chat
$$;
create or replace function public.chat_receipts(chat uuid)
returns table (read_at timestamptz, delivered_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.last_read_at, o.last_delivered_at from conversation_members o
  where o.conversation_id = chat and o.user_id <> auth.uid()
    and exists (select 1 from conversation_members me where me.conversation_id = chat and me.user_id = auth.uid())
$$;
revoke all on function public.mark_delivered(), public.mark_read(uuid), public.chat_receipts(uuid) from public, anon;
grant execute on function public.mark_delivered(), public.mark_read(uuid), public.chat_receipts(uuid) to authenticated;
commit;
