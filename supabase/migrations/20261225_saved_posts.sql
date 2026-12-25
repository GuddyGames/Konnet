create table if not exists public.saved_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, post_id)
);

alter table public.saved_posts
  add column if not exists created_at timestamptz not null default now();

alter table public.saved_posts enable row level security;

drop policy if exists "Users can view their saved posts" on public.saved_posts;
create policy "Users can view their saved posts"
  on public.saved_posts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can save posts" on public.saved_posts;
create policy "Users can save posts"
  on public.saved_posts for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove their saved posts" on public.saved_posts;
create policy "Users can remove their saved posts"
  on public.saved_posts for delete
  using (auth.uid() = user_id);

create index if not exists saved_posts_user_created_idx
  on public.saved_posts (user_id, created_at desc);
