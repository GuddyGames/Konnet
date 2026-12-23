import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getPublicMediaUrl } from '../utils/supabaseMedia';
import { useUser } from '../context/UserContext';
import Avatar from '../components/common/Avatar';

export default function PhotoPosts({ navigate, postId }) {
  const { getUserById } = useUser();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error: postError } = await supabase.from('posts')
          .select('id, author_id, caption, created_at, post_type')
          .eq('post_type', 'post').order('created_at', { ascending: false }).limit(60);
        if (postError) throw postError;
        const ids = (data || []).map(p => p.id);
        const { data: media, error: mediaError } = ids.length
          ? await supabase.from('post_media').select('id, post_id, storage_path, media_type, position')
              .in('post_id', ids).eq('media_type', 'image').order('position')
          : { data: [], error: null };
        if (mediaError) throw mediaError;
        const grouped = (media || []).reduce((acc, item) => {
          (acc[item.post_id] ||= []).push({ ...item, url: getPublicMediaUrl('post-media', item.storage_path) });
          return acc;
        }, {});
        const mapped = (data || []).map(p => ({ ...p, media: grouped[p.id] || [] }))
          .filter(p => p.media.length);
        const authors = await Promise.all(mapped.map(p => getUserById(p.author_id)));
        if (active) setPosts(mapped.map((p, i) => ({ ...p, author: authors[i] })));
      } catch (err) {
        console.error('Could not load photo posts:', err);
        if (active) setError('Unable to load photo posts. Please try again.');
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!postId || !posts.length) return;
    document.getElementById('konnet-photo-' + postId)?.scrollIntoView({ block: 'start' });
  }, [postId, posts]);

  return (
    <div className="fixed inset-0 z-[90] h-[100dvh] overflow-y-auto snap-y snap-mandatory bg-black text-white">
      <button type="button" onClick={() => navigate('home')} aria-label="Back to home"
        className="fixed left-4 top-[calc(env(safe-area-inset-top)+12px)] z-40 text-3xl">‹</button>
      {loading ? <div className="flex h-full items-center justify-center text-white/60">Loading photo posts…</div>
        : error ? <div className="flex h-full items-center justify-center px-6 text-center text-white/70">{error}</div>
        : posts.length ? posts.map(post => <section id={'konnet-photo-' + post.id} key={post.id}
          className="relative flex h-[100dvh] w-full snap-start snap-always items-center justify-center bg-black">
          <img src={post.media[0].url} alt={post.caption || 'Photo post'} className="h-full w-full object-contain" />
          {post.media.length > 1 && <div className="absolute top-5 right-4 rounded-full bg-black/55 px-3 py-1 text-xs">{post.media.length} photos</div>}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent px-5 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-28">
            <button type="button" onClick={() => post.author?.username && navigate('profile/' + post.author.username)}
              className="mb-3 flex items-center gap-3 text-left">
              {post.author && <Avatar user={post.author} size={40}/>}
              <span className="text-sm font-semibold">@{post.author?.username || 'konnet'}</span>
            </button>
            {post.caption && <p className="text-sm leading-6">{post.caption}</p>}
            <button type="button" onClick={() => navigate('post/' + post.id)}
              className="mt-3 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold backdrop-blur">View post details</button>
          </div>
        </section>)
        : <div className="flex h-full items-center justify-center text-white/60">No photo posts yet.</div>}
    </div>
  );
}
