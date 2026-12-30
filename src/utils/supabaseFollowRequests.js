import { supabase } from '../lib/supabase';
import { addNotification } from './supabaseNotifications';

export async function getFollowRequestState(requesterId, targetId) {
  const { data, error } = await supabase.from('follow_requests')
    .select('id, status')
    .eq('requester_id', requesterId)
    .eq('target_id', targetId)
    .eq('status', 'pending')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function sendFollowRequest(requesterId, targetId) {
  const { data, error } = await supabase.from('follow_requests').insert({
    requester_id: requesterId, target_id: targetId, status: 'pending',
  }).select('id').single();
  if (error) throw error;
  try { await addNotification(targetId, requesterId, 'follow_request'); }
  catch (notificationError) { console.error('Follow request notification failed:', notificationError); }
  return data;
}

export async function cancelFollowRequest(requestId) {
  const { error } = await supabase.from('follow_requests').delete().eq('id', requestId);
  if (error) throw error;
}

export async function respondToFollowRequest(requestId, decision) {
  const { error } = await supabase.rpc('respond_to_follow_request', {
    input_request_id: requestId,
    input_decision: decision,
  });
  if (error) throw error;
}

export async function getFollowRequests(userId, direction = 'incoming') {
  const column = direction === 'incoming' ? 'target_id' : 'requester_id';
  const otherColumn = direction === 'incoming' ? 'requester_id' : 'target_id';
  const { data, error } = await supabase.from('follow_requests')
    .select('id, requester_id, target_id, status, created_at, decided_at')
    .eq(column, userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = data || [];
  const ids = [...new Set(rows.map(row => row[otherColumn]).filter(Boolean))];
  const { data: profiles, error: profileError } = ids.length
    ? await supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', ids)
    : { data: [], error: null };
  if (profileError) throw profileError;
  const byId = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]));
  return rows.map(row => ({ ...row, person: byId[row[otherColumn]] || null }));
}
