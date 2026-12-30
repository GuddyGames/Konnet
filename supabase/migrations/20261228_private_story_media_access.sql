-- Restrict private story-media objects to story owners and approved viewers.
-- Expired stories are denied even if their storage objects have not yet been deleted.

create or replace function public.can_access_story_media(input_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stories s
    join public.profiles profile on profile.id = s.author_id
    where s.media_path = input_object_name
      and s.expires_at > now()
      and (
        profile.is_private is false
        or auth.uid() = s.author_id
        or exists (
          select 1
          from public.follows f
          where f.follower_id = auth.uid()
            and f.following_id = s.author_id
        )
      )
  );
$$;

revoke all on function public.can_access_story_media(text) from public;
grant execute on function public.can_access_story_media(text) to anon, authenticated;

drop policy if exists "Story media is visible to owners and approved viewers" on storage.objects;
create policy "Story media is visible to owners and approved viewers"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'story-media'
    and public.can_access_story_media(name)
  );
