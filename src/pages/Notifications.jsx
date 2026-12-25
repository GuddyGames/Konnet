import { useState, useEffect } from 'react';
import { useUser } from '../context/UserContext';
import { getUserNotifications, markAllNotificationsRead } from '../utils/supabaseNotifications';
import { formatTime } from '../utils/helpers';
import Avatar from '../components/common/Avatar';
import { supabase } from '../lib/supabase';

export default function Notifications({ navigate }) {
  const { currentUser, getUserById } = useUser();
  const [notifs, setNotifs] = useState([]);
  const [fromUsers, setFromUsers] = useState({});
  const [loading, setLoading] = useState(true);
  const [pushPermission, setPushPermission] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'));

  useEffect(() => {
    if (!currentUser?.id) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const all = await getUserNotifications(currentUser.id);
        if (!active) return;
        setNotifs(all);
        const ids = [...new Set(all.map(item => item.actor_id).filter(Boolean))];
        const entries = await Promise.all(ids.map(async id => [id, await getUserById(id)]));
        if (active) setFromUsers(previous => ({ ...previous, ...Object.fromEntries(entries) }));
      } catch (error) {
        console.error('Could not refresh notifications:', error);
      }
    };
    const channel = supabase.channel('konnet-notification-page-' + currentUser.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'recipient_id=eq.' + currentUser.id }, refresh)
      .subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [currentUser?.id]);

  const enablePush = async () => {
    if (!('Notification' in window)) { setPushPermission('unsupported'); return; }
    const permission = await Notification.requestPermission();
    setPushPermission(permission);
    if (permission === 'granted') {
      const registration = await navigator.serviceWorker?.getRegistration();
      registration?.showNotification('Konnet alerts enabled', { body: 'This device can show Konnet alerts when supported.', icon: '/icons/konnet-icon.svg' });
    }
  };

  useEffect(() => {
    const load = async () => {
      if (!currentUser) return;
      setLoading(true);
      try {
        const all = await getUserNotifications(currentUser.id);
        setNotifs(all);

        // Resolve each notification's sender up front (async, can't await during render)
        const uniqueIds = [...new Set(all.map(n => n.actor_id).filter(Boolean))];
        const entries = await Promise.all(
          uniqueIds.map(async id => [id, await getUserById(id)])
        );
        setFromUsers(Object.fromEntries(entries));

        // Mark everything as read now that they've opened the page
        await markAllNotificationsRead(currentUser.id);
        setNotifs(items => items.map(item => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
      } catch (err) {
        console.error('Failed to load notifications:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [currentUser?.id]);

  const getIcon = (type) => {
    switch (type) {
      case 'like': return '\u2764\uFE0F';
      case 'comment': return '\uD83D\uDCAC';
      case 'follow': case 'follow_request': return '\uD83D\uDC64';
      case 'message': return '\u2709\uFE0F';
      default: return '\uD83D\uDD14';
    }
  };

  const getText = (notif) => {
    switch (notif.type) {
      case 'like': return 'liked your post';
      case 'comment': return 'commented on your post';
      case 'follow': return 'started following you';
      case 'follow_request': return 'requested to follow you';
      case 'message': return 'sent you a message';
      case 'mention': return 'mentioned you';
      default: return 'interacted with you';
    }
  };

  const handleClick = (notif, from) => {
    if (notif.type === 'follow') {
      navigate(`profile/${from.username}`);
    } else if (notif.type === 'message' && notif.conversation_id) {
      navigate(`chat/${notif.conversation_id}`);
    } else if (notif.post_id) {
      navigate(`post/${notif.post_id}`);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <div className="sticky top-0 z-30 bg-white dark:bg-black border-b border-gray-200 dark:border-white/10 px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate('home')}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-gray-800 dark:text-gray-200" strokeWidth="2">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
        </button>
        <h2 className="font-bold font-poppins text-gray-900 dark:text-white">Notifications</h2>
        <button type="button" onClick={enablePush} className="ml-auto rounded-full bg-orange-500 px-3 py-2 text-xs font-semibold text-white">{pushPermission === 'granted' ? 'Alerts enabled' : pushPermission === 'denied' ? 'Alerts blocked' : 'Enable alerts'}</button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20 text-gray-400">Loading...</div>
      ) : notifs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <p className="text-gray-500 font-semibold">No notifications yet</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-white/10">
          {notifs.map(notif => {
            const from = fromUsers[notif.actor_id];
            if (!from) return null;
            return (
              <div
                key={notif.id}
                className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                  !notif.read_at ? 'bg-orange-50 dark:bg-orange-500/10' : 'hover:bg-gray-50 dark:hover:bg-white/5'
                }`}
                onClick={() => handleClick(notif, from)}
              >
                <div className="relative">
                  <Avatar user={from} size={44} />
                  <span className="absolute -bottom-1 -right-1 text-base">{getIcon(notif.type)}</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm text-gray-900 dark:text-white">
                    <span className="font-semibold">{from.username}</span> {getText(notif)}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">{formatTime(new Date(notif.created_at).getTime())}</p>
                </div>
                {!notif.read_at && <div className="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
