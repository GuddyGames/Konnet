-- Enforce post-media visibility at the Storage layer before making the bucket private.
-- Public-account media remains readable; private-account media is limited to its owner
-- and approved followers. This policy does not change the bucket's public/private setting.

create or replace function public.can_access_post_media(input_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.post_media pm
    join public.posts p on p.id = pm.post_id
    join public.profiles profile on profile.id = p.author_id
    where pm.storage_path = input_object_name
      and (
        profile.is_private is false
        or auth.uid() = p.author_id
        or exists (
          select 1
          from public.follows f
          where f.follower_id = auth.uid()
            and f.following_id = p.author_id
        )
      )
  );
$$;

revoke all on function public.can_access_post_media(text) from public;
grant execute on function public.can_access_post_media(text) to anon, authenticated;

drop policy if exists "Post media is visible to post owners and approved viewers" on storage.objects;
create policy "Post media is visible to post owners and approved viewers"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'post-media'
    and public.can_access_post_media(name)
  );

-- IMPORTANT:
-- Keep post-media public until this migration is applied and the app is verified.
-- Only then change the bucket to private and test public posts, private posts,
-- approved followers, non-followers, and signed URL renewal.
