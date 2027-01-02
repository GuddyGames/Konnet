import { useEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '../context/UserContext';
import { supabase } from '../lib/supabase';
import { publishPostWithMedia, publishStory } from '../utils/supabaseMedia';
import { addNotification } from '../utils/supabaseNotifications';
import Camera from '../components/common/Camera';
import MediaEditor from '../components/common/MediaEditor';

const formats = [['reel', 'Reel', '▶'], ['photo', 'Post', '▧'], ['story', 'Story', '◉']];

export default function NewPost({ goBack, navigate }) {
  const { currentUser } = useUser();
  const [type, setType] = useState(null);
  const [files, setFiles] = useState([]);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(false);
  const [camera, setCamera] = useState(false);
  const [caption, setCaption] = useState('');
  const [tags, setTags] = useState([]);
  const [people, setPeople] = useState([]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef(null), box = useRef(null);
  const previews = useMemo(() => files.map(f => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  // The word being typed at the end of the description: "#da" or "@ad".
  const word = caption.match(/(?:^|\s)([#@])([\w]*)$/);

  useEffect(() => {
    let active = true;
    setPeople([]); setTags([]);
    if (!word) return undefined;
    const [, sign, start] = word;
    const timer = setTimeout(async () => {
      if (sign === '@') {
        const { data } = await supabase.from('profiles').select('id,username').ilike('username', `${start.replace(/_/g, '\\_')}%`).neq('id', currentUser.id).limit(6);
        if (active) setPeople(data || []);
      } else {
        // Suggest hashtags people have already used.
        const { data } = await supabase.from('posts').select('caption').ilike('caption', `%#${start}%`).limit(50);
        const found = (data || []).flatMap(p => p.caption.match(/#\w+/g) || []).filter(t => t.toLowerCase().startsWith(`#${start.toLowerCase()}`));
        if (active) setTags([...new Set(found)].slice(0, 6));
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [caption]);

  const add = sign => { setCaption(v => `${v}${v && !v.endsWith(' ') ? ' ' : ''}${sign}`); box.current.focus(); };
  const complete = value => { setCaption(v => v.replace(/[#@]\w*$/, `${value} `)); box.current.focus(); };

  const choose = key => { if (key === 'story') navigate('new-story'); else { setType(key); setError(''); } };
  const received = list => { setFiles(list.slice(0, type === 'reel' ? 1 : 10)); setEditing(0); };
  const back = () => {
    if (details) { setDetails(false); setFiles([]); }
    else if (type) setType(null);
    else goBack();
  };

  const post = async () => {
    setPosting(true); setError('');
    try {
      await publishPostWithMedia({ userId: currentUser.id, files, caption, postType: type });
    } catch (err) {
      setError(err.message || 'Upload failed. Please try again.');
      setPosting(false);
      return;
    }
    // The post is up; tell anyone who was mentioned.
    const names = [...new Set((caption.match(/@\w+/g) || []).map(n => n.slice(1).toLowerCase()))].slice(0, 10);
    if (names.length) {
      const { data } = await supabase.from('profiles').select('id').in('username', names);
      await Promise.allSettled((data || []).map(p => addNotification(p.id, currentUser.id, 'mention')));
    }
    navigate(type === 'reel' ? 'reels' : 'home');
  };

  return (
    <div className="konnet-create-page">
      <header className="konnet-create-header">
        <button type="button" onClick={back} disabled={posting} aria-label="Back">‹</button>
        <span className="konnet-create-heading">{details ? 'Post' : ''}</span>
        <span />
      </header>

      {!type && <div className="kx-pick">
        <h3>Create</h3>
        {formats.map(([key, title, icon]) => <button type="button" key={key} onClick={() => choose(key)}><b>{icon}</b><span><strong>{title}</strong></span></button>)}
      </div>}

      {type && !details && <div className="kx-pick">
        <h3>{type === 'reel' ? 'Create a reel' : 'Create a post'}</h3>
        <button type="button" onClick={() => picker.current.click()}><b>▦</b><span><strong>Gallery</strong><small>{type === 'reel' ? 'Pick a video' : 'Pick up to 10 photos'}</small></span></button>
        <button type="button" onClick={() => setCamera(true)}><b>◉</b><span><strong>Camera</strong><small>{type === 'reel' ? 'Record up to 60 seconds' : 'Snap a photo'}</small></span></button>
      </div>}
      <input ref={picker} type="file" hidden multiple={type === 'photo'} accept={type === 'reel' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}
        onChange={e => { const list = Array.from(e.target.files || []); e.target.value = ''; if (list.length) received(list); }} />

      {details && <div className="pd">
        <div className="pd-top">
          <textarea ref={box} value={caption} maxLength={2200} onChange={e => setCaption(e.target.value)} placeholder="Add a description…" />
          <button type="button" onClick={() => setEditing(0)} aria-label="Edit media">
            {type === 'reel' ? <video src={`${previews[0]}#t=0.1`} muted playsInline /> : <img src={previews[0]} alt="" />}<small>Edit</small>
          </button>
        </div>
        {files.length > 1 && <div className="pd-chips">{previews.map((url, i) => <button type="button" key={url} onClick={() => setEditing(i)}><img src={url} alt={`Edit photo ${i + 1}`} /></button>)}</div>}
        <div className="pd-chips"><button type="button" onClick={() => add('#')}># Hashtags</button><button type="button" onClick={() => add('@')}>@ Mention</button></div>
        <div className="pd-list">
          {people.map(p => <button type="button" key={p.id} onClick={() => complete(`@${p.username}`)}>@{p.username}</button>)}
          {tags.map(t => <button type="button" key={t} onClick={() => complete(t)}>{t}</button>)}
        </div>
        {error && <p role="alert" className="kx-note">{error}</p>}
        <button type="button" className="pd-post" disabled={posting} onClick={post}>{posting ? 'Posting…' : '⇧ Post'}</button>
      </div>}

      {camera && <Camera modes={type === 'reel' ? ['Video'] : ['Photo']} onClose={() => setCamera(false)} onCapture={file => { setCamera(false); received([file]); }} />}
      {editing !== null && files[editing] && <MediaEditor key={editing} file={files[editing]}
        onCancel={() => { setEditing(null); if (!details) setFiles([]); }}
        onDone={next => { setFiles(list => list.map((f, i) => (i === editing ? next : f))); setEditing(null); setDetails(true); }}
        onStory={type === 'photo' && !details ? async next => { await publishStory({ userId: currentUser.id, file: next }); navigate('home'); } : undefined} />}
    </div>
  );
}
