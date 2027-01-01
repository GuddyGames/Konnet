import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function RequestBar({ conversationId, onDeclined }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    supabase.rpc('my_message_requests').then(({ data }) => {
      if (active) setPending(Boolean(data?.some(r => r.conversation_id === conversationId)));
    });
    return () => { active = false; };
  }, [conversationId]);

  const answer = async accept => {
    const { error: failed } = await supabase.rpc('answer_message_request', { chat: conversationId, accept });
    if (failed) { setError(failed.message); return; }
    setPending(false);
    if (!accept) onDeclined();
  };

  if (!pending) return null;
  return (
    <div className="kx-note">
      <p>This is a message request. Replying also accepts it.</p>
      <div className="kx-row" style={{ justifyContent: 'center' }}>
        <button type="button" className="kx-btn" onClick={() => answer(false)}>Decline</button>
        <button type="button" className="kx-btn is-on" onClick={() => answer(true)}>Accept</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
