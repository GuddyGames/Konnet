-- Track one view per viewer per story. Story owners can read their own viewer lists.
CREATE TABLE IF NOT EXISTS public.story_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT story_views_unique_view UNIQUE (story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS story_views_story_id_viewed_at_idx
ON public.story_views (story_id, viewed_at DESC);

ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Story owners can view their story viewers" ON public.story_views;
CREATE POLICY "Story owners can view their story viewers"
ON public.story_views FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.stories s
  WHERE s.id = story_views.story_id AND s.author_id = auth.uid()
));

DROP POLICY IF EXISTS "Users can record views of accessible active stories" ON public.story_views;
CREATE POLICY "Users can record views of accessible active stories"
ON public.story_views FOR INSERT TO authenticated
WITH CHECK (
  viewer_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.stories s
    JOIN public.profiles p ON p.id = s.author_id
    WHERE s.id = story_views.story_id
      AND s.expires_at > now()
      AND s.author_id <> auth.uid()
      AND (
        p.is_private IS FALSE
        OR EXISTS (
          SELECT 1 FROM public.follows f
          WHERE f.follower_id = auth.uid() AND f.following_id = s.author_id
        )
      )
  )
);

GRANT SELECT, INSERT ON public.story_views TO authenticated;
