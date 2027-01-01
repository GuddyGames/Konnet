import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useUser } from '../../context/UserContext';
import Avatar from '../common/Avatar';
import StoryViewer from './StoryViewer';

export default function StoriesBar({ navigate }) {
  const { currentUser, getUserById } = useUser();
  const [stories, setStories] = useState([]);
  const [authors, setAuthors] = useState({});
  const [activeStory, setActiveStory] = useState(null);

  useEffect(() => {
    if (!currentUser?.id) return;
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from('stories')
        .select('id, author_id, media_path, media_type, caption, created_at, expires_at, archived_at')
        .in('author_id', [currentUser.id, ...(currentUser.following || [])])
        .is('archived_at', null)
        .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: true });
      if (error) { console.error('Could not load stories:', error); return; }
      const hydrated = await Promise.all((data || []).map(async story => {
        const { data: signed } = await supabase.storage.from('story-media').createSignedUrl(story.media_path, 60 * 60);
        return { ...story, image: signed?.signedUrl || null, viewers: [] };
      }));
      const ids = [...new Set((hydrated || []).map(story => story.author_id))];
      const users = await Promise.all(ids.map(async id => [id, await getUserById(id)]));
      if (active) {
        setStories(hydrated || []);
        setAuthors(Object.fromEntries(users.filter(([, user]) => user)));
      }
    };
    load();
    const channel = supabase.channel('home-stories-' + currentUser.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, load).subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [currentUser?.id, (currentUser?.following || []).join(), getUserById]);

  if (!currentUser) return null;
  const ownStories = stories.filter(story => story.author_id === currentUser.id);
  const others = [...new Set(stories.filter(story => story.author_id !== currentUser.id).map(story => story.author_id))];

  // Each tile shows the newest story, so you can see what was posted.
  const preview = items => {
    const latest = items[items.length - 1];
    return latest.media_type === 'video'
      ? <video src={latest.image + '#t=0.5'} muted playsInline preload="metadata" />
      : <img src={latest.image} alt="" />;
  };

  return (
    <section aria-label="Stories">
      <div className="kx-stories">
        <button type="button" className="kx-story" onClick={() => navigate('new-story')} aria-label="Add story">
          {ownStories.length ? preview(ownStories) : <Avatar user={currentUser} size={56} />}
          <b>＋</b><span>Add story</span>
        </button>
        {[currentUser.id, ...others].map(id => {
          const author = id === currentUser.id ? currentUser : authors[id];
          const items = stories.filter(story => story.author_id === id);
          if (!author || !items.length) return null;
          return <button type="button" key={id} className="kx-story" onClick={() => setActiveStory({ author, stories: items })}>
            {preview(items)}
            <i><Avatar user={author} size={30} /></i>
            <span>{id === currentUser.id ? 'Your story' : author.username || author.name}</span>
          </button>;
        })}
      </div>
      {activeStory && <StoryViewer story={activeStory} viewerId={currentUser.id} getUserById={getUserById} onArchived={id => { setStories(items => items.filter(item => item.id !== id)); setActiveStory(open => open && { ...open, stories: open.stories.filter(item => item.id !== id) }); }} onClose={() => setActiveStory(null)} />}
    </section>
  );
}
