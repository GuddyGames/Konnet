import { useCallback, useEffect, useRef, useState } from 'react';
import Avatar from '../common/Avatar';
import useRingTone from './useRingTone';
import './VideoCall.css';

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

const PATHS = {
  down: 'm6 9 6 6 6-6',
  flip: 'M4 8h3l2-2.500h6L17 8h3v11H4zM9 13a3 3 0 0 1 5-2v-1.500m1 3.500a3 3 0 0 1-5 2v1.500',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  cam: 'M3 7h12v10H3zM15 10.500l6-3v9l-6-3',
  camOff: 'M3 7h12v10H3zM15 10.500l6-3v9l-6-3M3 3l18 18',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12',
  soundOff: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6-5 6',
  mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3',
  micOff: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18',
  phone: 'M3 15c5-6 13-6 18 0l-2.500 3-3.500-2v-3c-2-.700-4-.700-6 0v3l-3.500 2z',
};

const clock = total => {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

function Stream({ stream, muted, mirrored, videoRef }) {
  const ownRef = useRef(null);
  const ref = videoRef || ownRef;
  useEffect(() => {
    const el = ref.current;
    if (!el || el.srcObject === stream) return;
    el.srcObject = stream;
    if (stream) el.play?.().catch(() => {});
  }, [stream, ref]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={mirrored ? 'vc-mirror' : ''} />;
}

/* A box the user can drag; it snaps to the nearest corner on release. */
function Floating({ className, onTap, children, label }) {
  const [corner, setCorner] = useState({ x: 'right', y: 'bottom' });
  const [drag, setDrag] = useState(null);
  const start = useRef(null);

  const down = e => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const move = e => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (Math.hypot(dx, dy) > 6) start.current.moved = true;
    if (start.current.moved) setDrag({ dx, dy });
  };
  const up = e => {
    if (!start.current) return;
    const { moved } = start.current;
    start.current = null;
    setDrag(null);
    if (!moved) { onTap?.(); return; }
    setCorner({
      x: e.clientX < window.innerWidth / 2 ? 'left' : 'right',
      y: e.clientY < window.innerHeight / 2 ? 'top' : 'bottom',
    });
  };

  return (
    <div
      role="button" tabIndex={0} aria-label={label}
      className={`${className} is-${corner.x} is-${corner.y}`}
      style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px)`, transition: 'none' } : undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => { if (e.key === 'Enter') onTap?.(); }}
    >
      {children}
    </div>
  );
}

export default function VideoCall({
  person, incoming, accepted, status, seconds, error,
  localStream, remoteStream, remoteVideoRef, remoteVideoReady,
  remoteCameraOff, remoteMuted, muted, cameraOff, soundOn, frontCamera, minimized,
  onAccept, onDecline, onEnd, onMute, onCamera, onSound, onFlip, onMinimize, onRestore, onPictureInPicture,
}) {
  const [controls, setControls] = useState(true);
  const [menu, setMenu] = useState(false);
  const [swapped, setSwapped] = useState(false);
  const [lift, setLift] = useState(0);
  const swipeStart = useRef(null);
  const name = person?.name || 'Konnet contact';
  const connected = accepted && Boolean(remoteStream);

  useRingTone(incoming ? 'incoming' : !accepted ? 'outgoing' : null);

  // Like a phone call screen: controls fade away once the call is running.
  useEffect(() => {
    if (!connected || !controls || menu) return;
    const timer = setTimeout(() => setControls(false), 4000);
    return () => clearTimeout(timer);
  }, [connected, controls, menu]);

  const tapStage = useCallback(() => {
    if (menu) { setMenu(false); return; }
    if (connected) setControls(value => !value);
  }, [connected, menu]);

  const showControls = controls || !connected;
  const line = status === 'Reconnecting…' ? status : accepted && status === 'Connected' ? clock(seconds) : status || 'Calling…';

  const remoteVisible = connected && remoteVideoReady && !remoteCameraOff;
  // Before the other person answers, your own camera fills the screen.
  const selfIsBig = !connected || swapped;

  const self = (
    <>
      <Stream stream={localStream} muted mirrored={frontCamera} />
      {cameraOff && <span className="vc-placeholder"><Icon d={PATHS.camOff} /><small>Camera off</small></span>}
    </>
  );
  const other = (
    <>
      {/* Stays mounted so sound keeps playing when the picture is hidden. */}
      <Stream stream={remoteStream} muted={!soundOn} videoRef={remoteVideoRef} />
      {!remoteVisible && (
        <span className="vc-placeholder">
          <Avatar user={person || {}} size={96} />
          <small>{remoteCameraOff ? 'Camera off' : 'Waiting for video…'}</small>
        </span>
      )}
    </>
  );

  if (incoming) {
    const swipeEnd = () => {
      if (lift > 90) onAccept();
      swipeStart.current = null;
      setLift(0);
    };
    return (
      <div className="vc vc-incoming" role="dialog" aria-modal="true" aria-label="Incoming video call">
        <header>
          <Avatar user={person || {}} size={112} />
          <h2>{name}</h2>
          <p>Konnet video call</p>
        </header>
        {error && <p role="alert" className="vc-error">{error}</p>}
        <div className="vc-answer">
          <button type="button" className="vc-round is-end" onClick={onDecline}><Icon d={PATHS.phone} /><small>Decline</small></button>
          <button
            type="button" className="vc-round is-accept" style={{ transform: `translateY(${-lift}px)` }}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); swipeStart.current = e.clientY; }}
            onPointerMove={e => { if (swipeStart.current !== null) setLift(Math.min(120, Math.max(0, swipeStart.current - e.clientY))); }}
            onPointerUp={swipeEnd}
            onPointerCancel={() => { swipeStart.current = null; setLift(0); }}
            onKeyDown={e => { if (e.key === 'Enter') onAccept(); }}
          ><Icon d={PATHS.cam} /><small>Swipe up to accept</small></button>
        </div>
      </div>
    );
  }

  // One tree for full screen and minimised, so the video elements never remount.
  return (
    <div className={minimized ? 'vc-mini-host' : `vc ${showControls ? '' : 'is-clean'}`} role="dialog" aria-label="Video call">
      {!minimized && <div className="vc-stage" onClick={tapStage} />}
      <Floating
        className={minimized ? 'vc-bubble' : selfIsBig && connected ? 'vc-pip' : connected ? 'vc-full' : 'vc-hidden'}
        onTap={minimized ? onRestore : selfIsBig ? () => setSwapped(false) : tapStage}
        label={minimized ? 'Return to call' : selfIsBig ? 'Swap videos' : 'Show or hide controls'}
      >
        {other}
        {minimized && <span className="vc-bubble-time">{line}</span>}
      </Floating>
      <Floating
        className={minimized ? 'vc-hidden' : selfIsBig ? 'vc-full' : 'vc-pip'}
        onTap={selfIsBig ? tapStage : () => setSwapped(true)}
        label={selfIsBig ? 'Show or hide controls' : 'Swap videos'}
      >
        {self}
      </Floating>

      {!minimized && <>
        <header className="vc-top">
          <button type="button" className="vc-icon" onClick={onMinimize} aria-label="Minimise call"><Icon d={PATHS.down} /></button>
          <div>
            <strong>{name}</strong>
            <span aria-live="polite">{line}</span>
          </div>
          <button type="button" className="vc-icon" onClick={onFlip} aria-label="Switch camera"><Icon d={PATHS.flip} /></button>
        </header>

        {connected && remoteMuted && <p className="vc-notice">{name} muted their microphone</p>}
        {error && <p role="alert" className="vc-error">{error}</p>}

        {menu && (
          <div className="vc-menu">
            <button type="button" onClick={() => { setMenu(false); onMinimize(); }}>Send message</button>
            <button type="button" onClick={() => { setMenu(false); onPictureInPicture(); }}>Picture in picture</button>
          </div>
        )}
        <nav className="vc-bar" aria-label="Call controls">
          <button type="button" onClick={() => setMenu(value => !value)} aria-label="More options" aria-expanded={menu}><Icon d={PATHS.more} /></button>
          <button type="button" onClick={onCamera} className={cameraOff ? 'is-on' : ''} aria-pressed={cameraOff} aria-label="Turn camera off"><Icon d={cameraOff ? PATHS.camOff : PATHS.cam} /></button>
          <button type="button" onClick={onSound} className={!soundOn ? 'is-on' : ''} aria-pressed={!soundOn} aria-label="Silence their audio"><Icon d={soundOn ? PATHS.sound : PATHS.soundOff} /></button>
          <button type="button" onClick={onMute} className={muted ? 'is-on' : ''} aria-pressed={muted} aria-label="Mute microphone"><Icon d={muted ? PATHS.micOff : PATHS.mic} /></button>
          <button type="button" onClick={onEnd} className="is-end" aria-label="End call"><Icon d={PATHS.phone} /></button>
        </nav>
      </>}
    </div>
  );
}
