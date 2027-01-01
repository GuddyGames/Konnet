import FollowList from './FollowList';
import { useEffect, useState } from 'react';
import { useUser } from '../../context/UserContext';
import { getFollowRequestState, sendFollowRequest, cancelFollowRequest } from '../../utils/supabaseFollowRequests';
import { findOrCreateConversation } from '../../utils/supabaseMessages';
import Avatar from '../common/Avatar';
import PresenceDot from '../common/PresenceDot';

export default function ProfileHeader({ user, posts, navigate, onUpdate }) {
  const { currentUser, toggleFollow } = useUser();
  const [request, setRequest] = useState(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const isMe = currentUser?.id === user?.id;
  const [list, setList] = useState(null);
  const isFollowing = currentUser?.following?.includes(user?.id);
  useEffect(() => {
    let active = true;
    if (currentUser?.id && user?.id && currentUser.id !== user.id && user.isPrivate && !isFollowing) {
      getFollowRequestState(currentUser.id, user.id).then(value => { if (active) setRequest(value); }).catch(error => console.error('Could not load follow request:', error));
    } else setRequest(null);
    return () => { active = false; };
  }, [currentUser?.id, user?.id, user?.isPrivate, isFollowing]);
  if (!user) return null;

  const handleFollow = async () => {
    if (requestBusy) return;
    setRequestBusy(true);
    try {
      if (user.isPrivate && !isFollowing) {
        if (request?.id) { await cancelFollowRequest(request.id); setRequest(null); }
        else { const created = await sendFollowRequest(currentUser.id, user.id); setRequest({ ...created, status: 'pending' }); }
      } else await toggleFollow(user.id);
      onUpdate?.();
    } catch (error) { console.error('Follow update failed:', error); }
    finally { setRequestBusy(false); }
  };
  const shareProfile = async () => {
    const url = `${window.location.origin}?profile=${user.username}`;
    try {
      if (navigator.share) await navigator.share({ title: `${user.username} on Konnet`, url });
      else { await navigator.clipboard.writeText(url); alert('Profile link copied!'); }
    } catch (error) { console.error('Profile share failed:', error); }
  };
  const stats = [{ label: 'Posts', value: posts?.length || 0 }, { label: 'Followers', value: user.followers?.length || 0 }, { label: 'Following', value: user.following?.length || 0 }];

  return (
    <section className="konnet-profile-hero">
      <div className="konnet-profile-avatar"><div className="relative"><Avatar user={user} size={104} /><PresenceDot userId={user.id} /></div></div>
      <h1 className="konnet-profile-name">{user.name || user.username}</h1>
      <p className="konnet-profile-subtitle">{user.profession || user.occupation || (user.username ? '@' + user.username : 'Konnet member')}</p>
      {user.bio && <p className="konnet-profile-bio">{user.bio}</p>}
      {user.location && <div className="konnet-profile-meta"><span>⌖ {user.location}</span></div>}
      <div className="konnet-profile-stats">
        {stats.map(({ label, value }) => <button type="button" key={label} onClick={() => label !== 'Posts' && setList(label)}><strong>{value.toLocaleString()}</strong><span>{label}</span></button>)}
        {list && <FollowList user={user} start={list} navigate={navigate} onClose={() => setList(null)} />}
      </div>
      <div className="konnet-profile-actions">
        {isMe ? <><button type="button" onClick={() => navigate('edit-profile')} className="konnet-profile-primary">Edit profile</button><button type="button" onClick={() => navigate('settings')} className="konnet-profile-secondary">Settings</button></> : <><button type="button" onClick={handleFollow} disabled={requestBusy} className={`konnet-profile-primary ${isFollowing || request?.status === 'pending' ? 'is-following' : ''}`}>{isFollowing ? 'Following' : user.isPrivate ? (request?.status === 'pending' ? 'Requested' : 'Request to follow') : 'Follow'}</button><button type="button" onClick={async () => { const convoId = await findOrCreateConversation(currentUser.id, user.id); navigate(`chat/${convoId}`); }} className="konnet-profile-secondary">Message</button></>}
      </div>
    </section>
  );
}
