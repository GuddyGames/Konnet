import { useCallback, useEffect, useState } from 'react';
import { useUser } from '../context/UserContext';
import { getFollowRequests, respondToFollowRequest, cancelFollowRequest } from '../utils/supabaseFollowRequests';
import Avatar from '../components/common/Avatar';
import { supabase } from '../lib/supabase';

export default function FollowRequests({ navigate, goBack }) {
  const { currentUser } = useUser();
  const [tab, setTab] = useState('incoming');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!currentUser?.id) return;
    setLoading(true); setError('');
    try { setRequests(await getFollowRequests(currentUser.id, tab)); }
    catch (e) { setError(e.message || 'Could not load follow requests.'); }
    finally { setLoading(false); }
  }, [currentUser?.id, tab]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!currentUser?.id) return;
    const channel = supabase.channel('follow-requests-' + currentUser.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'follow_requests', filter: 'target_id=eq.' + currentUser.id }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [currentUser?.id, load]);

  const act = async (request, decision) => {
    setBusyId(request.id); setError('');
    try {
      if (decision === 'cancel') await cancelFollowRequest(request.id);
      else await respondToFollowRequest(request.id, decision);
      await load();
    } catch (e) { setError(e.message || 'Could not update this request.'); }
    finally { setBusyId(''); }
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-10 dark:bg-black">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-slate-200 bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-[#111]/95">
        <button type="button" onClick={goBack || (() => navigate('privacy-security'))} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-xl dark:bg-white/10">‹</button>
        <div><h1 className="text-lg font-bold text-slate-900 dark:text-white">Follow requests</h1><p className="text-xs text-slate-500">Manage who can follow your private account</p></div>
      </header>
      <div className="mx-auto max-w-xl px-4 pt-5">
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-white/10">
          <button type="button" onClick={() => setTab('incoming')} className={`rounded-lg py-2.5 text-sm font-semibold ${tab === 'incoming' ? 'bg-white text-slate-900 shadow dark:bg-white/15 dark:text-white' : 'text-slate-500'}`}>Received</button>
          <button type="button" onClick={() => setTab('outgoing')} className={`rounded-lg py-2.5 text-sm font-semibold ${tab === 'outgoing' ? 'bg-white text-slate-900 shadow dark:bg-white/15 dark:text-white' : 'text-slate-500'}`}>Sent</button>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600 dark:bg-red-500/10">{error}</p>}
        {loading ? <p className="py-16 text-center text-sm text-slate-400">Loading requests…</p> : requests.length === 0 ? <p className="py-16 text-center text-sm text-slate-400">{tab === 'incoming' ? 'No follow requests yet.' : 'You have not sent any follow requests.'}</p> : (
          <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
            {requests.map(request => {
              const person = request.person;
              if (!person) return null;
              const user = { id: person.id, username: person.username, name: person.display_name || person.username, avatarImage: person.avatar_url };
              return <div key={request.id} className="flex items-center gap-3 py-4">
                <button type="button" onClick={() => navigate('profile/' + person.username)}><Avatar user={user} size={44} /></button>
                <button type="button" onClick={() => navigate('profile/' + person.username)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{user.name}</span>
                  <span className="block truncate text-xs text-slate-500">@{person.username} · {request.status}</span>
                </button>
                {tab === 'incoming' && request.status === 'pending' ? <div className="flex gap-2">
                  <button type="button" disabled={busyId === request.id} onClick={() => act(request, 'accepted')} className="rounded-lg bg-orange-500 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Accept</button>
                  <button type="button" disabled={busyId === request.id} onClick={() => act(request, 'declined')} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-white/10 dark:text-white disabled:opacity-50">Decline</button>
                </div> : tab === 'outgoing' && request.status === 'pending' ? <button type="button" disabled={busyId === request.id} onClick={() => act(request, 'cancel')} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-white/10 dark:text-white disabled:opacity-50">Cancel</button> : <span className="text-xs text-slate-400">{request.status}</span>}
              </div>;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
