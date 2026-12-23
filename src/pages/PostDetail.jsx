import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { getPublicMediaUrl } from '../utils/supabaseMedia';
import PostCard from '../components/feed/PostCard';

export default function PostDetail({ postId, navigate }) {
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: postError } = await supabase
        .from('posts')
        .select('id, author_id, caption, created_at')
        .eq('id', postId)
        .maybeSingle();
      if (postError) throw postError;
      if (!data) { setPost(null); return; }

      const { data: mediaRows, error: mediaError } = await supabase
        .from('post_media')
        .select('id, post_id, storage_path, media_type, position')
        .eq('post_id', postId)
        .order('position', { ascending: true });
      if (mediaError) throw mediaError;

      const media = (mediaRows || []).map(item => ({
        ...item,
        url: getPublicMediaUrl('post-media', item.storage_path),
      }));
      const primary = media[0] || null;
      setPost({
        id: data.id,
        authorId: data.author_id,
        caption: data.caption || '',
        timestamp: data.created_at ? new Date(data.created_at).getTime() : Date.now(),
        media,
        image: primary?.media_type === 'image' ? primary.url : null,
        video: primary?.media_type === 'video' ? primary.url : null,
        mediaType: primary?.media_type || null,
        likes: [],
        comments: [],
      });
    } catch (err) {
      console.error('Failed to load Supabase post:', err);
      setError('We couldn’t load this post. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [postId]);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <button type="button" onClick={() => navigate('home')} aria-label="Go back">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-gray-800 dark:text-gray-200" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h2 className="font-bold font-poppins text-gray-900 dark:text-white">Post</h2>
      </div>
      {loading ? <div className="flex justify-center py-20 text-gray-400">Loading...</div>
        : error ? <div className="flex flex-col items-center gap-3 py-20 text-sm text-gray-500"><p>{error}</p><button type="button" onClick={load} className="rounded-xl bg-[#315DB4] px-4 py-2 text-white">Try again</button></div>
        : post ? <PostCard post={post} navigate={navigate} onUpdate={load} />
        : <div className="flex items-center justify-center py-20"><p className="text-gray-500">Post not found</p></div>}
    </div>
  );
}
