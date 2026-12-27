import { useState } from 'react';
import { useUser } from '../context/UserContext';

export default function PrivacySecurity({ navigate, goBack }) {
  const { currentUser, updateProfile } = useUser();
  const [privateAccount, setPrivateAccount] = useState(Boolean(currentUser?.isPrivate));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const changePrivacy = async () => {
    if (saving) return;
    const next = !privateAccount;
    setSaving(true);
    setError('');
    setSaved(false);
    const result = await updateProfile({ isPrivate: next });
    if (result?.error) {
      setError(result.error);
    } else {
      setPrivateAccount(next);
      setSaved(true);
    }
    setSaving(false);
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-10 dark:bg-black">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#F1E7DF] bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-[#111111]/95">
        <button type="button" onClick={goBack || (() => navigate('settings'))} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1E6] text-[#F97316] dark:bg-[#292524] dark:text-white"><span className="text-xl">‹</span></button>
        <div><h1 className="font-poppins text-lg font-bold text-[#1C1917] dark:text-white">Privacy and security</h1><p className="text-xs text-slate-500 dark:text-slate-400">Control your account privacy</p></div>
      </header>

      <div className="mx-auto max-w-xl space-y-5 px-4 pt-6">
        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Account privacy</h2>
          <div className="rounded-2xl border border-[#F1E7DF] bg-white p-4 dark:border-white/10 dark:bg-[#111111]">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-800 dark:text-white">Private account</p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">When enabled, people should need your approval before following you and viewing private posts.</p>
              </div>
              <button type="button" role="switch" aria-checked={privateAccount} aria-label="Private account" disabled={saving} onClick={changePrivacy} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${privateAccount ? 'bg-[#F97316]' : 'bg-slate-300 dark:bg-slate-700'}`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${privateAccount ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
            {saved && <p role="status" className="mt-3 text-xs font-medium text-emerald-600">Privacy preference saved.</p>}
            {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Follow requests</h2>
          <button type="button" onClick={() => navigate('follow-requests')} className="flex w-full items-center gap-3 rounded-2xl border border-[#F1E7DF] bg-white p-4 text-left dark:border-white/10 dark:bg-[#111111]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#FFF1E6] text-lg text-[#F97316] dark:bg-[#292524]">♧</span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800 dark:text-white">Review follow requests</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Accept or decline people requesting to follow you</span></span>
            <span className="text-xl text-slate-400">›</span>
          </button>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Security</h2>
          <div className="overflow-hidden rounded-2xl border border-[#F1E7DF] bg-white dark:border-white/10 dark:bg-[#111111]">
            <button type="button" onClick={() => navigate('change-password')} className="flex w-full items-center gap-3 px-4 py-4 text-left">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#FFF1E6] text-lg text-[#F97316] dark:bg-[#292524]">⌑</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800 dark:text-white">Change password</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Update your sign-in password</span></span>
              <span className="text-xl text-slate-400">›</span>
            </button>
          </div>
          <p className="mt-2 px-1 text-xs leading-5 text-slate-400">Private-profile follow approval and post-visibility database rules are the next part of this setup. We will finish those before treating private accounts as fully enforced.</p>
        </section>
      </div>
    </div>
  );
}
