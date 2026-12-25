import { useEffect, useState } from 'react';
import { useUser } from '../context/UserContext';
import { getNotificationPreferences, saveNotificationPreferences } from '../utils/supabaseNotifications';

const options = [
  { key: 'likes_comments', title: 'Likes and comments', detail: 'When someone likes or comments on your posts.' },
  { key: 'new_followers', title: 'New followers', detail: 'When someone starts following you or requests to follow.' },
  { key: 'messages', title: 'Messages', detail: 'When someone sends you a message.' },
  { key: 'mentions', title: 'Mentions', detail: 'When someone mentions you.' },
];

export default function NotificationPreferences({ navigate, goBack }) {
  const { currentUser } = useUser();
  const [preferences, setPreferences] = useState(null);
  const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'));
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadPreferences = async () => {
    setLoading(true);
    setError('');
    try {
      const value = await getNotificationPreferences(currentUser.id);
      setPreferences(value);
    } catch (err) {
      console.error('Could not load notification preferences:', err);
      setError(`${err.message || 'Unknown Supabase error'}${err.code ? ` (code: ${err.code})` : ''}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getNotificationPreferences(currentUser.id)
      .then((value) => { if (active) { setPreferences(value); setError(''); } })
      .catch((err) => { console.error('Could not load notification preferences:', err); if (active) setError(`${err.message || 'Unknown Supabase error'}${err.code ? ` (code: ${err.code})` : ''}`); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [currentUser.id]);

  const togglePreference = async (key) => {
    if (!preferences || saving) return;
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    setSaving(key);
    setError('');
    try {
      await saveNotificationPreferences(currentUser.id, next);
    } catch (err) {
      console.error('Could not save notification preference:', err);
      setPreferences(preferences);
      setError('Could not save that change. Please try again.');
    } finally {
      setSaving('');
    }
  };

  const enableDeviceAlerts = async () => {
    if (!('Notification' in window)) { setPermission('unsupported'); return; }
    try { setPermission(await Notification.requestPermission()); }
    catch { setError('This browser could not request notification permission.'); }
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-10 dark:bg-black">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#F1E7DF] bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-[#111111]/95">
        <button type="button" onClick={goBack || (() => navigate('settings'))} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1E6] text-[#F97316] dark:bg-[#292524] dark:text-white"><span className="text-xl">‹</span></button>
        <div><h1 className="font-poppins text-lg font-bold text-[#1C1917] dark:text-white">Notifications</h1><p className="text-xs text-slate-500 dark:text-slate-400">Choose what you hear about</p></div>
      </header>

      <div className="mx-auto max-w-xl px-4 pt-6">
        <section className="mb-6">
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Activity alerts</h2>
          <div className="overflow-hidden rounded-2xl border border-[#F1E7DF] bg-white dark:border-white/10 dark:bg-[#111111]">
            {options.map((option, index) => (
              <div key={option.key} className={`flex items-center gap-3 px-4 py-4 ${index ? 'border-t border-[#F1E7DF] dark:border-white/10' : ''}`}>
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800 dark:text-white">{option.title}</p><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{option.detail}</p></div>
                <button type="button" role="switch" aria-checked={Boolean(preferences?.[option.key])} aria-label={option.title} disabled={!preferences || Boolean(saving)} onClick={() => togglePreference(option.key)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${preferences?.[option.key] ? 'bg-[#F97316]' : 'bg-slate-300 dark:bg-slate-700'}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${preferences?.[option.key] ? 'left-6' : 'left-1'}`} />
                </button>
              </div>
            ))}
            {loading && !preferences && <p className="px-4 py-5 text-sm text-slate-500">Loading preferences…</p>}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Device notifications</h2>
          <div className="rounded-2xl border border-[#F1E7DF] bg-white p-4 dark:border-white/10 dark:bg-[#111111]">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800 dark:text-white">Browser alerts</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{permission === 'granted' ? 'Permission is enabled on this device.' : permission === 'denied' ? 'Blocked by your browser. Change it in site settings.' : permission === 'unsupported' ? 'This browser does not support notification permission.' : 'Allow Konnet to request notification permission.'}</p></div>
              {permission === 'default' && <button type="button" onClick={enableDeviceAlerts} className="rounded-full bg-[#F97316] px-4 py-2 text-xs font-semibold text-white">Enable</button>}
              {permission === 'granted' && <span className="text-xs font-semibold text-[#F97316]">Enabled</span>}
            </div>
          </div>
          <p className="mt-2 px-1 text-xs leading-5 text-slate-400">Device permission alone does not enable background push delivery. That requires push-service setup.</p>
        </section>
        {error && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-300"><p>Could not load your preferences: {error}</p><button type="button" onClick={loadPreferences} disabled={loading} className="mt-3 rounded-full bg-[#F97316] px-4 py-2 font-semibold text-white disabled:opacity-60">{loading ? 'Retrying…' : 'Try again'}</button></div>}
      </div>
    </div>
  );
}
