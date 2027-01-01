import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { resolvePostMediaUrls } from '../utils/supabaseMedia';
import ReelItem from './ReelItem';
import { useUser } from '../context/UserContext';

export default function Reels({ navigate, reelId }) {
  const { currentUser } = useUser();
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState(reelId || null);
  const feedRef = useRef(null);
  const initialPositionApplied = useRef(false);

  const [limit, setLimit] = useState(8);
  const [tab, setTab] = useState('For You');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const query = () => {
          const base = supabase.from('posts').select('id, author_id, caption, created_at, post_type')
            .eq('post_type', 'reel').is('archived_at', null);
          return tab === 'Following' ? base.in('author_id', currentUser?.following || []) : base;
        };
        const [list, linked] = await Promise.all([
          query().order('created_at', { ascending: false }).limit(limit),
          reelId && tab === 'For You' ? query().eq('id', reelId) : { data: [] },
        ]);
        if (list.error) throw list.error;
        const posts = [...list.data];
        (linked.data || []).forEach(p => { if (!posts.some(q => q.id === p.id)) posts.unshift(p); });
        if (!posts.length) { if (active) setReels([]); return; }
        const [media, people] = await Promise.all([
          supabase.from('post_media').select('post_id,storage_path').in('post_id', posts.map(p => p.id)).eq('media_type', 'video').order('position'),
          supabase.from('profiles').select('id,username,display_name,avatar_url').in('id', [...new Set(posts.map(p => p.author_id))]),
        ]);
        if (media.error) throw media.error;
        const signed = await resolvePostMediaUrls(media.data);
        if (!active) return;
        setReels(previous => posts.map(p => {
          const item = signed.find(m => m.post_id === p.id);
          const person = people.data?.find(u => u.id === p.author_id);
          const old = previous.find(r => r.id === p.id);
          const video = old?.video || item?.url;
          return video && { ...p, video, author: person && { ...person, name: person.display_name, avatarImage: person.avatar_url } };
        }).filter(Boolean));
      } catch (err) { console.error('Could not load reels:', err); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [limit, reelId, tab]);

  // Fetch the next batch when the viewer is near the end.
  useEffect(() => {
    const index = reels.findIndex(r => r.id === activeId);
    if (reels.length >= limit && index >= reels.length - 3) setLimit(limit + 8);
  }, [activeId, reels, limit]);

  // Apply a deep-linked reel position once. Do not call scrollIntoView
  // whenever the active reel changes; that interrupts natural swipe snapping.
  useEffect(() => {
    if (initialPositionApplied.current || !reels.length) return;
    initialPositionApplied.current = true;
    if (!reelId) return;
    document.getElementById('konnet-reel-' + reelId)?.scrollIntoView({ block: 'start' });
  }, [reels, reelId]);


  // The reel filling the screen is the active one.
  useEffect(() => {
    const root = feedRef.current;
    if (!root || !reels.length) return undefined;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setActiveId(e.target.id.replace('konnet-reel-', '')); });
    }, { root, threshold: 0.6 });
    root.querySelectorAll('[id^="konnet-reel-"]').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [reels]);

  return (
    <div ref={feedRef} className="fixed inset-0 z-[90] h-[100dvh] overflow-y-auto snap-y snap-mandatory overscroll-y-contain bg-black text-white">
      <button type="button" onClick={()=>navigate('home')} aria-label="Back to home" className="fixed left-4 top-[calc(env(safe-area-inset-top)+12px)] z-30 text-3xl">‹</button>
      <button type="button" className="rl-search" aria-label="Search" onClick={() => navigate('explore')}>⌕</button>
      <nav className="rl-tabs">{['Following', 'For You'].map(name => <button type="button" key={name} className={tab === name ? 'is-on' : ''}
        onClick={() => { if (name === tab) return; setTab(name); setReels([]); setLoading(true); setActiveId(null); setLimit(8); feedRef.current.scrollTop = 0; }}>{name}</button>)}</nav>
      {loading ? <div className="flex h-full items-center justify-center text-white/60">​</div>
        : reels.length ? reels.map((reel, i) => {
          const current = Math.max(0, reels.findIndex(r => r.id === activeId));
          return <ReelItem key={reel.id} reel={reel} active={i === current} near={Math.abs(i - current) <= 1} userId={currentUser?.id} navigate={navigate} />;
        })
        : <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center"><p className="font-semibold">{tab === 'Following' ? 'No Reels from people you follow yet' : 'No Reels yet'}</p><p className="text-sm text-white/60">Videos uploaded using the Reels format will appear here.</p><button onClick={()=>navigate('new-post')} className="rounded-full bg-[#F04438] px-5 py-2 text-sm font-semibold">Create a Reel</button></div>}
    </div>
  );
}
