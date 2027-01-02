import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useUser } from '../context/UserContext';
import { getUserConversations } from '../utils/supabaseMessages';
import { formatTime } from '../utils/helpers';
import Avatar from '../components/common/Avatar';
import PresenceDot from '../components/common/PresenceDot';

export default function Messages({ navigate }) {
  const { currentUser } = useUser();
  const [convos, setConvos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [requests, setRequests] = useState([]);
  const [box, setBox] = useState('Chats');
  const [version, setVersion] = useState(0);
  // Refresh the list as soon as any message arrives.
  useEffect(() => {
    const channel = supabase.channel('chat-list')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => setVersion(v => v + 1)).subscribe();
    return () => supabase.removeChannel(channel);
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!currentUser?.id) { setLoading(false); return; }
      setLoading(version === 0); setError('');
      try {
        const [rows, pending] = await Promise.all([getUserConversations(currentUser.id), supabase.rpc('my_message_requests')]);
        if (active) setRequests(pending.data || []);
        if (active) setConvos(rows);
      } catch (err) {
        console.error('Failed to load Supabase conversations:', err);
        if (active) setError('Could not load your messages. Please try again.');
      } finally { if (active) setLoading(false); }
    };
    load();
    return () => { active = false; };
  }, [currentUser?.id, version]);

  const filtered = useMemo(() => convos.filter(convo => {
    const request = requests.find(r => r.conversation_id === convo.id);
    if (request?.declined || Boolean(request) !== (box === 'Requests')) return false;
    return (
    (convo.other?.username || '').toLowerCase().includes(search.toLowerCase()) ||
    (convo.lastMessage || '').toLowerCase().includes(search.toLowerCase())
    );
  }), [convos, search, requests, box]);

  return (
    <main className="konnet-messages-page min-h-[100dvh]">
      <header className="konnet-messages-header">
        <div className="konnet-messages-heading">
          <h1>Messages</h1>
          <button type="button" onClick={() => setSearchOpen(value => !value)} aria-label="Search chats" className="konnet-messages-search-toggle">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.8" cy="10.8" r="7.3"/><path d="m16.2 16.2 4.3 4.3"/></svg>
          </button>
        </div>
        {searchOpen && <label className="konnet-chat-search flex items-center gap-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.8" cy="10.8" r="7.3"/><path d="m16.2 16.2 4.3 4.3"/></svg>
          <input autoFocus aria-label="Search conversations" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search conversations" />
        </label>}
      </header>

      <section className="konnet-messages-list-section">
        <div className="konnet-messages-list-heading">
          <div className="kx-tabs flex-1">{['Chats', 'Requests'].map(name => <button type="button" key={name} className={box === name ? 'is-on' : ''} onClick={() => setBox(name)}>{name}{name === 'Requests' && requests.some(r => !r.declined) ? ` (${requests.filter(r => !r.declined).length})` : ''}</button>)}</div>
          <button type="button" onClick={() => navigate('explore')} aria-label="Find people to chat with">•••</button>
        </div>
        {loading ? <div className="py-20 text-center text-sm text-slate-400" role="status">​</div>
        : error ? <div className="flex flex-col items-center gap-3 py-20"><p className="text-sm text-red-500">{error}</p><button onClick={() => window.location.reload()} className="font-semibold text-blue-600">Retry</button></div>
        : filtered.length === 0 ? <div className="flex flex-col items-center gap-3 px-8 py-24 text-center"><div className="konnet-chat-empty-icon">✉</div><p className="font-semibold text-slate-700 dark:text-white">{search ? 'No matching conversations' : box === 'Requests' ? 'No message requests' : 'No messages yet'}</p><p className="text-sm text-slate-400">{search ? 'Try another name or keyword.' : "Visit someone's profile and tap Message to start a conversation."}</p>{!search && <button onClick={() => navigate('explore')} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white">Find people</button>}</div>
        : <div className="konnet-conversation-list" aria-label="Conversations">
            {filtered.map(convo => (
              <button type="button" key={convo.id} className="konnet-conversation-row" onClick={() => navigate(`chat/${convo.id}`)}>
                <span className="konnet-conversation-avatar"><Avatar user={convo.other} size={54}/><PresenceDot userId={convo.other.id}/></span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="flex items-center justify-between gap-2"><strong className="truncate text-[15px] font-semibold">{convo.other.username}</strong><time className="shrink-0 text-[11px]">{formatTime(convo.lastTimestamp)}</time></span>
                  <span className="mt-1 block truncate text-[13px] konnet-conversation-preview">{convo.lastMessage || 'Start a conversation'}</span>
                </span>
                {convo.unreadCount > 0 && <span className="konnet-unread-count">{convo.unreadCount}</span>}
              </button>
            ))}
          </div>}
      </section>
      <footer className="konnet-messages-bottom-bar">
        <button type="button" aria-label="Home" onClick={() => navigate('home')} className="konnet-messages-bottom-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>
        </button>
        <button type="button" onClick={() => navigate('explore')} className="konnet-messages-new-chat">+ New Chat</button>
        <button type="button" aria-label="Profile" onClick={() => navigate(`profile/${currentUser?.username}`)} className="konnet-messages-bottom-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>
        </button>
      </footer>
    </main>
  );
}
