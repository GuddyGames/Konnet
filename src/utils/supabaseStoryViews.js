import { supabase } from '../lib/supabase';

export const recordStoryView = async (storyId, viewerId) => {
  if (!storyId || !viewerId) return;
  const { error } = await supabase
    .from('story_views')
    .upsert(
      { story_id: storyId, viewer_id: viewerId },
      { onConflict: 'story_id,viewer_id', ignoreDuplicates: true },
    );

  if (error) throw error;
};

export const getStoryViewers = async storyId => {
  if (!storyId) return [];
  const { data, error } = await supabase
    .from('story_views')
    .select('viewer_id, viewed_at')
    .eq('story_id', storyId)
    .order('viewed_at', { ascending: false });

  if (error) throw error;
  return data || [];
};
