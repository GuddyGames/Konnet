-- Follow requests use the existing schema: requester_id, target_id,
-- status, created_at and decided_at. This migration is safe to re-run.

alter table public.follow_requests enable row level security;

drop policy if exists "Users can view their own follow requests" on public.follow_requests;
create policy "Users can view their own follow requests"
  on public.follow_requests
  for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = target_id);

drop policy if exists "Users can request private follows" on public.follow_requests;
create policy "Users can request private follows"
  on public.follow_requests
  for insert to authenticated
  with check (
    auth.uid() = requester_id
    and status = 'pending'
    and requester_id <> target_id
    and exists (
      select 1 from public.profiles
      where profiles.id = target_id
        and profiles.is_private = true
    )
  );

drop policy if exists "Recipients can respond to follow requests" on public.follow_requests;
create policy "Recipients can respond to follow requests"
  on public.follow_requests
  for update to authenticated
  using (auth.uid() = target_id and status = 'pending')
  with check (auth.uid() = target_id and status in ('accepted', 'declined'));

drop policy if exists "Users can cancel their pending follow requests" on public.follow_requests;
drop policy if exists "Users can cancel their pending requests" on public.follow_requests;
create policy "Users can cancel their pending follow requests"
  on public.follow_requests
  for delete to authenticated
  using (auth.uid() = requester_id and status = 'pending');

grant select, insert, update, delete on public.follow_requests to authenticated;

create index if not exists follow_requests_target_status_idx
  on public.follow_requests (target_id, status, created_at desc);

create index if not exists follow_requests_requester_status_idx
  on public.follow_requests (requester_id, status, created_at desc);

create or replace function public.respond_to_follow_request(
  input_request_id uuid,
  input_decision text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request_row public.follow_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if input_decision not in ('accepted', 'declined') then
    raise exception 'Invalid follow request decision';
  end if;

  select * into request_row
  from public.follow_requests
  where id = input_request_id
    and target_id = auth.uid()
    and status = 'pending'
  for update;

  if not found then
    raise exception 'Follow request not found or already handled';
  end if;

  update public.follow_requests
  set status = input_decision, decided_at = now()
  where id = input_request_id;

  if input_decision = 'accepted' then
    insert into public.follows (follower_id, following_id)
    values (request_row.requester_id, request_row.target_id)
    on conflict do nothing;
  end if;
end;
$$;

revoke all on function public.respond_to_follow_request(uuid, text) from public;
grant execute on function public.respond_to_follow_request(uuid, text) to authenticated;
