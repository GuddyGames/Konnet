-- Konnet archive support for posts and stories.
-- Owners can archive and restore only their own content.

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

DROP POLICY IF EXISTS "Users can archive their own posts" ON public.posts;
CREATE POLICY "Users can archive their own posts"
  ON public.posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "Users can archive their own stories" ON public.stories;
CREATE POLICY "Users can archive their own stories"
  ON public.stories FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE OR REPLACE FUNCTION public.can_access_story_media(input_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stories s
    JOIN public.profiles profile ON profile.id = s.author_id
    WHERE s.media_path = input_object_name
      AND (
        (s.archived_at IS NOT NULL AND auth.uid() = s.author_id)
        OR
        (
          s.archived_at IS NULL
          AND s.expires_at > now()
          AND (
            profile.is_private IS FALSE
            OR auth.uid() = s.author_id
            OR EXISTS (
              SELECT 1 FROM public.follows f
              WHERE f.follower_id = auth.uid()
                AND f.following_id = s.author_id
            )
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_access_story_media(text) FROM public;
GRANT EXECUTE ON FUNCTION public.can_access_story_media(text) TO anon, authenticated;

DROP POLICY IF EXISTS "Story media is visible to owners and approved viewers"
  ON storage.objects;

CREATE POLICY "Story media is visible to owners and approved viewers"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'story-media'
    AND public.can_access_story_media(name)
  );
