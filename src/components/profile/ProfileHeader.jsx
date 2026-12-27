import { useUser } from '../../context/UserContext';
import { findOrCreateConversation } from '../../utils/supabaseMessages';
import Avatar from '../common/Avatar';
import PresenceDot from '../common/PresenceDot';

export default function ProfileHeader({ user, posts, navigate, onUpdate }) {
  const { currentUser, toggleFollow } = useUser();
  const isMe = currentUser?.id === user?.id;
  const isFollowing = currentUser?.following?.includes(user?.id);
  if (!user) return null;

  const handleFollow = async () => {
    try { await toggleFollow(user.id); onUpdate?.(); }
    catch (error) { console.error('Follow update failed:', error); }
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
        {stats.map(({ label, value }) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}
      </div>
      <div className="konnet-profile-actions">
        {isMe ? <><button type="button" onClick={() => navigate('edit-profile')} className="konnet-profile-primary">Edit profile</button><button type="button" onClick={() => navigate('settings')} className="konnet-profile-secondary">Settings</button></> : <><button type="button" onClick={handleFollow} className={`konnet-profile-primary ${isFollowing ? 'is-following' : ''}`}>{isFollowing ? 'Following' : 'Follow'}</button><button type="button" onClick={async () => { const convoId = await findOrCreateConversation(currentUser.id, user.id); navigate(`chat/${convoId}`); }} className="konnet-profile-secondary">Message</button></>}
      </div>
    </section>
  );
}
