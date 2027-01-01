import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function Camera({ modes = ['Photo', 'Video'], onCapture, onClose }) {
  const [stream, setStream] = useState(null);
  const [facing, setFacing] = useState('user');
  const [mode, setMode] = useState(modes[0]);
  const [seconds, setSeconds] = useState(null);
  const [error, setError] = useState('');
  const video = useRef(null), recorder = useRef(null), live = useRef(null), alive = useRef(true);
  const stop = () => live.current?.getTracks().forEach(t => t.stop());

  // The browser shows its own permission question the first time.
  const open = async (side = facing) => {
    setError(''); stop();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: side, width: { ideal: 1280 } }, audio: modes.includes('Video') });
      if (!alive.current) { next.getTracks().forEach(t => t.stop()); return; }
      live.current = next; setStream(next);
    } catch (err) {
      setStream(null);
      setError(err.name === 'NotAllowedError' ? 'Camera is blocked. Tap the icon beside the web address, open Permissions, and allow Camera and Microphone.' : 'The camera could not be opened on this device.');
    }
  };
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; if (recorder.current) recorder.current.onstop = null; stop(); };
  }, []);
  useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);
  useEffect(() => {
    if (seconds === null) return undefined;
    if (seconds >= 60) { recorder.current?.stop(); return undefined; }
    const timer = setTimeout(() => setSeconds(seconds + 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const shoot = () => {
    if (mode === 'Photo') {
      const c = document.createElement('canvas');
      c.width = video.current.videoWidth; c.height = video.current.videoHeight;
      const ctx = c.getContext('2d');
      if (facing === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
      ctx.drawImage(video.current, 0, 0);
      c.toBlob(b => onCapture(new File([b], 'camera.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9);
      return;
    }
    if (seconds !== null) { recorder.current.stop(); return; }
    const type = ['video/mp4', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t));
    if (!type) { setError('This browser cannot record video.'); return; }
    const chunks = [];
    const r = new MediaRecorder(stream, { mimeType: type });
    r.ondataavailable = e => chunks.push(e.data);
    r.onstop = () => { setSeconds(null); onCapture(new File(chunks, `camera.${type.split('/')[1]}`, { type })); };
    recorder.current = r; r.start(); setSeconds(0);
  };

  return createPortal(
    <div className="cam">
      {stream ? <video ref={video} autoPlay muted playsInline className={facing === 'user' ? 'vc-mirror' : ''} style={facing === 'user' ? { transform: 'scaleX(-1)' } : undefined} />
        : <div className="cam-ask"><h3>Allow camera</h3><p>Konnet needs your camera and microphone to take photos and videos.</p><button type="button" onClick={() => open()}>Allow camera</button>{error && <p role="alert">{error}</p>}</div>}
      <button type="button" className="cam-close" onClick={onClose} aria-label="Close camera">✕</button>
      {stream && <>
        {seconds !== null && <span className="cam-time">● 0:{String(seconds).padStart(2, '0')}</span>}
        <button type="button" className="cam-flip" disabled={seconds !== null} aria-label="Switch camera" onClick={() => { const side = facing === 'user' ? 'environment' : 'user'; setFacing(side); open(side); }}>⟲</button>
        <div className="cam-bottom">
          <button type="button" aria-label={seconds !== null ? 'Stop recording' : 'Capture'} onClick={shoot} className={`cam-shutter ${mode === 'Video' ? 'is-video' : ''} ${seconds !== null ? 'is-on' : ''}`} />
          <div>{modes.map(m => <button type="button" key={m} disabled={seconds !== null} className={m === mode ? 'is-on' : ''} onClick={() => setMode(m)}>{m}</button>)}</div>
        </div>
      </>}
    </div>, document.body);
}
