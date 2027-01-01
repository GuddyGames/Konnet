import Avatar from '../common/Avatar';
import useRingTone from './useRingTone';
import './VideoCall.css';

const Icon = ({ d }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const PHONE = 'M3 15c5-6 13-6 18 0l-2.500 3-3.500-2v-3c-2-.700-4-.700-6 0v3l-3.500 2z';
const ANSWER = 'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2';
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function AudioCall({ person, incoming, accepted, status, seconds, error, muted, soundOn, remoteMuted, minimized, onAccept, onDecline, onEnd, onMute, onSound, onMinimize, onRestore }) {
  useRingTone(incoming ? 'incoming' : !accepted ? 'outgoing' : null);
  const name = person?.name || 'Konnet contact';
  const line = accepted && status === 'Connected' ? clock(seconds) : status || 'Calling…';

  if (minimized) {
    return (
      <div className="vc-pill" role="status">
        <button type="button" onClick={onRestore}>{name} · {line}</button>
        <button type="button" className="is-end" onClick={onEnd} aria-label="End call"><Icon d={PHONE} /></button>
      </div>
    );
  }
  const button = (label, d, onClick, on) => (
    <button type="button" className={on ? 'is-on' : ''} onClick={onClick} aria-label={label} aria-pressed={on}><Icon d={d} /><small>{label}</small></button>
  );
  return (
    <div className="vc vc-incoming" role="dialog" aria-modal="true" aria-label="Voice call">
      <header>
        {!incoming && <button type="button" className="vc-icon vc-back" onClick={onMinimize} aria-label="Minimise call"><Icon d="m6 9 6 6 6-6" /></button>}
        <Avatar user={person || {}} size={128} />
        <h2>{name}</h2>
        <p aria-live="polite">{incoming ? 'Konnet voice call' : line}</p>
        {remoteMuted && <p>Their microphone is muted</p>}
        {error && <p role="alert">{error}</p>}
      </header>
      {incoming ? (
        <div className="vc-answer">
          <button type="button" className="vc-round is-end" onClick={onDecline}><Icon d={PHONE} /><small>Decline</small></button>
          <button type="button" className="vc-round is-accept" onClick={onAccept}><Icon d={ANSWER} /><small>Accept</small></button>
        </div>
      ) : (
        <nav className="vc-grid">
          {button('Message', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z', onMinimize)}
          {button(soundOn ? 'Sound on' : 'Sound off', soundOn ? 'M4 9h4l5-4v14l-5-4H4zM16.500 8.500a5 5 0 0 1 0 7' : 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6-5 6', onSound, !soundOn)}
          {button(muted ? 'Unmute' : 'Mute', 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3' + (muted ? 'M3 3l18 18' : ''), onMute, muted)}
          <button type="button" className="is-end" onClick={onEnd}><Icon d={PHONE} /><small>End</small></button>
        </nav>
      )}
    </div>
  );
}
