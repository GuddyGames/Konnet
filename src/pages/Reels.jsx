import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { resolvePostMediaUrls } from '../utils/supabaseMedia';
import { useUser } from '../context/UserContext';
import Avatar from '../components/common/Avatar';

export default function Reels({ navigate, reelId }) {
  const { getUserById } = useUser();
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState(reelId || null);
  const feedRef = useRef(null);
  const activeIdRef = useRef(reelId || null);
  const initialPositionApplied = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: posts, error } = await supabase.from('posts')
          .select('id, author_id, caption, created_at, post_type')
          .eq('post_type', 'reel').is('archived_at', null).order('created_at', { ascending: false }).limit(60);
        if (error) throw error;
        const ids = (posts || []).map(p=>p.id);
        const { data: media, error: mediaError } = ids.length
          ? await supabase.from('post_media').select('id,post_id,storage_path,media_type,position')
              .in('post_id', ids).eq('media_type','video').order('position')
          : { data: [], error: null };
        if (mediaError) throw mediaError;
        const resolvedMedia = await resolvePostMediaUrls(media || []);
        const mapped = (posts || []).map(p => {
          const item = resolvedMedia.find(m => m.post_id === p.id);
          return item ? { ...p, video: item.url } : null;
        }).filter(Boolean);
        const authors = await Promise.all(mapped.map(p=>getUserById(p.author_id)));
        if(active) setReels(mapped.map((p,i)=>({...p,author:authors[i]})));
      } catch(err) { console.error('Could not load reels:',err); }
      finally { if(active) setLoading(false); }
    })();
    return ()=>{active=false;};
  }, []);

  // Apply a deep-linked reel position once. Do not call scrollIntoView
  // whenever the active reel changes; that interrupts natural swipe snapping.
  useEffect(() => {
    if (initialPositionApplied.current || !reels.length) return;
    initialPositionApplied.current = true;
    if (!reelId) return;
    document.getElementById('konnet-reel-' + reelId)?.scrollIntoView({ block: 'start' });
  }, [reels, reelId]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Only the reel occupying the viewport may play. Every other video is paused.
  useEffect(() => {
    const root = feedRef.current;
    if (!root || !reels.length) return;

    const videos = () => Array.from(root.querySelectorAll('video'));
    const pauseAllExcept = (activeVideo) => {
      videos().forEach(video => {
        if (video !== activeVideo && !video.paused) video.pause();
      });
    };

    const observer = new IntersectionObserver(entries => {
      const visible = entries
        .filter(entry => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

      if (!visible) {
        pauseAllExcept(null);
        return;
      }

      const video = visible.target.querySelector('video');
      if (!video) return;
      setActiveId(visible.target.id.replace('konnet-reel-', ''));
      pauseAllExcept(video);
      if (document.visibilityState === 'visible') {
        const playAttempt = video.play();
        if (playAttempt?.catch) playAttempt.catch(() => {});
      }
    }, { root, threshold: [0.5, 0.65, 0.8] });

    root.querySelectorAll('[id^="konnet-reel-"]').forEach(section => observer.observe(section));

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') {
        pauseAllExcept(null);
        return;
      }
      const current = root.querySelector('#konnet-reel-' + activeIdRef.current + ' video');
      if (current) {
        pauseAllExcept(current);
        current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      pauseAllExcept(null);
    };
  }, [reels]);

  return (
    <div ref={feedRef} className="fixed inset-0 z-[90] h-[100dvh] overflow-y-auto snap-y snap-mandatory overscroll-y-contain bg-black text-white">
      <button type="button" onClick={()=>navigate('home')} aria-label="Back to home" className="fixed left-4 top-[calc(env(safe-area-inset-top)+12px)] z-30 text-3xl">‹</button>
      {loading ? <div className="flex h-full items-center justify-center text-white/60">Loading Reels…</div>
        : reels.length ? reels.map(reel=><section id={'konnet-reel-'+reel.id} key={reel.id} className="relative h-[100dvh] w-full snap-start snap-always bg-black">
          <video src={reel.video} muted loop playsInline controls preload="metadata" className="h-full w-full object-contain"/>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-5 pb-12 pt-24">
            <div className="mb-2 flex items-center gap-2">{reel.author && <Avatar user={reel.author} size={34}/>}<span className="text-sm font-semibold">@{reel.author?.username || 'konnet'}</span></div>
            <p className="text-sm">{reel.caption}</p>
          </div>
        </section>)
        : <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center"><p className="font-semibold">No Reels yet</p><p className="text-sm text-white/60">Videos uploaded using the Reels format will appear here.</p><button onClick={()=>navigate('new-post')} className="rounded-full bg-[#F04438] px-5 py-2 text-sm font-semibold">Create a Reel</button></div>}
    </div>
  );
}
