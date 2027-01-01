import { useState, useEffect } from 'react';
import playWithSound from '../../utils/playWithSound';
import { createPortal } from 'react-dom';
import Avatar from '../common/Avatar';
import { supabase } from '../../lib/supabase';
import { recordStoryView, getStoryViewers } from '../../utils/supabaseStoryViews';

export default function StoryViewer({ story, onClose, viewerId, getUserById, onArchived }) {
  const { author, stories } = story;
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [viewers, setViewers] = useState([]);
  const [showViewers, setShowViewers] = useState(false);
  const [viewersLoading, setViewersLoading] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const current = stories[index];
  const isOwnStory = author?.id === viewerId;

  useEffect(() => {
    setProgress(0);
    setShowViewers(false);

    if (!current?.id || !viewerId) return undefined;

    if (!isOwnStory) {
      recordStoryView(current.id, viewerId).catch(error => {
        console.error('Could not record story view:', error);
      });
    } else {
      let active = true;
      setViewersLoading(true);
      getStoryViewers(current.id)
        .then(async rows => {
          const users = await Promise.all(rows.map(async row => ({
            ...row,
            user: await getUserById(row.viewer_id),
          })));
          if (active) setViewers(users.filter(row => row.user));
        })
        .catch(error => console.error('Could not load story viewers:', error))
        .finally(() => { if (active) setViewersLoading(false); });
      return () => { active = false; };
    }
  }, [current?.id, viewerId, isOwnStory, getUserById]);

  // Photos run for 5 seconds. The timer pauses while the viewers list is open.
  useEffect(() => {
    if (current?.media_type === 'video' || showViewers) return undefined;
    const interval = setInterval(() => setProgress(value => Math.min(100, value + 2)), 100);
    return () => clearInterval(interval);
  }, [current?.id, current?.media_type, showViewers]);

  useEffect(() => {
    if (progress < 100) return;
    setProgress(0);
    if (index < stories.length - 1) setIndex(index + 1);
    else onClose();
  }, [progress]);

  const archiveStory = async () => {
    if (!isOwnStory || archiving || !current?.id) return;
    setArchiving(true);
    try {
      const { error } = await supabase.from('stories').update({ archived_at: new Date().toISOString() })
        .eq('id', current.id).eq('author_id', viewerId);
      if (error) throw error;
      onArchived?.(current.id);
      // The next story slides into this position; close only if this was the last one.
      if (index >= stories.length - 1) onClose();
    } catch (error) {
      console.error('Could not archive story:', error);
      alert('Could not archive this story. Please try again.');
    } finally { setArchiving(false); }
  };

  const handleTap = event => {
    if (event.target.closest('button, video, .story-viewers-panel')) return;
    const mid = window.innerWidth / 2;
    if (event.clientX < mid) {
      if (index > 0) setIndex(i => i - 1);
    } else if (index < stories.length - 1) {
      setIndex(i => i + 1);
    } else {
      onClose();
    }
  };

  if (!current) return null;

  // Rendered on <body> so it covers the whole screen, including the bottom bar.
  return createPortal(
    <div
      className="animate-fadeIn fixed inset-0 z-[200] h-[100dvh] flex flex-col cursor-pointer"
      style={{ background: current.image ? '#000' : current.color || 'linear-gradient(135deg, #1a1a2e, #533483)' }}
      onClick={handleTap}
    >
      <div className="flex gap-1 px-3 pt-4 pb-2">
        {stories.map((_, i) => (
          <div key={i} className="flex-1 h-0.5 bg-white/30 rounded-full overflow-hidden">
            <div className="h-full bg-white rounded-full transition-none" style={{ width: i < index ? '100%' : i === index ? `${progress}%` : '0%' }} />
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 px-4 py-2">
        <Avatar user={author} size={36} />
        <span className="text-white font-semibold text-sm font-poppins">{author.username}</span>
        <button onClick={event => { event.stopPropagation(); onClose(); }} className="ml-auto text-white text-2xl leading-none opacity-80" aria-label="Close story">&times;</button>
      </div>

      <div className="flex-1 flex items-center justify-center min-h-0">
        {current.image && current.media_type === 'video' ? (
          <video key={current.id} src={current.image} controls playsInline onCanPlay={e => { if (!e.currentTarget.dataset.started) { e.currentTarget.dataset.started = '1'; playWithSound(e.currentTarget); } }} onTimeUpdate={event => { const v = event.currentTarget; if (v.duration) setProgress(Math.min(99, (v.currentTime / v.duration) * 100)); }} onEnded={() => {
            if (index < stories.length - 1) setIndex(value => value + 1);
            else onClose();
          }} className="max-w-full max-h-full object-contain" />
        ) : current.image ? (
          <img src={current.image} alt="Story" className="max-w-full max-h-full object-contain" />
        ) : (
          <p className="text-white text-xl font-bold text-center px-8">{current.caption || `${author.name}'s Story`}</p>
        )}
      </div>

      {current.image && current.caption && (
        <p className="px-6 py-2 text-center text-sm text-white">{current.caption}</p>
      )}

      {isOwnStory && (
        <div className="px-4 pb-5 pt-3 flex justify-center">
          <button
            type="button"
            onClick={event => { event.stopPropagation(); setShowViewers(value => !value); }}
            className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-white text-sm font-semibold backdrop-blur-md"
            aria-expanded={showViewers}
          >
            <span aria-hidden="true">◉</span>
            {viewers.length} {viewers.length === 1 ? 'view' : 'views'}
          </button>
          <button type="button" disabled={archiving} onClick={event => { event.stopPropagation(); archiveStory(); }} className="ml-3 rounded-full bg-white/15 px-4 py-2 text-white text-sm font-semibold">
            {archiving ? 'Archiving…' : 'Archive'}
          </button>
        </div>
      )}

      {isOwnStory && showViewers && (
        <div className="story-viewers-panel absolute inset-x-3 bottom-3 max-h-[55vh] overflow-y-auto rounded-2xl bg-white text-gray-900 shadow-2xl p-4 cursor-default" onClick={event => event.stopPropagation()}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-base">Story viewers</h3>
            <button type="button" onClick={() => setShowViewers(false)} className="text-gray-500 text-xl" aria-label="Close viewers">&times;</button>
          </div>
          {viewersLoading ? (
            <p className="py-5 text-center text-sm text-gray-500">Loading viewers…</p>
          ) : viewers.length ? (
            <div className="space-y-3">
              {viewers.map(row => (
                <div key={row.viewer_id} className="flex items-center gap-3">
                  <Avatar user={row.user} size={40} />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{row.user.name || row.user.username}</p>
                    <p className="text-xs text-gray-500">@{row.user.username}</p>
                  </div>
                  <span className="ml-auto text-xs text-gray-400">{new Date(row.viewed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-5 text-center text-sm text-gray-500">No views yet.</p>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
