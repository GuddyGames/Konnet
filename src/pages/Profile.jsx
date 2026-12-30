import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useUser } from '../context/UserContext';
import ProfileHeader from '../components/profile/ProfileHeader';
import ProfileGrid from '../components/profile/ProfileGrid';
import BottomNav from '../components/navigations/BottomNav';
import { resolvePostMediaUrls } from '../utils/supabaseMedia';

export default function Profile({ username, navigate }) {
  const { currentUser, getUserByUsername } = useUser();
  const [user, setUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('posts');

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const profile = await getUserByUsername(username || currentUser?.username);
      setUser(profile);
      if (!profile) { setPosts([]); return; }
      const { data, error } = await supabase.from('posts')
        .select('id, author_id, caption, created_at')
        .eq('author_id', profile.id).is('archived_at', null).order('created_at', { ascending: false });
      if (error) throw error;
      const postIds = (data || []).map(post => post.id);
      const { data: mediaRows, error: mediaError } = postIds.length
        ? await supabase.from('post_media')
            .select('id, post_id, storage_path, media_type, position')
            .in('post_id', postIds).order('position', { ascending: true })
        : { data: [], error: null };
      if (mediaError) throw mediaError;
      const resolvedMediaRows = await resolvePostMediaUrls(mediaRows || []);
      const mediaByPost = resolvedMediaRows.reduce((map, media) => {
        (map[media.post_id] ||= []).push({
          ...media,
        });
        return map;
      }, {});
      setPosts((data || []).map(post => {
        const media = mediaByPost[post.id] || [];
        const primary = media[0] || null;
        return {
          id: post.id, authorId: post.author_id, caption: post.caption || '',
          timestamp: post.created_at ? new Date(post.created_at).getTime() : Date.now(),
          media, image: primary?.media_type === 'image' ? primary.url : null,
          video: primary?.media_type === 'video' ? primary.url : null,
          mediaType: primary?.media_type || null,
        };
      }));
    } catch (error) {
      console.error('Could not load profile:', error);
      setLoadError('We couldn’t load this profile. Check your connection and try again.');
    } finally { setLoading(false); }
  // getUserByUsername is recreated by the context provider; depending on it
  // here causes the profile request to restart on every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, currentUser?.id, currentUser?.username]);

  useEffect(() => { load(); }, [load]);
  const isMe = currentUser?.id === user?.id;

  if (loading) return <div className="min-h-[100dvh] bg-white dark:bg-black"><div className="h-16 bg-gradient-to-r from-orange-500 to-orange-600" /><div className="mx-auto flex max-w-md flex-col items-center px-6 pt-8"><div className="h-24 w-24 rounded-full bg-gray-100 dark:bg-white/10" /><div className="mt-5 h-5 w-36 rounded-full bg-gray-100 dark:bg-white/10" /><div className="mt-3 h-3 w-24 rounded-full bg-gray-100 dark:bg-white/10" /><p className="mt-6 text-xs text-slate-400">Loading profile…</p></div></div>;
  if (loadError) return <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-white px-6 text-center dark:bg-black"><p className="text-sm text-slate-500">{loadError}</p><button type="button" onClick={load} className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white">Try again</button></div>;
  if (!user) return <div className="flex min-h-screen items-center justify-center bg-white dark:bg-black"><p className="text-gray-500">User not found</p></div>;

  return (
    <div className="app-page-with-nav konnet-profile-page min-h-[100dvh] bg-white dark:bg-slate-950">
      <div className="konnet-profile-topbar sticky top-0 z-30 flex items-center justify-between px-5">
        <button type="button" onClick={() => navigate('home')} aria-label="Go back" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 text-white"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6"/></svg></button>
        <button type="button" onClick={() => navigate(isMe ? 'settings' : 'report')} aria-label="More profile options" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 text-white"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button>
      </div>
      <ProfileHeader user={user} posts={posts} navigate={navigate} onUpdate={load} />
      <div className="konnet-profile-tabs grid grid-cols-3" role="tablist" aria-label="Profile content">
        <button type="button" role="tab" aria-selected={activeTab === 'posts'} onClick={() => setActiveTab('posts')} className={activeTab === 'posts' ? 'active' : ''} aria-label="Posts"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/></svg></button>
        <button type="button" role="tab" aria-selected={activeTab === 'tags'} onClick={() => setActiveTab('tags')} className={activeTab === 'tags' ? 'active' : ''} aria-label="Tagged posts"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 2.1 6.1L20 10l-5.9 2.1L12 18l-2.1-5.9L4 10l5.9-1.9L12 2Z"/><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z"/></svg></button>
        <button type="button" role="tab" aria-selected={activeTab === 'reels'} onClick={() => setActiveTab('reels')} className={activeTab === 'reels' ? 'active' : ''} aria-label="Reels"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m10 9 5 3-5 3V9Z"/><path d="m3 8 18 0M8 3l4 5M15 3l4 5"/></svg></button>
      </div>
      {activeTab === 'posts' ? <ProfileGrid posts={posts} navigate={navigate} /> : activeTab === 'reels' ? <ProfileGrid posts={posts.filter(post => post.mediaType === 'video' || post.media?.some(media => media.media_type === 'video'))} navigate={navigate} /> : <div className="py-16 text-center text-sm text-slate-400">Tagged posts will appear here.</div>}
      <BottomNav activePage="profile" navigate={navigate} />
    </div>
  );
}
