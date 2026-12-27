create table if not exists public.follow_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follow_requests_no_self check (requester_id <> recipient_id),
  constraint follow_requests_unique_pair unique (requester_id, recipient_id)
);

create index if not exists follow_requests_recipient_status_idx
  on public.follow_requests (recipient_id, status, created_at desc);

create index if not exists follow_requests_requester_status_idx
  on public.follow_requests (requester_id, status, created_at desc);

alter table public.follow_requests enable row level security;

drop policy if exists "Users can view their own follow requests" on public.follow_requests;
create policy "Users can view their own follow requests"
  on public.follow_requests for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

drop policy if exists "Users can send follow requests as themselves" on public.follow_requests;
create policy "Users can send follow requests as themselves"
  on public.follow_requests for insert to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "Recipients can update follow requests" on public.follow_requests;
create policy "Recipients can update follow requests"
  on public.follow_requests for update to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id and status in ('accepted', 'declined', 'pending'));

drop policy if exists "Requesters can cancel pending follow requests" on public.follow_requests;
create policy "Requesters can cancel pending follow requests"
  on public.follow_requests for delete to authenticated
  using (auth.uid() = requester_id and status = 'pending');

grant select, insert, update, delete on public.follow_requests to authenticated;
