import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../lib/supabase';
import { formatTime } from '../../utils/helpers';
import Avatar from '../common/Avatar';

export default function CommentsSheet({ postId, currentUser, likeCount, navigate, onClose, onAdded, onChanged }) {
  const [items, setItems] = useState(null);
  const [people, setPeople] = useState({});
  const [likes, setLikes] = useState([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);

  const load = useCallback(async () => {
    const { data, error: failed } = await supabase.from('post_comments')
      .select('id,author_id,content,created_at,parent_id').eq('post_id', postId).order('created_at');
    if (failed) { setError('Could not load comments.'); return; }
    const [users, liked] = await Promise.all([
      supabase.from('profiles').select('id,username,display_name,avatar_url').in('id', [...new Set(data.map(c => c.author_id))]),
      supabase.from('comment_likes').select('comment_id,user_id').in('comment_id', data.map(c => c.id)),
    ]);
    setPeople(Object.fromEntries((users.data || []).map(u => [u.id, { ...u, name: u.display_name || u.username, avatarImage: u.avatar_url }])));
    setLikes(liked.data || []);
    setItems(data);
    onChanged?.(data.length);
  }, [postId]);
  useEffect(() => { load(); }, [load]);

  const run = async request => {
    setError('');
    const { error: failed } = await request;
    if (failed) { setError('That did not work. Please try again.'); return false; }
    await load();
    return true;
  };
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const ok = await run(supabase.from('post_comments').insert({ post_id: postId, author_id: currentUser.id, content: text.trim(), parent_id: replyTo?.id || null }));
    if (ok) { setText(''); setReplyTo(null); onAdded?.(); }
    setBusy(false);
  };
  const isLiked = id => likes.some(l => l.comment_id === id && l.user_id === currentUser.id);
  const like = id => run(isLiked(id)
    ? supabase.from('comment_likes').delete().eq('comment_id', id).eq('user_id', currentUser.id)
    : supabase.from('comment_likes').insert({ comment_id: id, user_id: currentUser.id }));

  // Replies sit one level under the first comment, as on Facebook.
  const row = (c, rootId) => {
    const person = people[c.author_id] || { name: 'User' };
    const count = likes.filter(l => l.comment_id === c.id).length;
    return (
      <div key={c.id} className={rootId === c.id ? 'cm' : 'cm is-reply'}>
        <button type="button" onClick={() => person.username && navigate(`profile/${person.username}`)}><Avatar user={person} size={rootId === c.id ? 36 : 28} /></button>
        <div>
          <div className="cm-bubble"><strong>{person.name}</strong><p>{c.content}</p>{count > 0 && <span>👍 {count}</span>}</div>
          <div className="cm-actions">
            <small>{formatTime(new Date(c.created_at).getTime())}</small>
            <button type="button" className={isLiked(c.id) ? 'is-on' : ''} onClick={() => like(c.id)}>Like</button>
            <button type="button" onClick={() => { setReplyTo({ id: rootId, name: person.name }); input.current.focus(); }}>Reply</button>
            {c.author_id === currentUser.id && <button type="button" onClick={() => window.confirm('Delete this comment?') && run(supabase.from('post_comments').delete().eq('id', c.id))}>Delete</button>}
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div className="cm-back" onClick={onClose}>
      <section className="cm-sheet" role="dialog" aria-label="Comments" onClick={e => e.stopPropagation()}>
        <header><span>👍 {likeCount}</span><button type="button" onClick={onClose} aria-label="Close comments">✕</button></header>
        <div className="cm-list">
          {items && !items.length && <p className="kx-note">No comments yet. Be the first to comment.</p>}
          {items?.filter(c => !c.parent_id).map(c => [row(c, c.id), ...items.filter(r => r.parent_id === c.id).map(r => row(r, c.id))])}
        </div>
        {error && <p role="alert" className="kx-note">{error}</p>}
        {replyTo && <p className="cm-replying">Replying to <b>{replyTo.name}</b> <button type="button" onClick={() => setReplyTo(null)}>Cancel</button></p>}
        <footer>
          <Avatar user={currentUser} size={34} />
          <input ref={input} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Write a comment…" />
          <button type="button" onClick={send} disabled={!text.trim() || busy} aria-label="Send">➤</button>
        </footer>
      </section>
    </div>, document.body);
}
