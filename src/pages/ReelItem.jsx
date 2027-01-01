import { useEffect, useRef, useState } from 'react';
import { useUser } from '../context/UserContext';
import Avatar from '../components/common/Avatar';
import { supabase } from '../lib/supabase';
import playWithSound from '../utils/playWithSound';
import { getPostLikeState, toggleSupabasePostLike, getPostComments, createSupabasePostComment } from '../utils/supabasePostInteractions';
import { getSavedPostIds, savePost, unsavePost } from '../utils/supabaseSavedPosts';

const Icon = ({ d, fill }) => <svg width="32" height="32" viewBox="0 0 24 24" fill={fill || 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={d} /></svg>;

export default function ReelItem({ reel, active, near, userId, navigate }) {
  const { currentUser, toggleFollow } = useUser();
  const ref = useRef(null), tap = useRef(null);
  const [like, setLike] = useState({ liked: false, count: 0 });
  const [comments, setComments] = useState([]);
  const [names, setNames] = useState({});
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');
  const [more, setMore] = useState(false);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    if (!near || !userId) return;
    Promise.all([getPostLikeState(reel.id, userId), getPostComments(reel.id), getSavedPostIds(userId)])
      .then(async ([state, list, ids]) => {
        setLike(state); setComments(list); setSaved(ids.has(reel.id));
        const { data } = await supabase.from('profiles').select('id,username').in('id', list.map(c => c.authorId));
        setNames(Object.fromEntries((data || []).map(u => [u.id, u.username])));
      })
      .catch(err => console.error('Could not load reel details:', err));
  }, [near, reel.id, userId]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    if (active) { setPaused(false); playWithSound(video); } else { video.pause(); setOpen(false); }
    const hidden = () => { if (document.hidden) video.pause(); else if (active) playWithSound(video); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); video.pause(); };
  }, [active, near]);

  useEffect(() => () => clearTimeout(tap.current), []);

  const run = async action => { try { await action(); } catch (err) { console.error(err); setNote('That did not work. Try again.'); setTimeout(() => setNote(''), 2000); } };
  const toggleLike = () => run(async () => setLike(await toggleSupabasePostLike(reel.id, userId, like.liked)));
  const toggleSave = () => run(async () => { await (saved ? unsavePost : savePost)(userId, reel.id); setSaved(!saved); });
  const share = () => run(async () => {
    const url = `${window.location.origin}/?reel=${reel.id}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Konnet reel', url });
      else { await navigator.clipboard.writeText(url); setNote('Link copied'); setTimeout(() => setNote(''), 2000); }
    } catch (err) { if (err.name !== 'AbortError') throw err; }
  });
  const send = () => text.trim() && run(async () => {
    const added = await createSupabasePostComment(reel.id, userId, text.trim());
    setComments(list => [...list, added]); setNames(n => ({ ...n, [userId]: 'you' })); setText('');
  });

  // One tap pauses or plays; two quick taps like.
  const onTap = () => {
    const video = ref.current;
    if (tap.current) { clearTimeout(tap.current); tap.current = null; if (!like.liked) toggleLike(); return; }
    tap.current = setTimeout(() => {
      tap.current = null;
      if (video.muted) { video.muted = false; video.play().catch(() => {}); setPaused(false); return; }
      if (video.paused) { video.play(); setPaused(false); } else { video.pause(); setPaused(true); }
    }, 250);
  };

  return (
    <section id={'konnet-reel-' + reel.id} className="rl">
      <video ref={ref} src={near ? reel.video : undefined} loop playsInline preload={active ? 'auto' : 'metadata'} onClick={onTap}
        onLoadedData={() => setStatus('ready')} onWaiting={() => setStatus('loading')} onPlaying={() => setStatus('ready')}
        onError={e => { if (near) setStatus(`Video could not load (error ${e.currentTarget.error?.code || '?'})`); }}
        onTimeUpdate={e => setProgress((e.currentTarget.currentTime / e.currentTarget.duration) * 100 || 0)} />
      {status !== 'loading' && status !== 'ready' && <button type="button" className="rl-note" onClick={() => { setStatus('loading'); ref.current.load(); playWithSound(ref.current); }}>{status}. Tap to retry</button>}
      {paused && <span className="rl-play">▶</span>}
      <div className="rl-info">
        <strong>@{reel.author?.username || 'konnet'}</strong>
        <p className={more ? '' : 'rl-clamp'} onClick={() => setMore(v => !v)}>{reel.caption}</p>
        {reel.caption?.length > 80 && <button type="button" onClick={() => setMore(v => !v)}><b>{more ? 'less' : 'more'}</b></button>}
        <p>♫ Original sound · {reel.author?.username}</p>
      </div>
      <div className="rl-rail">
        <button type="button" aria-label="Profile" onClick={() => reel.author && navigate(`profile/${reel.author.username}`)}><Avatar user={reel.author || {}} size={46} /></button>
        {reel.author_id !== userId && !currentUser?.following?.includes(reel.author_id) && <button type="button" className="rl-follow" aria-label="Follow" onClick={() => run(() => toggleFollow(reel.author_id))}>＋</button>}
        <button type="button" aria-label="Like" className={like.liked ? 'is-liked' : ''} onClick={toggleLike}><Icon fill="currentColor" d="M20.800 4.600a5.500 5.500 0 0 0-7.800 0l-1 1.100-1-1.100a5.500 5.500 0 0 0-7.800 7.800l8.800 8.800 8.800-8.800a5.500 5.500 0 0 0 0-7.800z" /><small>{like.count}</small></button>
        <button type="button" aria-label="Comments" onClick={() => setOpen(true)}><Icon fill="currentColor" d="M21 11.500a8.400 8.400 0 0 1-12.500 7.400L3 21l2.100-5.500A8.500 8.500 0 1 1 21 11.500z" /><small>{comments.length}</small></button>
        <button type="button" aria-label="Save" className={saved ? 'is-saved' : ''} onClick={toggleSave}><Icon fill="currentColor" d="M6 3h12v18l-6-4-6 4z" /><small>{saved ? 'Saved' : 'Save'}</small></button>
        <button type="button" aria-label="Share" onClick={share}><Icon fill="currentColor" d="M14 5v4C7 10 4 14 3 20c3-4 6-5 11-5v4l7-7z" /><small>Share</small></button>
        <span className={paused || !active ? 'rl-disc is-paused' : 'rl-disc'}><Avatar user={reel.author || {}} size={26} /></span>
      </div>
      <input className="rl-progress" type="range" aria-label="Seek" min="0" max="100" step="0.1" value={progress} onChange={e => { const v = ref.current; if (v.duration) v.currentTime = (e.target.value / 100) * v.duration; }} />
      {note && <p className="rl-note" role="status">{note}</p>}
      {open && <div className="rl-sheet">
        <header><strong>{comments.length} comments</strong><button type="button" onClick={() => setOpen(false)} aria-label="Close comments">✕</button></header>
        <div>{comments.map(c => <p key={c.id}><b>{names[c.authorId] || 'user'}</b> {c.text}</p>)}</div>
        <footer><input value={text} onChange={e => setText(e.target.value)} placeholder="Add comment…" /><button type="button" onClick={send}>Post</button></footer>
      </div>}
    </section>
  );
}
