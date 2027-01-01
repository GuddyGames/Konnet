import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const ASPECTS = [['Original', 0], ['1:1', 1], ['4:5', 0.8], ['9:16', 0.5625], ['16:9', 1.7778]];
const FILTERS = { Normal: null, Bright: [1.15, 1, 1], Vivid: [1, 1.1, 1.4], Soft: [1.08, 0.9, 0.9], Mono: [1, 1.05, 0] };
const START = { aspect: 0, zoom: 1, x: 0, y: 0, turn: 0, filter: 'Normal', text: '', textY: 0.85, color: '#ffffff', from: 0, to: 0, mute: false, music: null };

// One drawing routine for the preview and the saved file, so they always match.
function draw(canvas, source, o, width) {
  const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
  if (!sw) return;
  const side = o.turn % 2 === 1;
  const rw = side ? sh : sw, rh = side ? sw : sh;
  const ratio = o.aspect || rw / rh;
  const w = Math.round(Math.min(width, Math.max(rw, 320)) / 2) * 2, h = Math.round(w / ratio / 2) * 2;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const scale = Math.max(w / rw, h / rh) * o.zoom;
  ctx.save();
  ctx.translate(w / 2 + o.x * (rw * scale - w) / 2, h / 2 + o.y * (rh * scale - h) / 2);
  ctx.rotate(o.turn * Math.PI / 2);
  ctx.drawImage(source, -sw * scale / 2, -sh * scale / 2, sw * scale, sh * scale);
  ctx.restore();
  const f = FILTERS[o.filter];
  if (f) {
    const [light, contrast, colour] = f;
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const grey = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      for (let c = 0; c < 3; c += 1) d[i + c] = ((grey + (d[i + c] - grey) * colour) * light - 128) * contrast + 128;
    }
    ctx.putImageData(img, 0, 0);
  }
  if (o.text) {
    ctx.font = `bold ${Math.round(w / 14)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.fillStyle = o.color; ctx.shadowColor = '#000a'; ctx.shadowBlur = 10;
    ctx.fillText(o.text, w / 2, h * o.textY, w * 0.92);
    ctx.shadowBlur = 0;
  }
}

async function exportVideo(video, o, song) {
  const type = ['video/mp4', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot save edited videos. Use the original instead.');
  const canvas = document.createElement('canvas');
  video.pause();
  await new Promise(done => { video.onseeked = done; video.currentTime = o.from || 0.001; });
  draw(canvas, video, o, 720);
  const stream = canvas.captureStream(30);
  let audio;
  if (!o.mute || song) {
    audio = new AudioContext();
    const out = audio.createMediaStreamDestination();
    if (!o.mute) audio.createMediaElementSource(video).connect(out);
    if (song) { song.currentTime = 0; audio.createMediaElementSource(song).connect(out); }
    out.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    await audio.resume();
  }
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: type });
  recorder.ondataavailable = e => chunks.push(e.data);
  const stopped = new Promise(done => { recorder.onstop = done; });
  video.muted = o.mute;
  await video.play();
  await song?.play();
  recorder.start();
  await new Promise(done => {
    const frame = () => {
      draw(canvas, video, o, 720);
      if (video.ended || video.currentTime >= o.to) done(); else requestAnimationFrame(frame);
    };
    frame();
  });
  recorder.stop(); video.pause(); song?.pause(); await stopped; audio?.close();
  return new File(chunks, `edit.${type.split('/')[1]}`, { type });
}

export default function MediaEditor({ file, onDone, onCancel, startAspect = 0, title, onPost, onStory }) {
  const isVideo = file.type.startsWith('video/');
  const [o, setO] = useState({ ...START, aspect: startAspect });
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [source, setSource] = useState(null);
  const [panel, setPanel] = useState('');
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [thumbs, setThumbs] = useState([]);
  const canvasRef = useRef(null), drag = useRef(null);
  const set = patch => setO(value => ({ ...value, ...patch }));

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(isVideo ? 'video' : 'img');
    if (isVideo) {
      el.playsInline = true; el.muted = true; el.preload = 'auto';
      el.onloadeddata = async () => {
        el.onloadeddata = null;
        // Camera recordings have no length until the browser has seeked to the end.
        if (!Number.isFinite(el.duration)) {
          await new Promise(done => { el.onseeked = done; el.currentTime = 1e7; });
        }
        // Make the timeline pictures before the editor starts using the video.
        const small = document.createElement('canvas'); small.width = 60; small.height = 80;
        const shots = [];
        for (let i = 0; i < 8 && Number.isFinite(el.duration); i += 1) {
          await new Promise(done => { el.onseeked = done; el.currentTime = (el.duration * i) / 8 + 0.001; });
          small.getContext('2d').drawImage(el, 0, 0, 60, 80);
          shots.push(small.toDataURL('image/jpeg', 0.5));
        }
        el.onseeked = null;
        setThumbs(shots); setSource(el); setDuration(el.duration); set({ to: el.duration }); el.currentTime = 0.001;
      };
    } else el.onload = () => setSource(el);
    el.onerror = () => setError('This file could not be opened.');
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, isVideo]);

  useEffect(() => {
    if (!source || busy) return undefined;
    const paint = () => draw(canvasRef.current, source, o, 720);
    paint();
    if (!isVideo) return undefined;
    source.onseeked = paint;
    return () => { source.onseeked = null; };
  }, [source, o, busy, isVideo]);

  useEffect(() => {
    if (!playing || !source || busy) return undefined;
    let frame;
    source.muted = o.mute;
    if (source.currentTime < o.from || source.currentTime >= o.to - 0.05) source.currentTime = o.from;
    source.play().catch(() => setPlaying(false));
    const tick = () => {
      draw(canvasRef.current, source, o, 480);
      setNow(source.currentTime);
      if (source.ended || source.currentTime >= o.to) setPlaying(false); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); source.pause(); };
  }, [playing, source, o, busy]);

  const [song, setSong] = useState(null);
  useEffect(() => {
    if (!o.music) return undefined;
    const url = URL.createObjectURL(o.music);
    const el = new Audio(url); el.loop = true; setSong(el);
    return () => { el.pause(); URL.revokeObjectURL(url); };
  }, [o.music]);
  useEffect(() => {
    if (!song || busy) return undefined;
    if (playing) { song.currentTime = 0; song.play().catch(() => {}); }
    return () => song.pause();
  }, [playing, song, busy]);

  const apply = async (handler = onDone) => {
    setPlaying(false); setBusy(true); setError('');
    try {
      if (isVideo) {
        const untouched = JSON.stringify({ ...o, to: 0 }) === JSON.stringify({ ...START, aspect: startAspect }) && o.to === duration && !o.music;
        await handler(untouched ? file : await exportVideo(source, o, song));
      } else {
        const canvas = document.createElement('canvas');
        draw(canvas, source, o, 1440);
        const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
        await handler(new File([blob], 'edit.jpg', { type: 'image/jpeg' }));
      }
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  const slider = (label, value, min, max, onChange) => (
    <label className="me-row">{label}<input type="range" min={min} max={max} step="0.01" value={value} onChange={e => onChange(Number(e.target.value))} /></label>
  );
  const chips = (items, active, onPick) => <div className="me-chips">{items.map(([label, value]) => <button type="button" key={label} className={active === value ? 'is-on' : ''} onClick={() => onPick(value)}>{label}</button>)}</div>;
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const seek = t => { setPlaying(false); source.currentTime = t; setNow(t); };
  const tools = [['text', 'Aa', 'Text'], ['filter', '◐', 'Filters'], ['crop', '⛶', 'Crop'], ['rotate', '↻', 'Rotate'], ...(isVideo ? [['sound', o.mute ? '🔇' : '🔊', o.mute ? 'Muted' : 'Sound']] : [])];
  const use = id => {
    if (id === 'rotate') set({ turn: (o.turn + 1) % 4 });
    else if (id === 'sound') set({ mute: !o.mute });
    else setPanel(value => value === id ? '' : id);
  };

  return createPortal(
    <div className={isVideo ? 'me is-video' : 'me is-photo'}>
      <header>
        <button type="button" onClick={onCancel} aria-label="Close editor">{isVideo ? '✕' : '‹'}</button>
        <strong>{title || ''}</strong>
        {isVideo ? <button type="button" className="me-done" onClick={() => apply(onPost || onDone)} disabled={busy || !source}>{busy ? 'Posting…' : 'Post'}</button> : <span />}
      </header>
      <div className="me-stage">
        <canvas
          ref={canvasRef}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { px: e.clientX, py: e.clientY, x: o.x, y: o.y }; }}
          onPointerMove={e => {
            const d = drag.current; if (!d) return;
            const clamp = v => Math.max(-1, Math.min(1, v));
            set({ x: clamp(d.x + (e.clientX - d.px) / 120), y: clamp(d.y + (e.clientY - d.py) / 120) });
          }}
          onPointerUp={() => { drag.current = null; }}
        />
        {!isVideo && <div className="me-tools-bar">{tools.map(([id, icon, label]) => <button type="button" key={id} className={panel === id ? 'is-on' : ''} onClick={() => use(id)}><b>{icon}</b><small>{label}</small></button>)}</div>}
      </div>
      {error && <p role="alert">{error}</p>}
      {isVideo && <>
        <div className="me-transport">
          <button type="button" onClick={() => setPlaying(v => !v)} disabled={!source || busy} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
          <span>{clock(now)} / {clock(duration)}</span>
          <span>Clip {clock(o.to - o.from)}</span>
        </div>
        <div className="me-ruler">{[0, 0.25, 0.5, 0.75, 1].map(n => <span key={n}>{clock(duration * n)}</span>)}</div>
        <button type="button" className="me-track" onClick={() => set({ mute: !o.mute })}>{o.mute ? '🔇 Clip muted' : '🔊 Mute clip'}</button>
        <div className="me-timeline">
          {thumbs.map((src, i) => <img key={i} src={src} alt="" />)}
          {duration > 0 && <>
            <i className="me-cut" style={{ left: 0, width: `${(o.from / duration) * 100}%` }} />
            <i className="me-cut" style={{ right: 0, width: `${(1 - o.to / duration) * 100}%` }} />
            <i className="me-head" style={{ left: `${(now / duration) * 100}%` }} />
            <input type="range" aria-label="Trim start" min="0" max={duration} step="0.05" value={o.from} onChange={e => { const v = Math.min(Number(e.target.value), o.to - 0.5); set({ from: v }); seek(v); }} />
            <input type="range" aria-label="Trim end" min="0" max={duration} step="0.05" value={o.to} onChange={e => { const v = Math.max(Number(e.target.value), o.from + 0.5); set({ to: v }); seek(v); }} />
          </>}
        </div>
        <label className="me-track">{o.music ? `♫ ${o.music.name}` : '+ Add audio'}<input type="file" accept="audio/*" hidden onChange={e => set({ music: e.target.files?.[0] || null })} /></label>
        <button type="button" className="me-track" onClick={() => setPanel('text')}>{o.text ? `T ${o.text}` : '+ Add text'}</button>
      </>}
      {panel && <div className="me-panel">
        {panel === 'filter' && chips(Object.keys(FILTERS).map(k => [k, k]), o.filter, filter => set({ filter }))}
        {panel === 'crop' && <>{chips(ASPECTS, o.aspect, aspect => set({ aspect }))}{slider('Zoom', o.zoom, 1, 3, zoom => set({ zoom }))}</>}
        {panel === 'text' && <>
          <div className="me-row"><input value={o.text} maxLength={60} placeholder="Type your text" onChange={e => set({ text: e.target.value })} /><input type="color" aria-label="Text colour" value={o.color} onChange={e => set({ color: e.target.value })} /></div>
          {slider('Height', o.textY, 0.1, 0.95, textY => set({ textY }))}
        </>}
      </div>}
      {isVideo
        ? <nav className="me-tools-bar">{tools.map(([id, icon, label]) => <button type="button" key={id} className={panel === id ? 'is-on' : ''} onClick={() => use(id)}><b>{icon}</b><small>{label}</small></button>)}</nav>
        : <footer className="me-actions">
            {onStory && <button type="button" disabled={busy || !source} onClick={() => apply(onStory)}>◎ Your Story</button>}
            {!title && <button type="button" className="is-next" disabled={busy || !source} onClick={() => apply(onDone)}>Next</button>}
          </footer>}
    </div>, document.body);
}

// A text-only post is saved as a picture card.
export async function makeTextCard(text, background) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background; ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 64px sans-serif';
  const lines = [];
  text.trim().split('\n').forEach(paragraph => {
    let line = '';
    for (let word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > 920 && line) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  });
  lines.forEach((line, i) => ctx.fillText(line, 540, 700 + (i - (lines.length - 1) / 2) * 84, 960));
  const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.9));
  return new File([blob], 'text.jpg', { type: 'image/jpeg' });
}
