import { useEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '../context/UserContext';
import { publishPostWithMedia } from '../utils/supabaseMedia';
import Camera from '../components/common/Camera';
import { publishStory } from '../utils/supabaseMedia';
import MediaEditor, { makeTextCard } from '../components/common/MediaEditor';

const formats = [
  { key: 'reel', title: 'Reels', subtitle: 'Share video moments with your followers.', icon: '▶' },
  { key: 'story', title: 'Story', subtitle: 'Share content that disappears after 24 hours.', icon: '◉' },
  { key: 'photo', title: 'Post', subtitle: 'Share a moment with your followers.', icon: '▧' },
];

export default function NewPost({ goBack, navigate }) {
  const { currentUser } = useUser();
  const [stage, setStage] = useState('choose');
  const [selected, setSelected] = useState('photo');
  const [files, setFiles] = useState([]);
  const [caption, setCaption] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [audience, setAudience] = useState('Everyone');
  const fileRef = useRef(null);
  const previews = useMemo(() => files.map(file => ({ file, url: URL.createObjectURL(file) })), [files]);
  useEffect(() => () => previews.forEach(item => URL.revokeObjectURL(item.url)), [previews]);
  const [editing, setEditing] = useState(null);
  const [cardText, setCardText] = useState('');
  const [cardColor, setCardColor] = useState('#315DB4');
  const [camera, setCamera] = useState(false);
  const addTextCard = async () => {
    if (!cardText.trim()) return;
    const card = await makeTextCard(cardText, cardColor);
    setFiles(list => [...list, card].slice(0, 10));
    setCardText('');
  };

  const choose = key => {
    if (key === 'story') { navigate('new-story'); return; }
    setSelected(key);
    setStage('editor');
    setError('');
  };

  const selectFiles = event => {
    const selectedFiles = Array.from(event.target.files || []);
    setFiles(selectedFiles);
    if (selectedFiles.length) setEditing(0);
    setError('');
    event.target.value = '';
  };

  const share = async (media = files) => {
    if (!media.length) { setError('Choose a photo or video first.'); return; }
    setPosting(true); setProgress(15); setError('');
    const timer = window.setInterval(() => setProgress(value => Math.min(value + 12, 90)), 350);
    try {
      await publishPostWithMedia({ userId: currentUser.id, files: media, caption, postType: selected });
      setProgress(100);
      setStage('complete');
      window.setTimeout(() => navigate('home'), 700);
    } catch (err) {
      console.error('Post upload failed:', err);
      setError(err.message || 'Upload failed. Please try again.');
    } finally { window.clearInterval(timer); setPosting(false); }
  };

  return (
    <div className="konnet-create-page">
      <header className="konnet-create-header">
        <button type="button" onClick={stage === 'editor' ? () => setStage('choose') : goBack} aria-label="Back">‹</button>
        <span className="konnet-create-heading">{stage === 'editor' ? 'New Post' : 'Create'}</span>
        {stage === 'editor' ? <button type="button" onClick={() => share()} disabled={posting || !files.length} className="konnet-share-link">{posting ? 'Sharing…' : 'Share'}</button> : <span />}
      </header>

      {stage === 'choose' && (
        <div className="konnet-create-sheet-wrap">
          <button type="button" className="konnet-create-backdrop" onClick={goBack} aria-label="Close create menu" />
          <section className="konnet-create-sheet">
            <div className="konnet-sheet-handle" />
            {formats.map(item => <button type="button" key={item.key} onClick={() => choose(item.key)} className="konnet-format-row">
              <span className="konnet-format-icon">{item.icon}</span>
              <span className="min-w-0 text-left"><strong>{item.title}</strong><small>{item.subtitle}</small></span>
            </button>)}
          </section>
        </div>
      )}

      {stage === 'editor' && (
        <div className="konnet-editor">
          <div className="konnet-editor-author">
            <span className="konnet-editor-avatar">{(currentUser?.username || 'K').slice(0,1).toUpperCase()}</span>
            <span>{currentUser?.name || currentUser?.username || 'Your profile'}</span>
          </div>
          <textarea value={caption} onChange={event => setCaption(event.target.value)} placeholder="Write a caption…" rows={2} className="konnet-editor-caption" />
          {!files.length && <div className="kx-pick">
            <h3>{selected === 'reel' ? 'Create a reel' : 'Create a post'}</h3>
            <button type="button" onClick={() => fileRef.current?.click()}><b>▦</b><span><strong>Gallery</strong><small>{selected === 'reel' ? 'Pick a video' : 'Pick up to 10 photos'}</small></span></button>
            <button type="button" onClick={() => setCamera(true)}><b>◉</b><span><strong>Camera</strong><small>{selected === 'reel' ? 'Record up to 60 seconds' : 'Snap a photo'}</small></span></button>
          </div>}
          {camera && <Camera modes={selected === 'reel' ? ['Video'] : ['Photo']} onClose={() => setCamera(false)} onCapture={next => { setCamera(false); setFiles(list => { const kept = selected === 'reel' ? [] : list.slice(0, 9); setEditing(kept.length); return [...kept, next]; }); }} />}
          {files.length > 0 && <button type="button" className="konnet-gallery-picker" onClick={() => fileRef.current?.click()}>
            {previews.length ? <div className="konnet-gallery-grid">{previews.map((item, index) => item.file.type.startsWith('video/') ? <video key={item.url} src={item.url} muted className="konnet-gallery-thumb" /> : <img key={item.url} src={item.url} alt={'Selected media ' + (index + 1)} className="konnet-gallery-thumb" />)}</div> : <span><b>＋</b><small>Choose from gallery (videos go under Reels)</small></span>}
          </button>}
          {previews.length > 0 && <div className="flex gap-2 overflow-x-auto px-4 py-2">{previews.map((item, index) => (
            <span key={item.url} className="flex shrink-0 gap-2 text-sm font-semibold">
              <button type="button" onClick={() => setEditing(index)}>✎ Edit {index + 1}</button>
              <button type="button" aria-label={'Remove item ' + (index + 1)} onClick={() => setFiles(list => list.filter((_, i) => i !== index))}>✕</button>
            </span>))}</div>}
          {selected === 'photo' && <div className="flex items-center gap-2 px-4 py-2">
            <textarea value={cardText} maxLength={220} onChange={e => setCardText(e.target.value)} placeholder="Or write a text post…" rows={2} className="konnet-editor-caption flex-1" />
            <input type="color" aria-label="Card colour" value={cardColor} onChange={e => setCardColor(e.target.value)} />
            <button type="button" onClick={addTextCard} className="text-sm font-semibold">Add card</button>
          </div>}
          {editing !== null && files[editing] && <MediaEditor file={files[editing]} onCancel={() => setEditing(null)} onDone={next => { setFiles(list => list.map((f, i) => i === editing ? next : f)); setEditing(null); }}
            onPost={async next => { const media = files.map((f, i) => i === editing ? next : f); setFiles(media); setEditing(null); await share(media); }}
            onStory={selected === 'photo' ? async next => { await publishStory({ userId: currentUser.id, file: next, caption }); navigate('home'); } : undefined} />}
          <input ref={fileRef} type="file" accept={selected === 'reel' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'} multiple={selected === 'photo'} onChange={selectFiles} className="hidden" />
          {files.length > 0 && <button type="button" onClick={() => setCamera(true)} className="px-4 py-3 text-sm font-semibold">📷 {selected === 'reel' ? 'Record another' : 'Take another photo'}</button>}
          <div className="konnet-editor-tools">
            <button type="button" className="active">Description</button>
            <button type="button" onClick={() => setAudience(value => value === 'Everyone' ? 'Followers' : 'Everyone')}>Audience · {audience}</button>
          </div>
          {error && <p role="alert" className="px-4 py-2 text-sm text-red-500">{error}</p>}
          {posting && <div className="konnet-upload-progress"><div><strong>Preparing your Post</strong><b>{progress}%</b></div><span><i style={{ width: progress + '%' }} /></span><small>Hang tight! We're getting your post ready to share.</small></div>}
          <button type="button" onClick={() => share()} disabled={posting || !files.length} className="konnet-editor-publish">{posting ? 'Preparing…' : 'Share post'}</button>
        </div>
      )}
      {stage === 'complete' && <div className="konnet-upload-complete"><b>✓</b><h2>Post shared</h2><p>Your post is now on Konnet.</p></div>}
    </div>
  );
}
