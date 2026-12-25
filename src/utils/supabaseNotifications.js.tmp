import { supabase } from '../lib/supabase';

const DEFAULT_NOTIFICATION_PREFERENCES = {
  likes_comments: true,
  new_followers: true,
  messages: true,
  mentions: true,
};

export const getNotificationPreferences = async (userId) => {
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('likes_comments, new_followers, messages, mentions')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(data || {}) };
};

export const saveNotificationPreferences = async (userId, preferences) => {
  const { error } = await supabase.from('notification_preferences').upsert({
    user_id: userId,
    likes_comments: preferences.likes_comments,
    new_followers: preferences.new_followers,
    messages: preferences.messages,
    mentions: preferences.mentions,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;
};

export const getUserNotifications = async (userId) => {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, recipient_id, actor_id, type, post_id, comment_id, read_at, created_at')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
};

export const markAllNotificationsRead = async (userId) => {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .is('read_at', null);
  if (error) throw error;
};

export const getUnreadNotifCount = async (userId) => {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return count || 0;
};

export const addNotification = async (recipientId, actorId, type, postId = null, commentId = null) => {
  if (!recipientId || !actorId || recipientId === actorId) return;

  const category = ({
    like: 'likes_comments',
    comment: 'likes_comments',
    follow: 'new_followers',
    follow_request: 'new_followers',
    message: 'messages',
    mention: 'mentions',
  })[type];

  if (category) {
    const { data: preferences, error: preferenceError } = await supabase
      .from('notification_preferences')
      .select(category)
      .eq('user_id', recipientId)
      .maybeSingle();
    if (preferenceError) throw preferenceError;
    if (preferences && preferences[category] === false) return;
  }

  const { error } = await supabase.from('notifications').insert({
    recipient_id: recipientId, actor_id: actorId, type, post_id: postId, comment_id: commentId,
  });
  if (error) throw error;
};
