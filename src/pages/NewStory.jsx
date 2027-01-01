import { useRef, useState } from 'react';
import { useUser } from '../context/UserContext';
import Camera from '../components/common/Camera';
import MediaEditor from '../components/common/MediaEditor';
import { publishStory } from '../utils/supabaseMedia';

export default function NewStory({ navigate, goBack }) {
  const { currentUser } = useUser();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [caption, setCaption] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const [editing, setEditing] = useState(false);

  const selectFile = next => {
    if (!next) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
    setError('');
  };
  // A newly picked photo or video goes straight into the editor.
  const pick = event => { const next = event.target.files?.[0]; if (next) { selectFile(next); setEditing(true); } event.target.value = ''; };
  const [camera, setCamera] = useState(false);

  const share = async (media = file) => {
    if (!media) { setError('Choose a photo or video for your story.'); return; }
    setPosting(true); setError('');
    try {
      await publishStory({ userId: currentUser.id, file: media, caption });
      navigate('home');
    } catch (err) {
      console.error('Story upload failed:', err);
      setError(err.message || 'Could not publish your story.');
    } finally { setPosting(false); }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-gray-950 pb-[env(safe-area-inset-bottom)]">
      <header className="flex items-center justify-between px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <button onClick={goBack || (() => navigate('home'))} className="text-2xl text-white" aria-label="Close">×</button>
        <h2 className="font-bold text-white">New Story</h2>
        <button onClick={() => share()} disabled={posting || !file} className="font-bold text-blue-400 disabled:opacity-40">{posting ? 'Sharing…' : 'Share'}</button>
      </header>
      {preview ? (
        <div className="relative mx-4 flex min-h-[52vh] flex-1 items-center justify-center overflow-hidden rounded-3xl bg-black">
          {file.type.startsWith('video/') ? <video src={preview} controls playsInline className="max-h-full max-w-full" /> : <img src={preview} alt="Story preview" className="max-h-full max-w-full object-contain" />}
        </div>
      ) : (
        <div className="kx-pick">
          <h3>Share a moment</h3>
          <p>Your story disappears after 24 hours.</p>
          <button type="button" onClick={() => inputRef.current?.click()}><b>▦</b><span><strong>Gallery</strong><small>Choose a photo or video</small></span></button>
          <button type="button" onClick={() => setCamera(true)}><b>◉</b><span><strong>Camera</strong><small>Capture something now</small></span></button>
        </div>
      )}
      {camera && <Camera onClose={() => setCamera(false)} onCapture={next => { setCamera(false); selectFile(next); setEditing(true); }} />}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="hidden" onChange={pick} />
      <div className="px-4 pt-4">
        {file && <input value={caption} onChange={e => setCaption(e.target.value)} placeholder="Add a caption…" className="w-full rounded-xl bg-gray-800 px-4 py-3 text-sm text-white outline-none placeholder:text-gray-500" />}
        {file && <button type="button" onClick={() => setEditing(true)} className="mt-3 w-full rounded-xl bg-white/15 py-3 text-sm font-semibold text-white">✎ Edit story</button>}
        {editing && <MediaEditor file={file} startAspect={0.5625} title="Edit Story" onPost={share} onStory={share} onCancel={() => setEditing(false)} onDone={next => { selectFile(next); setEditing(false); }} />}
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        {file && <button type="button" onClick={() => inputRef.current?.click()} className="mt-3 w-full py-3 text-sm font-semibold text-white">Choose different media</button>}
      </div>
    </div>
  );
}
