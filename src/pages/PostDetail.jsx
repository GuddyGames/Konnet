import playWithSound from '../utils/playWithSound';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useUser } from '../context/UserContext';
import { resolvePostMediaUrls } from '../utils/supabaseMedia';
import Avatar from '../components/common/Avatar';

export default function PostDetail({ postId, navigate }) {
  const { getUserById } = useUser();
  const [post, setPost] = useState(null);
  const [author, setAuthor] = useState(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error: postError } = await supabase.from('posts')
          .select('id, author_id, caption, created_at').eq('id', postId).is('archived_at', null).maybeSingle();
        if (postError) throw postError;
        if (!data) { if(active) setError('Post not found.'); return; }
        const [{ data: media, error: mediaError }, profile] = await Promise.all([
          supabase.from('post_media').select('id, storage_path, media_type, position')
            .eq('post_id', postId).order('position', { ascending: true }),
          getUserById(data.author_id)
        ]);
        if (mediaError) throw mediaError;
        if (!active) return;
        setAuthor(profile);
        const resolvedMedia = await resolvePostMediaUrls(media || []);
        if (!active) return;
        setPost({ ...data, media: resolvedMedia });
      } catch (err) {
        console.error('Post viewer load failed:', err);
        if(active) setError('Unable to load this post.');
      }
    })();
    return () => { active = false; };
  }, [postId]);

  const items = post?.media || [];
  const current = items[index];

  return (
    <div className="fixed inset-0 z-[100] flex h-[100dvh] flex-col bg-black text-white">
      <header className="absolute left-0 right-0 top-0 z-30 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-4 bg-gradient-to-b from-black/60 to-transparent">
        <button type="button" onClick={() => navigate('home')} aria-label="Back" className="text-3xl">‹</button>
        <span className="text-sm font-semibold">Post</span>
        {post?.media?.some(item => item.media_type === 'video') ? <button type="button" onClick={() => navigate('reels/' + postId)} className="rounded-full bg-white/15 px-3 py-2 text-xs font-semibold">Open Reels</button> : <span />}
      </header>
      {!post && !error ? <div className="m-auto text-sm text-white/60">Loading post…</div>
        : error ? <div className="m-auto text-sm">{error}</div>
        : current ? <div className="relative flex min-h-0 flex-1 items-center justify-center">
          {current.media_type === 'video'
            ? <video key={current.id} src={current.url} controls playsInline onLoadedData={e => playWithSound(e.currentTarget)} className="max-h-full w-full object-contain" />
            : <img src={current.url} alt={post.caption || 'Post media'} className="max-h-full w-full object-contain" />}
          {items.length > 1 && <div className="absolute bottom-28 flex gap-2">{items.map((item,i)=><button key={item.id} onClick={()=>setIndex(i)} aria-label={'Show media '+(i+1)} className={'h-2 w-2 rounded-full '+(i===index?'bg-white':'bg-white/40')}/>)}</div>}
        </div> : <div className="m-auto text-sm text-white/60">No media attached to this post.</div>}
      {post && <div className="z-20 bg-gradient-to-t from-black/90 to-black/20 px-5 pb-[calc(env(safe-area-inset-bottom)+22px)] pt-8">
        <button type="button" onClick={()=>author?.username && navigate('profile/'+author.username)} className="mb-2 flex items-center gap-3 text-left">
          {author && <Avatar user={author} size={38}/>}
          <span className="text-sm font-semibold">{author?.name || author?.username || 'Konnet user'}</span>
        </button>
        <p className="text-sm leading-6 text-white/90">{post.caption}</p>
        {items.some(item=>item.media_type==='video') && <button type="button" onClick={()=>navigate('reels/'+postId)} className="mt-3 rounded-full bg-[#F04438] px-4 py-2 text-sm font-semibold">Watch in Reels</button>}
      </div>}
    </div>
  );
}
