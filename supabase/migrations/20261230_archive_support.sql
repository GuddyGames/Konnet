-- Archive support for posts and stories. Only each content owner can change archive state.
alter table public.posts add column if not exists archived_at timestamptz;
alter table public.stories add column if not exists archived_at timestamptz;

drop policy if exists "Owners can update own post archive status" on public.posts;
create policy "Owners can update own post archive status"
  on public.posts for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "Owners can update own story archive status" on public.stories;
create policy "Owners can update own story archive status"
  on public.stories for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

-- Archived stories are visible only to their owner in Storage, even after 24 hours.
create or replace function public.can_access_story_media(input_object_name text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.stories s
    join public.profiles profile on profile.id = s.author_id
    where s.media_path = input_object_name
      and (
        (s.archived_at is not null and auth.uid() = s.author_id)
        or (
          s.archived_at is null
          and s.expires_at > now()
          and (
            profile.is_private is false
            or auth.uid() = s.author_id
            or exists (
              select 1 from public.follows f
              where f.follower_id = auth.uid()
                and f.following_id = s.author_id
            )
          )
        )
      )
  );
$$;
revoke all on function public.can_access_story_media(text) from public;
grant execute on function public.can_access_story_media(text) to anon, authenticated;
