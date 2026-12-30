-- Konnet chat media access + WebRTC call signalling
-- Run this file in Supabase Dashboard -> SQL Editor before enabling calls.
-- Chat media files remain in the existing private "message-media" bucket.

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('voice', 'video')),
  status text not null default 'ringing'
    check (status in ('ringing', 'accepted', 'rejected', 'ended', 'missed')),
  offer jsonb,
  answer jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint call_sessions_distinct_users check (caller_id <> callee_id)
);

create index if not exists call_sessions_callee_status_idx
  on public.call_sessions (callee_id, status, created_at desc);
create index if not exists call_sessions_conversation_idx
  on public.call_sessions (conversation_id, created_at desc);

create table if not exists public.call_ice_candidates (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  candidate jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists call_ice_candidates_call_idx
  on public.call_ice_candidates (call_id, created_at);

alter table public.call_sessions enable row level security;
alter table public.call_ice_candidates enable row level security;

drop policy if exists "Call participants can read call sessions" on public.call_sessions;
create policy "Call participants can read call sessions"
on public.call_sessions for select to authenticated
using (
  auth.uid() in (caller_id, callee_id)
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = call_sessions.conversation_id
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "Conversation members can start calls" on public.call_sessions;
create policy "Conversation members can start calls"
on public.call_sessions for insert to authenticated
with check (
  caller_id = auth.uid()
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = call_sessions.conversation_id
      and cm.user_id = auth.uid()
  )
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = call_sessions.conversation_id
      and cm.user_id = callee_id
  )
);

drop policy if exists "Call participants can update calls" on public.call_sessions;
create policy "Call participants can update calls"
on public.call_sessions for update to authenticated
using (
  auth.uid() in (caller_id, callee_id)
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = call_sessions.conversation_id
      and cm.user_id = auth.uid()
  )
)
with check (
  auth.uid() in (caller_id, callee_id)
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = call_sessions.conversation_id
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "Call participants can read ICE candidates" on public.call_ice_candidates;
create policy "Call participants can read ICE candidates"
on public.call_ice_candidates for select to authenticated
using (
  exists (
    select 1 from public.call_sessions cs
    where cs.id = call_ice_candidates.call_id
      and auth.uid() in (cs.caller_id, cs.callee_id)
  )
);

drop policy if exists "Call participants can send ICE candidates" on public.call_ice_candidates;
create policy "Call participants can send ICE candidates"
on public.call_ice_candidates for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.call_sessions cs
    where cs.id = call_ice_candidates.call_id
      and auth.uid() in (cs.caller_id, cs.callee_id)
  )
);

grant select, insert, update on public.call_sessions to authenticated;
grant select, insert on public.call_ice_candidates to authenticated;

-- Allow members of a conversation to upload/read its private chat media.
drop policy if exists "Conversation members upload chat media" on storage.objects;
create policy "Conversation members upload chat media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'message-media'
  and (storage.foldername(name))[1] is not null
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id::text = (storage.foldername(name))[1]
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "Conversation members read chat media" on storage.objects;
create policy "Conversation members read chat media"
on storage.objects for select to authenticated
using (
  bucket_id = 'message-media'
  and (storage.foldername(name))[1] is not null
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id::text = (storage.foldername(name))[1]
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "Owners delete chat media" on storage.objects;
create policy "Owners delete chat media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'message-media'
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id::text = (storage.foldername(name))[1]
      and cm.user_id = auth.uid()
  )
);

-- Enable realtime delivery for call session and ICE updates.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_sessions'
    ) then
      alter publication supabase_realtime add table public.call_sessions;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_ice_candidates'
    ) then
      alter publication supabase_realtime add table public.call_ice_candidates;
    end if;
  end if;
end $$;


-- Prevent participants from changing call identities or changing another
-- participant's answer/status. Caller creates; callee accepts/rejects; either ends.
create or replace function public.guard_konnet_call_session_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.id <> old.id
     or new.conversation_id <> old.conversation_id
     or new.caller_id <> old.caller_id
     or new.callee_id <> old.callee_id
     or new.call_type <> old.call_type
     or new.created_at <> old.created_at then
    raise exception 'Call identity fields cannot be changed.';
  end if;

  if old.status in ('ended', 'rejected', 'missed') and new.status <> old.status then
    raise exception 'A finished call cannot be reopened.';
  end if;

  if auth.uid() = old.caller_id then
    if new.answer is distinct from old.answer then
      raise exception 'Only the receiving participant can submit a call answer.';
    end if;
    if new.status not in ('ringing', 'ended', 'missed') then
      raise exception 'Caller can only end or time out an active call.';
    end if;
    if old.status = 'accepted' and new.status not in ('accepted', 'ended') then
      raise exception 'An accepted call can only be ended.';
    end if;
  elsif auth.uid() = old.callee_id then
    if new.offer is distinct from old.offer then
      raise exception 'Only the calling participant can submit a call offer.';
    end if;
    if new.status not in ('ringing', 'accepted', 'rejected', 'ended') then
      raise exception 'Invalid call status transition.';
    end if;
    if old.status = 'accepted' and new.status not in ('accepted', 'ended') then
      raise exception 'An accepted call can only be ended.';
    end if;
  else
    raise exception 'Only call participants can update a call.';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_konnet_call_session_update on public.call_sessions;
create trigger guard_konnet_call_session_update
before update on public.call_sessions
for each row execute function public.guard_konnet_call_session_update();


-- Expand the existing private message-media bucket to accept the chat
-- document/video/voice-note formats used by the client. Preserve any
-- existing allowed MIME types rather than overwriting bucket configuration.
update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct mime_type)
  from unnest(coalesce(storage.buckets.allowed_mime_types, array[]::text[]) || array[
    'image/jpeg','image/png','image/webp',
    'video/mp4','video/webm',
    'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/aac',
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain','text/csv'
  ]) as mime_type
)
where id = 'message-media';
