import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../context/UserContext';
import { formatTime, getGradient, genId } from '../../utils/helpers';
import { addNotification } from '../../utils/supabaseNotifications';
import { getPostLikeState, toggleSupabasePostLike, getPostComments, createSupabasePostComment } from '../../utils/supabasePostInteractions';
import playWithSound from '../../utils/playWithSound';
import Avatar from '../common/Avatar';
import { getSavedPostIds, savePost, unsavePost } from '../../utils/supabaseSavedPosts';

const Icon = ({ children }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">{children}</svg>;

export default function PostCard({ post, navigate, onUpdate }) {
  const { currentUser, getUserById } = useUser();
  const [author, setAuthor] = useState(null);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [showHeart, setShowHeart] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [comments, setComments] = useState([]);
  const [commentAuthors, setCommentAuthors] = useState({});
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const tapTimer = useRef(null);
  const videoRef = useRef(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.6) playWithSound(video); else video.pause();
    }, { threshold: [0, 0.6] });
    observer.observe(video);
    const hidden = () => { if (document.hidden) video.pause(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', hidden); video.pause(); };
  }, [post.video, author]);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  useEffect(() => {
    let active = true;
    getUserById(post.authorId).then(u => { if (active) setAuthor(u); });
    return () => { active = false; };
  }, [post.authorId]);

  useEffect(() => {
    let active = true;
    Promise.all([getPostLikeState(post.id, currentUser.id), getPostComments(post.id)])
      .then(([likeState, loadedComments]) => {
        if (!active) return;
        setLiked(likeState.liked);
        setLikeCount(likeState.count);
        setComments(loadedComments);
      })
      .catch(error => console.error('Could not load post interactions:', error));
    const channel = supabase.channel('post-interactions-' + post.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes', filter: 'post_id=eq.' + post.id }, async () => {
        try {
          const state = await getPostLikeState(post.id, currentUser.id);
          if (active) { setLiked(state.liked); setLikeCount(state.count); }
        } catch (error) { console.error('Could not refresh likes:', error); }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments', filter: 'post_id=eq.' + post.id }, async () => {
        try {
          const loadedComments = await getPostComments(post.id);
          if (active) setComments(loadedComments);
        } catch (error) { console.error('Could not refresh comments:', error); }
      })
      .subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [post.id, currentUser?.id]);

  useEffect(() => {
    let active = true;
    getSavedPostIds(currentUser.id).then(ids => { if (active) setSaved(ids.has(post.id)); }).catch(err => console.error('Could not load saved state:', err));
    return () => { active = false; };
  }, [post.id, currentUser?.id]);

  useEffect(() => {
    let active = true;
    const loadCommentAuthors = async () => {
      const uniqueIds = [...new Set(comments.map(c => c.authorId))];
      const entries = await Promise.all(uniqueIds.map(async id => [id, await getUserById(id)]));
      if (active) setCommentAuthors(Object.fromEntries(entries));
    };
    if (comments.length > 0) loadCommentAuthors();
    return () => { active = false; };
  }, [comments]);

  const toggleLike = async () => {
    if (!currentUser?.id) return;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikeCount(count => Math.max(0, count + (wasLiked ? -1 : 1)));
    try {
      const state = await toggleSupabasePostLike(post.id, currentUser.id, wasLiked);
      setLiked(state.liked);
      setLikeCount(state.count);
      if (!wasLiked && author) {
        try { await addNotification(author.id, currentUser.id, 'like', post.id); }
        catch (notificationError) { console.error('Could not create like notification:', notificationError); }
      }
      onUpdate?.();
    } catch (err) {
      console.error('Failed to toggle Supabase like:', err);
      setLiked(wasLiked);
      setLikeCount(count => Math.max(0, count + (wasLiked ? 1 : -1)));
    }
  };

  // One tap opens the post; two quick taps like it.
  const handleMediaTap = () => {
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      if (!liked) toggleLike();
      setShowHeart(true);
      setTimeout(() => setShowHeart(false), 800);
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      navigate(post.video ? `reels/${post.id}` : post.image ? `photos/${post.id}` : `post/${post.id}`);
    }, 280);
  };

  const addComment = async () => {
    if (!commentText.trim() || !currentUser?.id) return;
    try {
      const newComment = await createSupabasePostComment(post.id, currentUser.id, commentText.trim());
      if (author) {
        try { await addNotification(author.id, currentUser.id, 'comment', post.id); }
        catch (notificationError) { console.error('Could not create comment notification:', notificationError); }
      }
      setComments(items => [...items, newComment]);
      setCommentText('');
      onUpdate?.();
    } catch (err) {
      console.error('Failed to add Supabase comment:', err);
    }
  };

  const toggleSaved = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (saved) await unsavePost(currentUser.id, post.id);
      else await savePost(currentUser.id, post.id);
      setSaved(!saved);
    } catch (err) { console.error('Could not update saved post:', err); }
    finally { setSaving(false); }
  };

  const archivePost = async () => {
    if (archiving || post.authorId !== currentUser?.id) return;
    setArchiving(true);
    try {
      const { error } = await supabase.from('posts').update({ archived_at: new Date().toISOString() })
        .eq('id', post.id).eq('author_id', currentUser.id);
      if (error) throw error;
      onUpdate?.();
    } catch (err) {
      console.error('Could not archive post:', err);
      alert('Could not archive this post. Please try again.');
    } finally { setArchiving(false); }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}?post=${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Check out this post on Konnet', url });
      else { await navigator.clipboard.writeText(url); alert('Link copied!'); }
    } catch (err) { console.error('Share failed:', err); }
  };

  if (!author) return null;

  return (
    <article className="kp-card animate-fadeSlideIn">
      <header className="kp-head">
        <button type="button" className="kp-author" onClick={() => navigate(`profile/${author.username}`)}>
          <Avatar user={author} size={40} />
          <span><strong>{author.name || author.username}</strong><small>@{author.username} · {formatTime(post.timestamp)}</small></span>
        </button>
        {post.authorId === currentUser?.id && (
          <div className="kp-more">
            <button type="button" aria-label="Post options" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>•••</button>
            {menuOpen && <button type="button" className="kp-menu" disabled={archiving} onClick={() => { setMenuOpen(false); archivePost(); }}>Archive post</button>}
          </div>
        )}
      </header>
      {(post.video || post.image) && (
        <div className="kp-media" onClick={handleMediaTap}>
          {post.video
            ? <video ref={videoRef} src={post.video} loop playsInline preload="metadata" />
            : <img src={post.image} alt={post.caption || 'Post'} />}
          
          {showHeart && <span className="kp-heart">❤️</span>}
        </div>
      )}
      {post.caption && <p className="kp-caption">{post.caption}</p>}
      <div className="kp-actions">
        <button type="button" className={liked ? 'is-liked' : ''} onClick={toggleLike} aria-label={liked ? 'Unlike post' : 'Like post'}><Icon><path fill={liked ? 'currentColor' : 'none'} d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z"/></Icon><span>{likeCount}</span></button>
        <button type="button" onClick={() => setShowComments(v => !v)} aria-label="Comments"><Icon><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></Icon><span>{comments.length}</span></button>
        <button type="button" onClick={handleShare} aria-label="Share post"><Icon><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/></Icon></button>
        <button type="button" className="kp-save" onClick={toggleSaved} aria-label={saved ? 'Remove saved post' : 'Save post'}><Icon><path fill={saved ? 'currentColor' : 'none'} d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.5L6 21V4.5Z"/></Icon></button>
      </div>
      {showComments && (
        <div className="px-3 pb-3 pt-2">
          {comments.map(comment => <p key={comment.id} className="py-1 text-sm"><strong>{commentAuthors[comment.authorId]?.username || 'user'}</strong> {comment.text}</p>)}
          <div className="mt-2 flex items-center gap-2 border-t pt-2 kp-line">
            <Avatar user={currentUser} size={28}/>
            <input value={commentText} onChange={event => setCommentText(event.target.value)} onKeyDown={event => event.key === 'Enter' && addComment()} placeholder="Add a comment…" className="min-w-0 flex-1 bg-transparent text-sm outline-none"/>
            {commentText.trim() && <button type="button" onClick={addComment} className="text-sm font-semibold kp-accent">Post</button>}
          </div>
        </div>
      )}
    </article>
  );
}
