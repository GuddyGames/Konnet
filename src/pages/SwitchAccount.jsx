import { useEffect, useState } from 'react';
import { useUser } from '../context/UserContext';
import Avatar from '../components/common/Avatar';

const STORAGE_KEY = 'konnet_saved_accounts_v1';

const readSavedAccounts = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(item => typeof item?.username === 'string') : [];
  } catch {
    return [];
  }
};

export default function SwitchAccount({ goBack }) {
  const { currentUser, login } = useUser();
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [selectedUsername, setSelectedUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);

  useEffect(() => {
    const existing = readSavedAccounts();
    const active = currentUser?.username ? {
      username: currentUser.username,
      name: currentUser.name || currentUser.username,
      avatar_url: currentUser.avatarImage || null,
    } : null;
    const next = active && !existing.some(item => item.username === active.username)
      ? [active, ...existing]
      : existing;
    setSavedAccounts(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  }, [currentUser?.id, currentUser?.username]);

  const chooseAccount = username => {
    setSelectedUsername(username);
    setAddingAccount(false);
    setPassword('');
    setError('');
  };

  const handleSwitch = async event => {
    event.preventDefault();
    const username = selectedUsername.trim().toLowerCase();
    if (!username || !password) {
      setError('Enter the password for this account.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await login(username, password);
      if (result?.error) {
        setError(result.error);
        return;
      }
      const chosen = savedAccounts.find(item => item.username === username);
      const updated = [{ username, name: chosen?.name || username, avatar_url: chosen?.avatar_url || null }, ...savedAccounts.filter(item => item.username !== username)];
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch {}
    } catch (err) {
      setError(err.message || 'Could not switch accounts. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const removeAccount = username => {
    const next = savedAccounts.filter(item => item.username !== username || username === currentUser?.username);
    setSavedAccounts(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
    if (selectedUsername === username) {
      setSelectedUsername('');
      setPassword('');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-10 text-[#171717] dark:bg-[#080808] dark:text-white">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-100 bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-slate-800 dark:bg-[#101010]/95">
        <button type="button" onClick={goBack} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1E6] text-xl text-[#F97316] dark:bg-[#292524] dark:text-white">‹</button>
        <h1 className="font-poppins text-lg font-bold">Switch account</h1>
        <button type="button" onClick={goBack} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full text-2xl text-slate-500">×</button>
      </header>

      <main className="mx-auto max-w-xl px-4 pt-4">
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Choose an account to continue on Konnet.</p>
        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-[#111111]" aria-label="Saved accounts">
          {savedAccounts.map(account => {
            const active = account.username === currentUser?.username;
            const selected = account.username === selectedUsername;
            return (
              <div key={account.username} className="flex items-center gap-3 border-b border-slate-100 px-3 py-3 last:border-0 dark:border-slate-800">
                <button type="button" onClick={() => !active && chooseAccount(account.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  {account.avatar_url ? <img src={account.avatar_url} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover"/> : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#F97316] to-[#E94482] text-xl font-bold text-white">{(account.name || account.username).slice(0,1).toUpperCase()}</div>}
                  <span className="min-w-0"><strong className="block truncate text-[15px]">{account.username}</strong><small className="mt-1 block truncate text-sm text-slate-500 dark:text-slate-400">{active ? 'Currently active' : account.name || '@' + account.username}</small></span>
                </button>
                {active ? <span className="px-2 text-xl font-bold text-[#E94482]" aria-label="Active account">✓</span> : <button type="button" onClick={() => chooseAccount(account.username)} className="rounded-full px-3 py-2 text-xs font-semibold text-[#EA580C]">{selected ? 'Selected' : 'Switch'}</button>}
                {!active && <button type="button" onClick={() => removeAccount(account.username)} aria-label={'Remove ' + account.username + ' from saved accounts'} className="px-2 text-lg text-slate-400">×</button>}
              </div>
            );
          })}
          <button type="button" onClick={() => { setAddingAccount(true); setSelectedUsername(''); setPassword(''); setError(''); }} className="flex w-full items-center gap-3 px-3 py-4 text-left">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-4xl font-light text-slate-700 dark:bg-slate-800 dark:text-white">+</span>
            <span className="font-semibold">Add account</span>
          </button>
        </section>

        {(selectedUsername || addingAccount) && (
          <form onSubmit={handleSwitch} className="mt-5 rounded-2xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-[#111111]">
            <h2 className="font-semibold">{addingAccount ? 'Add an account' : 'Sign in to @' + selectedUsername}</h2>
            {addingAccount && <>
              <label className="mt-4 block text-sm font-medium">Username</label>
              <input value={selectedUsername} onChange={event => setSelectedUsername(event.target.value)} autoCapitalize="none" autoComplete="username" placeholder="Enter username" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#F97316] dark:border-slate-700 dark:bg-[#171717]"/>
            </>}
            <label className="mt-4 block text-sm font-medium">Password</label>
            <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <input value={password} onChange={event => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter password" className="min-w-0 flex-1 bg-white px-4 py-3 text-sm outline-none dark:bg-[#171717]"/>
              <button type="button" onClick={() => setShowPassword(value => !value)} className="px-4 text-xs font-semibold text-[#EA580C]">{showPassword ? 'Hide' : 'Show'}</button>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-red-500">{error}</p>}
            <button type="submit" disabled={loading || !selectedUsername.trim() || !password} className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#F97316] to-[#E94482] px-4 py-3 font-semibold text-white disabled:opacity-60">{loading ? 'Signing in…' : 'Continue'}</button>
          </form>
        )}
        <p className="mt-4 text-center text-xs text-slate-400">Only account names are saved on this device. Passwords are never stored.</p>
      </main>
    </div>
  );
}
