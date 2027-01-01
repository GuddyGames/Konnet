import { useState } from 'react';
import { useUser } from '../context/UserContext';
import { savedSessions, addAccount, switchTo, forget } from '../utils/accounts';

export default function SwitchAccount({ goBack }) {
  const { currentUser } = useUser();
  const [accounts, setAccounts] = useState(savedSessions);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const pick = async id => {
    setBusy(id); setError('');
    try { await switchTo(id); }
    catch (err) { setError(err.message); setAccounts(savedSessions()); setBusy(''); }
  };

  return (
    <div className="kx-page">
      <header className="kx-bar"><button type="button" onClick={goBack} aria-label="Go back">‹</button><h1>Switch account</h1><span /></header>
      {Object.entries(accounts).map(([id, a]) => (
        <div key={id} className="kx-row">
          <button type="button" className="kx-who" disabled={Boolean(busy) || id === currentUser?.id} onClick={() => pick(id)}>
            <span className="kx-dot">{a.username[0].toUpperCase()}</span>
            <strong>{a.username}</strong>
            <small>{id === currentUser?.id ? '✓ Active' : busy === id ? 'Switching…' : ''}</small>
          </button>
          {id !== currentUser?.id && <button type="button" aria-label={'Remove ' + a.username} onClick={() => { forget(id); setAccounts(savedSessions()); }}>✕</button>}
        </div>
      ))}
      <button type="button" className="kx-row kx-who" onClick={addAccount}><span className="kx-dot">＋</span><strong>Add account</strong></button>
      {error && <p role="alert" className="kx-note">{error}</p>}
      <p className="kx-note">Accounts stay signed in on this device. Remove them on a shared phone.</p>
    </div>
  );
}
