import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useUser } from '../context/UserContext';

export default function Archive({ navigate, goBack }) {
  const { currentUser } = useUser();
  const [tab, setTab] = useState('posts');
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    if (!currentUser?.id) return;
    setLoading(true); setError('');
    try {
      const [postResult, storyResult] = await Promise.all([
        supabase.from('posts').select('id, caption, post_type, created_at, archived_at')
          .eq('author_id', currentUser.id).not('archived_at', 'is', null).order('archived_at', { ascending: false }),
        supabase.from('stories').select('id, caption, media_type, created_at, expires_at, archived_at')
          .eq('author_id', currentUser.id).not('archived_at', 'is', null).order('archived_at', { ascending: false })
      ]);
      if (postResult.error) throw postResult.error;
      if (storyResult.error) throw storyResult.error;
      setPosts(postResult.data || []);
      setStories(storyResult.data || []);
    } catch (err) {
      console.error('Archive load failed:', err);
      setError('Unable to load your archive. Make sure the Archive SQL has been applied, then try again.');
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentUser?.id]);

  const restore = async (kind, id) => {
    setBusy(id); setError('');
    try {
      const table = kind === 'post' ? 'posts' : 'stories';
      const { error: updateError } = await supabase.from(table).update({ archived_at: null })
        .eq('id', id).eq('author_id', currentUser.id);
      if (updateError) throw updateError;
      if (kind === 'post') setPosts(items => items.filter(item => item.id !== id));
      else setStories(items => items.filter(item => item.id !== id));
    } catch (err) {
      console.error('Could not restore archived item:', err);
      setError('Could not restore this item. Please try again.');
    } finally { setBusy(''); }
  };

  const items = tab === 'posts' ? posts : stories;
  return (
    <div className="min-h-[100dvh] bg-white pb-10 text-slate-900 dark:bg-black dark:text-white">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-orange-100 bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-black/95">
        <button type="button" onClick={goBack || (() => navigate('settings'))} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-orange-500 dark:bg-white/10">‹</button>
        <div><h1 className="text-lg font-bold">Archive</h1><p className="text-xs text-slate-500 dark:text-slate-400">Only you can see archived content</p></div>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-5">
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-orange-50 p-1 dark:bg-white/10">
          <button onClick={() => setTab('posts')} className={'rounded-lg py-2.5 text-sm font-semibold ' + (tab === 'posts' ? 'bg-white text-orange-600 shadow-sm dark:bg-[#242424]' : 'text-slate-500')}>Posts ({posts.length})</button>
          <button onClick={() => setTab('stories')} className={'rounded-lg py-2.5 text-sm font-semibold ' + (tab === 'stories' ? 'bg-white text-orange-600 shadow-sm dark:bg-[#242424]' : 'text-slate-500')}>Stories ({stories.length})</button>
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
        {loading ? <p className="py-16 text-center text-sm text-slate-500">Loading archive…</p> : items.length ? <div className="space-y-3">
          {items.map(item => <article key={item.id} className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-white p-4 dark:border-white/10 dark:bg-[#111111]">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-orange-50 text-xl text-orange-500 dark:bg-white/10">{tab === 'posts' ? (item.post_type === 'reel' ? '▶' : '▧') : '◷'}</div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.caption || (tab === 'stories' ? 'Story' : item.post_type === 'reel' ? 'Reel' : 'Post')}</p><p className="mt-1 text-xs text-slate-500">Archived {item.archived_at ? new Date(item.archived_at).toLocaleDateString() : ''}</p></div>
            <button type="button" disabled={busy === item.id} onClick={() => restore(tab === 'posts' ? 'post' : 'story', item.id)} className="rounded-full bg-orange-500 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === item.id ? 'Restoring…' : 'Restore'}</button>
          </article>)}
        </div> : <div className="py-16 text-center"><div className="mb-3 text-4xl text-orange-400">◷</div><p className="font-semibold">Nothing archived here</p><p className="mt-2 text-sm text-slate-500">Content you archive will appear here.</p></div>}
      </main>
    </div>
  );
}
