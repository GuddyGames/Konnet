-- Replies and likes on comments. Run once, after konnet-policy-fix.sql.
begin;
alter table public.post_comments add column if not exists parent_id uuid;
alter table public.post_comments drop constraint if exists post_comments_parent_fk;
alter table public.post_comments drop constraint if exists post_comments_id_post_key;
alter table public.post_comments add constraint post_comments_id_post_key unique (id, post_id);
-- A reply must belong to the same post as the comment it answers.
alter table public.post_comments add constraint post_comments_parent_fk
  foreign key (parent_id, post_id) references public.post_comments (id, post_id) on delete cascade;

create table if not exists public.comment_likes (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (comment_id, user_id)
);
alter table public.comment_likes enable row level security;
drop policy if exists "See likes on visible comments" on public.comment_likes;
create policy "See likes on visible comments" on public.comment_likes for select to authenticated
  using (exists (select 1 from public.post_comments c where c.id = comment_id));
drop policy if exists "Like visible comments" on public.comment_likes;
create policy "Like visible comments" on public.comment_likes for insert to authenticated
  with check (auth.uid() = user_id and exists (select 1 from public.post_comments c where c.id = comment_id));
drop policy if exists "Remove own comment like" on public.comment_likes;
create policy "Remove own comment like" on public.comment_likes for delete to authenticated
  using (auth.uid() = user_id);
grant select, insert, delete on public.comment_likes to authenticated;

drop policy if exists "Users can delete their own comments" on public.post_comments;
create policy "Users can delete their own comments" on public.post_comments for delete to authenticated
  using (auth.uid() = author_id);
grant delete on public.post_comments to authenticated;
commit;
