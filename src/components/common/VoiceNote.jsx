import { useEffect, useRef, useState } from 'react';

const STORE = 'konnet-voice';
const key = path => `${window.location.origin}/__voice/${encodeURIComponent(path)}`;
export const cacheVoice = async (path, blob) => { try { await (await caches.open(STORE)).put(key(path), new Response(blob)); } catch {} };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Loads once, then plays from the phone's cache.
export default function VoiceNote({ path, url, isMe, local }) {
  const [src, setSrc] = useState(local || '');
  const [percent, setPercent] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [bars, setBars] = useState(() => Array(32).fill(0.25));
  const [length, setLength] = useState(0);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const audio = useRef(null);

  useEffect(() => {
    let active = true, made = '';
    const use = async blob => {
      if (!active) return;
      made = URL.createObjectURL(blob); setSrc(made);
      // Draw the waveform from the real sound; this also gives the length.
      try {
        const context = new AudioContext();
        const sound = await context.decodeAudioData(await blob.arrayBuffer());
        context.close();
        const data = sound.getChannelData(0), size = Math.max(1, Math.floor(data.length / 32));
        const peaks = Array.from({ length: 32 }, (_, i) => data.subarray(i * size, (i + 1) * size).reduce((m, v) => Math.max(m, Math.abs(v)), 0));
        const top = Math.max(...peaks) || 1;
        if (active) { setBars(peaks.map(p => Math.max(0.12, p / top))); setLength(sound.duration); }
      } catch {}
    };
    (async () => {
      setFailed(false);
      try {
        if (local) { await use(await (await fetch(local)).blob()); return; }
        const saved = await window.caches?.open(STORE).then(c => c.match(key(path))).catch(() => null);
        if (saved) { await use(await saved.blob()); return; }
        if (!url) return;
        const response = await fetch(url);
        if (!response.ok) throw new Error('download failed');
        const total = Number(response.headers.get('content-length')) || 0;
        const reader = response.body.getReader(), parts = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value); got += value.length;
          if (active && total) setPercent(Math.round((got / total) * 100));
        }
        const blob = new Blob(parts, { type: response.headers.get('content-type') || 'audio/webm' });
        cacheVoice(path, blob);
        await use(blob);
      } catch { if (active) setFailed(true); }
    })();
    return () => { active = false; if (made) URL.revokeObjectURL(made); };
  }, [path, url, local, attempt]);

  const toggle = () => {
    const a = audio.current;
    if (failed) { setAttempt(n => n + 1); return; }
    if (!src) return;
    if (!a.paused) { a.pause(); return; }
    document.querySelectorAll('audio.vn-audio').forEach(other => other.pause());
    a.playbackRate = rate; a.play().catch(() => setFailed(true));
  };
  const progress = length ? at / length : 0;

  return (
    <div className={isMe ? 'vn is-me' : 'vn'}>
      <audio ref={audio} className="vn-audio" src={src || undefined} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={e => setAt(e.currentTarget.currentTime)} onEnded={() => setAt(0)} />
      <button type="button" className="vn-play" onClick={toggle} aria-label={failed ? 'Retry download' : playing ? 'Pause' : 'Play'}>
        {failed ? '↻' : !src ? <small>{percent ? `${percent}%` : '↓'}</small> : playing ? '❚❚' : '▶'}
      </button>
      <div className="vn-body">
        <div className="vn-wave" role="slider" aria-label="Seek" aria-valuenow={Math.round(progress * 100)}
          onClick={e => { const box = e.currentTarget.getBoundingClientRect(); if (length) { audio.current.currentTime = ((e.clientX - box.left) / box.width) * length; setAt(audio.current.currentTime); } }}>
          {bars.map((h, i) => <i key={i} style={{ height: `${h * 100}%` }} className={i / 32 < progress ? 'is-on' : ''} />)}
        </div>
        <small>{clock(playing || at ? at : length)}</small>
      </div>
      <button type="button" className="vn-rate" onClick={() => { const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; setRate(next); audio.current.playbackRate = next; }}>{rate}×</button>
    </div>
  );
}
