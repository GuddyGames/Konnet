import { supabase } from '../lib/supabase';

// Signed-in accounts kept on this device so you can switch without a password.
const KEY = 'konnet_sessions_v1';
export const savedSessions = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = value => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch {} };
let lastId = null;

supabase.auth.onAuthStateChange((event, session) => {
  const all = savedSessions();
  if (session?.user) {
    lastId = session.user.id;
    const meta = session.user.user_metadata || {};
    all[lastId] = { username: meta.username || all[lastId]?.username || session.user.email, access_token: session.access_token, refresh_token: session.refresh_token };
    write(all);
  } else if (event === 'SIGNED_OUT' && lastId) { delete all[lastId]; write(all); }
});

// Shows the login page without logging the current account out.
export const addAccount = () => {
  Object.keys(localStorage).filter(k => /^sb-.*-auth-token$/.test(k)).forEach(k => localStorage.removeItem(k));
  window.location.replace('/');
};

export const switchTo = async id => {
  const { access_token, refresh_token } = savedSessions()[id];
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) { forget(id); throw new Error('That login expired. Use “Add account” to sign in again.'); }
  window.location.replace('/');
};
export const forget = id => { const all = savedSessions(); delete all[id]; write(all); };
