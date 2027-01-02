import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { startPresenceHeartbeat } from './utils/supabasePresence';
import { useUser } from './context/UserContext';

import { savedSessions, switchTo } from './utils/accounts';
import Login from './pages/Login';
const UsernameOnboarding = lazy(() => import('./pages/UsernameOnboarding'));
import Home from './pages/Home';
const Explore = lazy(() => import('./pages/Explore'));
const Profile = lazy(() => import('./pages/Profile'));
const EditProfile = lazy(() => import('./pages/EditProfile'));
const Messages = lazy(() => import('./pages/Messages'));
const Chat = lazy(() => import('./pages/Chat'));
const Notifications = lazy(() => import('./pages/Notifications'));
const NewPost = lazy(() => import('./pages/NewPost'));
const NewStory = lazy(() => import('./pages/NewStory'));
const PostDetail = lazy(() => import('./pages/PostDetail'));
const Reels = lazy(() => import('./pages/Reels'));
const PhotoPosts = lazy(() => import('./pages/PhotoPosts'));
const Settings = lazy(() => import('./pages/Settings'));
const SavedPosts = lazy(() => import('./pages/SavedPosts'));
const NotificationPreferences = lazy(() => import('./pages/NotificationPreferences'));
const LanguageRegion = lazy(() => import('./pages/LanguageRegion'));
const PrivacySecurity = lazy(() => import('./pages/PrivacySecurity'));
const FollowRequests = lazy(() => import('./pages/FollowRequests'));
const SwitchAccount = lazy(() => import('./pages/SwitchAccount'));
const Archive = lazy(() => import('./pages/Archive'));

import Loader from './components/common/Loader';
import { supabase } from './lib/supabase';
import Splash from './components/common/Splash';
import NotificationToast from './components/common/NotificationToast';
import PWAInstallPrompt from './components/common/PWAInstallPrompt';
import IncomingCallRouter from './components/common/IncomingCallRouter';
import './styles/animations.css';

export default function App() {
  const { currentUser, darkMode, authLoading, profileSetupRequired } = useUser();
  const [page, setPage] = useState(() => { const id = new URLSearchParams(window.location.search).get('reel'); return id ? { name: 'reels', params: { id } } : { name: 'home', params: {} }; });
  const [history, setHistory] = useState([]);
  const [transitionDirection, setTransitionDirection] = useState('forward');
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Keep the app's screen history in the browser history so Android and
  // iOS back gestures/buttons return to the previous Konnet screen.
  useEffect(() => {
    if (!window.history.state?.konnetPage) {
      window.history.replaceState({ konnetPage: page }, '', window.location.href);
    }

    const handlePopState = (event) => {
      const previousPage = event.state?.konnetPage;
      if (previousPage) {
        setTransitionDirection('back');
        setPage(previousPage);
        setHistory((items) => items.slice(0, -1));
      } else {
        setPage({ name: 'home', params: {} });
        setHistory([]);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((path) => {
    const [name, ...rest] = path.split('/');
    const nextPage = { name, params: { id: rest.join('/') } };
    setTransitionDirection('forward');
    setHistory((items) => [...items, page]);
    window.history.pushState({ konnetPage: nextPage }, '', window.location.href);
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [page]);

  const goBack = () => {
    if (history.length > 0) {
      window.history.back();
      return;
    }
    setTransitionDirection('back');
    setPage({ name: 'home', params: {} });
  };

  useEffect(() => {
    if (!currentUser) return;
    const stop = startPresenceHeartbeat(currentUser.id);
    // Tell senders their messages reached this phone.
    const delivered = () => supabase.rpc('mark_delivered').then(() => {});
    delivered();
    const inbox = supabase.channel('inbox-delivery')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, delivered).subscribe();
    return () => { stop(); supabase.removeChannel(inbox); };
  }, [currentUser?.id]);

  if (showSplash) return (
    <>
      <Splash onFinish={() => setShowSplash(false)} />
      <PWAInstallPrompt />
    </>
  );

  if (authLoading) {
    return (
      <>
        <div className="min-h-[100dvh] flex items-center justify-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-white dark:bg-slate-900">
          <Loader />
        </div>
        <PWAInstallPrompt />
      </>
    );
  }

  if (profileSetupRequired) return <><UsernameOnboarding /><PWAInstallPrompt /></>;
  if (!currentUser) return <><Login />
    <div className="fixed inset-x-0 bottom-2 z-50 flex flex-wrap justify-center gap-2">{Object.entries(savedSessions()).map(([id, a]) => <button type="button" key={id} className="kx-btn is-on" onClick={() => switchTo(id).catch(err => alert(err.message))}>Back to @{a.username}</button>)}</div><PWAInstallPrompt /></>;

  const { name, params } = page;

  return (
    <>
      <NotificationToast />
      <PWAInstallPrompt />
      <IncomingCallRouter userId={currentUser.id} navigate={navigate} />
      <main className={"app-shell konnet-screen konnet-screen-" + transitionDirection} key={name + "-" + (params.id || "")}>
        <Suspense fallback={<Loader />}>
        {name === 'home' && <Home navigate={navigate} />}
        {name === 'explore' && <Explore navigate={navigate} />}
        {name === 'new-post' && <NewPost navigate={navigate} goBack={goBack} />}
        {name === 'reels' && <Reels navigate={navigate} reelId={params.id} />}
        {name === 'photos' && <PhotoPosts navigate={navigate} postId={params.id} />}
        {name === 'profile' && <Profile username={params.id} navigate={navigate} />}
        {name === 'edit-profile' && <EditProfile navigate={navigate} goBack={goBack} />}
        {name === 'messages' && <Messages navigate={navigate} />}
        {name === 'chat' && <Chat conversationId={params.id} navigate={navigate} />}
        {name === 'notifications' && <Notifications navigate={navigate} />}
        {name === 'post' && <PostDetail postId={params.id} navigate={navigate} />}
        {name === 'new-story' && <NewStory navigate={navigate} goBack={goBack} />}
        {name === 'settings' && <Settings navigate={navigate} goBack={goBack} />}
        {name === 'switch-account' && <SwitchAccount goBack={goBack} />}
        {name === 'archive' && <Archive navigate={navigate} goBack={goBack} />}
        {name === 'saved-posts' && <SavedPosts navigate={navigate} goBack={goBack} />}
        {name === 'notification-preferences' && <NotificationPreferences navigate={navigate} goBack={goBack} />}
        {name === 'language-region' && <LanguageRegion navigate={navigate} goBack={goBack} />}
        {name === 'privacy-security' && <PrivacySecurity navigate={navigate} goBack={goBack} />}
        {name === 'follow-requests' && <FollowRequests navigate={navigate} goBack={goBack} />}
        </Suspense>
      </main>
    </>
  );
}
