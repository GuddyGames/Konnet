import { supabase } from '../lib/supabase';

export async function getSavedPostIds(userId) {
  const { data, error } = await supabase.from('saved_posts')
    .select('post_id').eq('user_id', userId);
  if (error) throw error;
  return new Set((data || []).map(row => row.post_id));
}

export async function savePost(userId, postId) {
  const { error } = await supabase.from('saved_posts')
    .upsert({ user_id: userId, post_id: postId }, { onConflict: 'user_id,post_id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function unsavePost(userId, postId) {
  const { error } = await supabase.from('saved_posts')
    .delete().eq('user_id', userId).eq('post_id', postId);
  if (error) throw error;
}

export async function getSavedPosts(userId) {
  const { data: saved, error } = await supabase.from('saved_posts')
    .select('post_id,created_at').eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const ids = (saved || []).map(row => row.post_id);
  if (!ids.length) return [];
  const { data: posts, error: postError } = await supabase.from('posts')
    .select('id,author_id,caption,created_at,post_type').in('id', ids);
  if (postError) throw postError;
  const ordered = new Map((posts || []).map(post => [post.id, post]));
  return ids.map(id => ordered.get(id)).filter(Boolean);
}
