import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useUser } from '../context/UserContext';
import { getPublicMediaUrl } from '../utils/supabaseMedia';
import { getSavedPosts, unsavePost } from '../utils/supabaseSavedPosts';
import Avatar from '../components/common/Avatar';

export default function SavedPosts({ navigate, goBack }) {
  const { currentUser, getUserById } = useUser();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    if (!currentUser?.id) return;
    setLoading(true); setError('');
    try {
      const saved = await getSavedPosts(currentUser.id);
      const ids = saved.map(post => post.id);
      const { data: media, error: mediaError } = ids.length
        ? await supabase.from('post_media').select('id,post_id,storage_path,media_type,position')
            .in('post_id', ids).order('position')
        : { data: [], error: null };
      if (mediaError) throw mediaError;
      const mapped = await Promise.all(saved.map(async post => {
        const items = (media || []).filter(item => item.post_id === post.id);
        const author = await getUserById(post.author_id);
        return { ...post, author, media: items.map(item => ({
          ...item, url: getPublicMediaUrl('post-media', item.storage_path)
        })) };
      }));
      setPosts(mapped);
    } catch (err) {
      console.error('Saved posts load failed:', err);
      setError('Unable to load saved posts. Please try again.');
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentUser?.id]);

  const remove = async postId => {
    try {
      await unsavePost(currentUser.id, postId);
      setPosts(items => items.filter(post => post.id !== postId));
    } catch (err) {
      console.error('Could not remove saved post:', err);
      setError('Could not remove this saved post.');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-10 text-slate-900 dark:bg-black dark:text-white">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-orange-100 bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-black/95">
        <button type="button" onClick={goBack || (() => navigate('settings'))} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-orange-500 dark:bg-white/10">‹</button>
        <div><h1 className="text-lg font-bold">Saved posts</h1><p className="text-xs text-slate-500 dark:text-slate-400">Posts you have bookmarked</p></div>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-5">
        {loading ? <p className="py-16 text-center text-sm text-slate-500">Loading saved posts…</p>
          : error ? <div className="py-12 text-center"><p className="text-sm text-slate-500">{error}</p><button onClick={load} className="mt-3 rounded-full bg-orange-500 px-5 py-2 text-sm font-semibold text-white">Try again</button></div>
          : posts.length ? <div className="grid grid-cols-2 gap-3">
            {posts.map(post => {
              const first = post.media[0];
              return <article key={post.id} className="overflow-hidden rounded-2xl border border-orange-100 bg-white dark:border-white/10 dark:bg-[#111111]">
                <button type="button" onClick={() => navigate(post.post_type === 'reel' ? 'reels/' + post.id : post.post_type === 'post' ? 'photos/' + post.id : 'post/' + post.id)} className="relative block aspect-[4/5] w-full bg-stone-100 dark:bg-white/5">
                  {first ? (first.media_type === 'video' ? <video src={first.url} muted playsInline className="h-full w-full object-cover" /> : <img src={first.url} alt={post.caption || 'Saved post'} className="h-full w-full object-cover" />) : <div className="flex h-full items-center justify-center px-3 text-xs text-slate-400">Media unavailable</div>}
                  {post.post_type === 'reel' && <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs text-white">▶ Reel</span>}
                </button>
                <div className="flex items-center gap-2 p-2">
                  {post.author && <Avatar user={post.author} size={28} />}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">{post.author?.username ? '@' + post.author.username : 'Konnet user'}</span>
                  <button type="button" onClick={() => remove(post.id)} aria-label="Remove saved post" className="rounded-full p-2 text-orange-500">▣</button>
                </div>
              </article>;
            })}
          </div>
          : <div className="py-20 text-center"><div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-orange-50 text-2xl text-orange-500 dark:bg-white/10">▣</div><h2 className="font-semibold">No saved posts yet</h2><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Bookmark posts and Reels to find them here.</p></div>}
      </main>
    </div>
  );
}
