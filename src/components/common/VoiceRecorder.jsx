import { useEffect, useRef, useState } from 'react';

// Hold to record, release to send, slide left to cancel, slide up to lock.
export default function VoiceRecorder({ disabled, onSend, onError }) {
  const [state, setState] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef(null), start = useRef(null), keep = useRef(false), wanted = useRef(false);

  useEffect(() => {
    if (state === 'idle') return undefined;
    const timer = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state === 'idle']);
  useEffect(() => () => { keep.current = false; wanted.current = false; if (recorder.current?.state === 'recording') recorder.current.stop(); }, []);

  const finish = send => {
    wanted.current = false; keep.current = send;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    setState('idle');
  };
  const begin = async () => {
    wanted.current = true; setSeconds(0); setState('holding');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      // Released before the microphone was ready.
      if (!wanted.current) { stream.getTracks().forEach(t => t.stop()); return; }
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
      // A low bitrate keeps files small, so they send and download quickly.
      const r = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 24000 });
      const parts = [], began = Date.now();
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (!keep.current || Date.now() - began < 700) return;
        const mime = (r.mimeType || 'audio/webm').split(';')[0];
        onSend(new File(parts, `voice-note-${Date.now()}.${mime === 'audio/mp4' ? 'm4a' : 'webm'}`, { type: mime }));
      };
      recorder.current = r; r.start(); navigator.vibrate?.(30);
    } catch { setState('idle'); onError('Allow microphone access to record voice notes.'); }
  };

  return (
    <>
      {state !== 'idle' && <div className="vr-bar">
        {state === 'locked' && <button type="button" onClick={() => finish(false)} aria-label="Delete recording">🗑</button>}
        <span className="vr-time">● {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
        <span className="vr-hint">{state === 'locked' ? 'Recording…' : '‹ Slide to cancel · ↑ lock'}</span>
        {state === 'locked' && <button type="button" className="vr-send" onClick={() => finish(true)} aria-label="Send voice note">➤</button>}
      </div>}
      <button type="button" disabled={disabled} className={state === 'holding' ? 'vr-mic is-on' : 'vr-mic'} aria-label="Hold to record a voice note"
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, y: e.clientY }; begin(); }}
        onPointerMove={e => {
          if (state !== 'holding') return;
          if (e.clientX - start.current.x < -90) finish(false);
          else if (e.clientY - start.current.y < -70) setState('locked');
        }}
        onPointerUp={() => { if (state === 'holding') finish(true); }}
        onPointerCancel={() => { if (state === 'holding') finish(false); }}>🎤</button>
    </>
  );
}
