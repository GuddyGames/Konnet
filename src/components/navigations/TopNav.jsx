import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { getUnreadNotifCount } from '../../utils/supabaseNotifications';
import { useUser } from '../../context/UserContext';
import GuddyAiChat from '../common/GuddyAiChat';

export default function TopNav({ navigate }) {
  const { currentUser } = useUser();
  const [aiOpen, setAiOpen] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  useEffect(() => {
    if (!currentUser?.id) { setUnreadNotifs(0); return undefined; }
    let active = true;
    const refresh = async () => {
      try { const count = await getUnreadNotifCount(currentUser.id); if (active) setUnreadNotifs(count); }
      catch (error) { console.error('Could not refresh notification badge:', error); }
    };
    refresh();
    const channel = supabase.channel('konnet-topnav-notifications-' + currentUser.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'recipient_id=eq.' + currentUser.id }, refresh)
      .subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [currentUser?.id]);

  return (
    <>
      <header className="konnet-home-header">
        <button type="button" onClick={() => navigate('home')} className="konnet-home-brand" aria-label="Konnet home">
          <img src="/konnet-network-mark.svg" alt="" />
        </button>
        <div className="konnet-home-actions">
          <button type="button" onClick={() => navigate('new-post')} aria-label="Create a post" className="konnet-home-action">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14"/></svg>
          </button>
          <button type="button" onClick={() => navigate('notifications')} aria-label="Notifications" className="konnet-home-action">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9ZM10 21h4a2 2 0 0 1-4 0Z"/></svg>
            {unreadNotifs > 0 && <i aria-label={unreadNotifs + " unread notifications"} className="!absolute -right-0.5 -top-0.5 !h-2.5 !w-2.5 rounded-full bg-[#F04438]" />}
          </button>
          <button type="button" onClick={() => navigate('messages')} aria-label="Messages" className="konnet-home-action is-message">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.3 9.8 9.8 0 0 1-4-.8L3 21l1.5-4.1A8 8 0 0 1 3 11.5a8.4 8.4 0 0 1 9-8.3 8.4 8.4 0 0 1 9 8.3Z"/><path d="M8 12h8M8 9h5"/></svg>
          </button>
        </div>
        <button type="button" onClick={() => setAiOpen(true)} className="sr-only" aria-label="Open Guddy AI">Open AI</button>
      </header>
      {aiOpen && <GuddyAiChat onClose={() => setAiOpen(false)} />}
    </>
  );
}
