-- Run once, after konnet-policy-fix.sql.
begin;

-- 1. A notification for every new follower, however the follow happened.
create or replace function public.notify_new_follower() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from notification_preferences where user_id = new.following_id and new_followers = false) then
    insert into notifications (recipient_id, actor_id, type) values (new.following_id, new.follower_id, 'follow');
  end if;
  return new;
end $$;
drop trigger if exists on_new_follow on public.follows;
create trigger on_new_follow after insert on public.follows
  for each row execute function public.notify_new_follower();

-- Lets the app show the pop-up immediately.
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;

-- 2. Message requests: 3 messages a day unless you follow each other.
alter table public.conversations
  add column if not exists request_accepted boolean not null default false,
  add column if not exists request_declined boolean not null default false;

-- Chats where both people have already written stay normal chats.
update public.conversations c set request_accepted = true
where (select count(distinct sender_id) from public.messages m where m.conversation_id = c.id) > 1;

create or replace function public.is_mutual(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from follows where follower_id = a and following_id = b)
     and exists (select 1 from follows where follower_id = b and following_id = a)
$$;

create or replace function public.limit_message_requests() returns trigger
language plpgsql security definer set search_path = public as $$
declare c conversations; other uuid;
begin
  new.created_at := now();
  select * into c from conversations where id = new.conversation_id;
  if c.direct_user_one is null or c.direct_user_two is null then return new; end if;
  other := case when c.direct_user_one = new.sender_id then c.direct_user_two else c.direct_user_one end;
  if c.request_accepted or is_mutual(new.sender_id, other) then return new; end if;
  -- Replying to someone's request accepts it.
  if exists (select 1 from messages where conversation_id = c.id and sender_id = other) then
    update conversations set request_accepted = true, request_declined = false where id = c.id;
    return new;
  end if;
  if c.request_declined then
    raise exception 'This person is not accepting your messages.';
  end if;
  perform pg_advisory_xact_lock(hashtext(new.sender_id::text));
  if (select count(*) from messages m join conversations x on x.id = m.conversation_id
      where m.sender_id = new.sender_id and m.created_at >= date_trunc('day', now())
        and not x.request_accepted
        and not is_mutual(x.direct_user_one, x.direct_user_two)) >= 3 then
    raise exception 'You can send only 3 message requests a day. Try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists limit_message_requests on public.messages;
create trigger limit_message_requests before insert on public.messages
  for each row execute function public.limit_message_requests();

-- Requests waiting for me, including ones I declined (the app hides those).
create or replace function public.my_message_requests()
returns table (conversation_id uuid, declined boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.request_declined from conversations c
  where auth.uid() in (c.direct_user_one, c.direct_user_two)
    and not c.request_accepted
    and not is_mutual(c.direct_user_one, c.direct_user_two)
    and exists (select 1 from messages m where m.conversation_id = c.id and m.sender_id <> auth.uid())
    and not exists (select 1 from messages m where m.conversation_id = c.id and m.sender_id = auth.uid())
$$;

create or replace function public.answer_message_request(chat uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from my_message_requests() r where r.conversation_id = chat) then
    raise exception 'There is no request to answer.';
  end if;
  update conversations set request_accepted = accept, request_declined = not accept where id = chat;
end $$;

revoke all on function public.my_message_requests(), public.answer_message_request(uuid, boolean) from public, anon;
grant execute on function public.my_message_requests(), public.answer_message_request(uuid, boolean) to authenticated;
commit;
