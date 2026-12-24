import { useEffect } from 'react';
import { supabase } from '../../lib/supabase';

// Routes an incoming call to its conversation even when the recipient is on another screen.
export default function IncomingCallRouter({ userId, navigate }) {
  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase.from('call_sessions').select('conversation_id')
      .eq('callee_id', userId).eq('status', 'ringing')
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data, error }) => {
        if (active && !error && data) navigate(`chat/${data.conversation_id}`);
      });
    const channel = supabase.channel(`incoming-call-router-${userId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'call_sessions',
        filter: `callee_id=eq.${userId}`,
      }, payload => {
        const session = payload.new;
        if (active && session.status === 'ringing') navigate(`chat/${session.conversation_id}`);
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [userId, navigate]);

  return null;
}
