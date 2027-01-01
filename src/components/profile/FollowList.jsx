import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../context/UserContext';
import Avatar from '../common/Avatar';

export default function FollowList({ user, start, navigate, onClose }) {
  const { currentUser, toggleFollow } = useUser();
  const [tab, setTab] = useState(start);
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const ids = (tab === 'Followers' ? user.followers : user.following) || [];

  useEffect(() => {
    let active = true;
    setPeople(null);
    supabase.from('profiles').select('id,username,display_name,avatar_url').in('id', ids)
      .then(({ data, error: failed }) => { if (!active) return; setPeople(data || []); setError(failed ? 'Could not load this list.' : ''); });
    return () => { active = false; };
  }, [tab, user.id]);

  const follow = async id => {
    setError('');
    try { await toggleFollow(id); } catch { setError('Open their profile to send a follow request.'); }
  };

  return createPortal(
    <div className="kx-page kx-over">
      <header className="kx-bar"><button type="button" onClick={onClose} aria-label="Back">‹</button><h1>{user.username}</h1><span /></header>
      <nav className="kx-tabs">{['Following', 'Followers'].map(name => <button type="button" key={name} className={tab === name ? 'is-on' : ''} onClick={() => setTab(name)}>{name} {(name === 'Followers' ? user.followers : user.following)?.length || 0}</button>)}</nav>
      {error && <p role="alert" className="kx-note">{error}</p>}
      {!people ? <p className="kx-note">Loading…</p> : !people.length ? <p className="kx-note">Nobody here yet.</p> : people.map(p => (
        <div key={p.id} className="kx-row">
          <button type="button" className="kx-who" onClick={() => { onClose(); navigate(`profile/${p.username}`); }}>
            <Avatar user={{ ...p, name: p.display_name, avatarImage: p.avatar_url }} size={50} />
            <span><strong>{p.display_name || p.username}</strong><br /><small>@{p.username}</small></span>
          </button>
          {p.id !== currentUser.id && <button type="button" className={currentUser.following?.includes(p.id) ? 'kx-btn' : 'kx-btn is-on'} onClick={() => follow(p.id)}>{currentUser.following?.includes(p.id) ? 'Following' : 'Follow'}</button>}
        </div>
      ))}
    </div>, document.body);
}
