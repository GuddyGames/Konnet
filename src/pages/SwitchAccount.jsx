import { useState } from 'react';
import { useUser } from '../context/UserContext';

export default function SwitchAccount({ goBack }) {
  const { currentUser, login } = useUser();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSwitch = async (event) => {
    event.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Enter the username and password for the account you want to use.');
      return;
    }
    setLoading(true);
    try {
      const result = await login(username, password);
      if (result?.error) setError(result.error);
    } catch (err) {
      setError(err.message || 'Could not switch accounts. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-10 dark:bg-[#080808]">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#F1E7DF] bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-slate-700 dark:bg-[#111111]/95">
        <button type="button" onClick={goBack} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1E6] text-[#F97316] dark:bg-[#292524] dark:text-white"><span className="text-xl">‹</span></button>
        <div><h1 className="font-poppins text-lg font-bold text-[#1C1917] dark:text-white">Switch account</h1><p className="text-xs text-slate-500 dark:text-slate-400">Sign in to another Konnet account</p></div>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-7">
        <div className="rounded-2xl border border-[#F1E7DF] bg-white p-4 dark:border-slate-700 dark:bg-[#111111]">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Currently signed in</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-[#F97316] to-[#E94482] font-bold text-white">{(currentUser?.name || currentUser?.username || 'K').slice(0,1).toUpperCase()}</div>
            <div className="min-w-0"><p className="truncate font-semibold text-slate-900 dark:text-white">{currentUser?.name || currentUser?.username}</p><p className="text-sm text-slate-500">@{currentUser?.username}</p></div>
            <span className="ml-auto rounded-full bg-[#FFF1E6] px-2.5 py-1 text-xs font-semibold text-[#EA580C] dark:bg-[#3A2117] dark:text-[#FDBA74]">Active</span>
          </div>
        </div>
        <form onSubmit={handleSwitch} className="mt-6 rounded-2xl border border-[#F1E7DF] bg-white p-4 dark:border-slate-700 dark:bg-[#111111]">
          <h2 className="font-semibold text-slate-900 dark:text-white">Use another account</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Enter the login details for the account you want to switch to. Your current session will be replaced only when the sign-in succeeds.</p>
          <label className="mt-5 block text-sm font-medium text-slate-700 dark:text-slate-200">Username</label>
          <input value={username} onChange={event => setUsername(event.target.value)} autoCapitalize="none" autoComplete="username" placeholder="Enter username" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#F97316] dark:border-slate-700 dark:bg-[#171717] dark:text-white"/>
          <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-200">Password</label>
          <div className="mt-2 flex rounded-xl border border-slate-200 dark:border-slate-700">
            <input value={password} onChange={event => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter password" className="min-w-0 flex-1 rounded-l-xl bg-white px-4 py-3 text-sm text-slate-900 outline-none dark:bg-[#171717] dark:text-white"/>
            <button type="button" onClick={() => setShowPassword(value => !value)} className="px-4 text-xs font-semibold text-[#EA580C]">{showPassword ? 'Hide' : 'Show'}</button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-red-500">{error}</p>}
          <button type="submit" disabled={loading} className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#F97316] to-[#E94482] px-4 py-3 font-semibold text-white disabled:opacity-60">{loading ? 'Switching account…' : 'Switch account'}</button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-400">For your security, Konnet doesn't save your password on this device.</p>
      </main>
    </div>
  );
}
