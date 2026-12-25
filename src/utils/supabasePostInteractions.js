import { supabase } from '../lib/supabase';

export const getPostLikeState = async (postId, userId) => {
  const [{ count, error: countError }, { data: ownLike, error: ownError }] = await Promise.all([
    supabase.from('post_likes').select('post_id', { count: 'exact', head: true }).eq('post_id', postId),
    supabase.from('post_likes').select('post_id').eq('post_id', postId).eq('user_id', userId).maybeSingle(),
  ]);
  if (countError) throw countError;
  if (ownError) throw ownError;
  return { count: count || 0, liked: Boolean(ownLike) };
};

export const toggleSupabasePostLike = async (postId, userId, currentlyLiked) => {
  const result = currentlyLiked
    ? await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId)
    : await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
  if (result.error) throw result.error;
  return getPostLikeState(postId, userId);
};

export const getPostComments = async (postId) => {
  const { data, error } = await supabase.from('post_comments')
    .select('id, post_id, author_id, content, created_at')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(row => ({
    id: row.id,
    authorId: row.author_id,
    text: row.content,
    timestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
  }));
};

export const createSupabasePostComment = async (postId, authorId, content) => {
  const { data, error } = await supabase.from('post_comments')
    .insert({ post_id: postId, author_id: authorId, content })
    .select('id, post_id, author_id, content, created_at')
    .single();
  if (error) throw error;
  return {
    id: data.id,
    authorId: data.author_id,
    text: data.content,
    timestamp: data.created_at ? new Date(data.created_at).getTime() : Date.now(),
  };
};
