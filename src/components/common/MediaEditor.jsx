import { useEffect, useRef, useState } from 'react';

const ASPECTS = [['Original', 0], ['1:1', 1], ['4:5', 0.8], ['9:16', 0.5625], ['16:9', 1.7778]];
const FILTERS = { Normal: null, Bright: [1.15, 1, 1], Vivid: [1, 1.1, 1.4], Soft: [1.08, 0.9, 0.9], Mono: [1, 1.05, 0] };
const START = { aspect: 0, zoom: 1, x: 0, y: 0, turn: 0, filter: 'Normal', text: '', textY: 0.85, color: '#ffffff', from: 0, to: 0, mute: false };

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

async function exportVideo(video, o) {
  const type = ['video/mp4', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot save edited videos. Use the original instead.');
  const canvas = document.createElement('canvas');
  video.pause();
  await new Promise(done => { video.onseeked = done; video.currentTime = o.from || 0.001; });
  draw(canvas, video, o, 720);
  const stream = canvas.captureStream(30);
  let audio;
  if (!o.mute) {
    audio = new AudioContext();
    const out = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(out);
    out.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    await audio.resume();
  }
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: type });
  recorder.ondataavailable = e => chunks.push(e.data);
  const stopped = new Promise(done => { recorder.onstop = done; });
  video.muted = o.mute;
  await video.play();
  recorder.start();
  await new Promise(done => {
    const frame = () => {
      draw(canvas, video, o, 720);
      if (video.ended || video.currentTime >= o.to) done(); else requestAnimationFrame(frame);
    };
    frame();
  });
  recorder.stop(); video.pause(); await stopped; audio?.close();
  return new File(chunks, `edit.${type.split('/')[1]}`, { type });
}

export default function MediaEditor({ file, onDone, onCancel, startAspect = 0 }) {
  const isVideo = file.type.startsWith('video/');
  const [o, setO] = useState({ ...START, aspect: startAspect });
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [source, setSource] = useState(null);
  const canvasRef = useRef(null), drag = useRef(null);
  const set = patch => setO(value => ({ ...value, ...patch }));

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(isVideo ? 'video' : 'img');
    if (isVideo) {
      el.playsInline = true; el.muted = true; el.preload = 'auto';
      el.onloadeddata = () => { setSource(el); setDuration(el.duration); set({ to: el.duration }); el.currentTime = 0.001; };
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

  const apply = async () => {
    // An untouched video keeps its original quality.
    if (isVideo && JSON.stringify({ ...o, to: 0 }) === JSON.stringify({ ...START, aspect: startAspect }) && o.to === duration) { onCancel(); return; }
    setBusy(true); setError('');
    try {
      if (isVideo) onDone(await exportVideo(source, o));
      else {
        const canvas = document.createElement('canvas');
        draw(canvas, source, o, 1440);
        const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
        onDone(new File([blob], 'edit.jpg', { type: 'image/jpeg' }));
      }
    } catch (err) { setError(err.message); setBusy(false); }
  };

  const slider = (label, value, min, max, onChange) => (
    <label className="me-row">{label}<input type="range" min={min} max={max} step="0.01" value={value} onChange={e => onChange(Number(e.target.value))} /></label>
  );
  const chips = (items, active, onPick) => <div className="me-chips">{items.map(([label, value]) => <button type="button" key={label} className={active === value ? 'is-on' : ''} onClick={() => onPick(value)}>{label}</button>)}</div>;

  return (
    <div className="me">
      <header><button type="button" onClick={onCancel}>Cancel</button><button type="button" onClick={apply} disabled={busy || !source}>{busy ? 'Saving…' : 'Done'}</button></header>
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
      <div className="me-tools">
        {error && <p role="alert">{error}</p>}
        <small>Drag the picture to reposition it.{isVideo && ' Saving a video takes as long as the clip plays; keep this screen open.'}</small>
        {chips(ASPECTS, o.aspect, aspect => set({ aspect }))}
        {chips(Object.keys(FILTERS).map(k => [k, k]), o.filter, filter => set({ filter }))}
        {slider('Zoom', o.zoom, 1, 3, zoom => set({ zoom }))}
        <button type="button" onClick={() => set({ turn: (o.turn + 1) % 4 })}>Rotate ↻</button>
        <div className="me-row"><input value={o.text} maxLength={60} placeholder="Add text on top" onChange={e => set({ text: e.target.value })} /><input type="color" aria-label="Text colour" value={o.color} onChange={e => set({ color: e.target.value })} /></div>
        {o.text && slider('Text height', o.textY, 0.1, 0.95, textY => set({ textY }))}
        {isVideo && <>
          {slider('Start', o.from, 0, duration, from => { const v = Math.min(from, o.to - 0.5); set({ from: v }); source.currentTime = v; })}
          {slider('End', o.to, 0, duration, to => { const v = Math.max(to, o.from + 0.5); set({ to: v }); source.currentTime = v; })}
          <label className="me-row"><input type="checkbox" checked={o.mute} onChange={e => set({ mute: e.target.checked })} />Remove sound</label>
        </>}
      </div>
    </div>
  );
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
