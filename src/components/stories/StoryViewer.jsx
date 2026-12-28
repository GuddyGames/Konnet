import { useState, useEffect } from 'react';
import Avatar from '../common/Avatar';

export default function StoryViewer({ story, onClose }) {
  const { author, stories } = story;
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const current = stories[index];

  // Keep the existing 5-second image/text story progression.
  // Videos are allowed to play naturally and can be advanced with a tap.
  useEffect(() => {
    setProgress(0);
    if (current?.media_type === 'video') return undefined;

    const interval = setInterval(() => {
      setProgress(value => {
        if (value >= 100) {
          clearInterval(interval);
          if (index < stories.length - 1) setIndex(i => i + 1);
          else onClose();
          return 100;
        }
        return value + 2;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [index, current?.media_type, stories.length, onClose]);

  const handleTap = event => {
    if (event.target.closest('button, video')) return;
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

  return (
    <div
      className="animate-fadeIn fixed inset-0 z-50 flex flex-col cursor-pointer"
      style={{ background: current.image ? '#000' : current.color || 'linear-gradient(135deg, #1a1a2e, #533483)' }}
      onClick={handleTap}
    >
      <div className="flex gap-1 px-3 pt-4 pb-2">
        {stories.map((_, i) => (
          <div key={i} className="flex-1 h-0.5 bg-white/30 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-none"
              style={{ width: i < index ? '100%' : i === index ? `${progress}%` : '0%' }}
            />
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
          <video
            src={current.image}
            autoPlay
            controls
            playsInline
            onEnded={() => {
              if (index < stories.length - 1) setIndex(value => value + 1);
              else onClose();
            }}
            className="max-w-full max-h-full object-contain"
          />
        ) : current.image ? (
          <img src={current.image} alt="Story" className="max-w-full max-h-full object-contain" />
        ) : (
          <p className="text-white text-xl font-bold text-center px-8">{current.caption || `${author.name}'s Story`}</p>
        )}
      </div>
    </div>
  );
}
