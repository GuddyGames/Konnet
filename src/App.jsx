import { useState, useEffect, useCallback } from 'react';
import { startPresenceHeartbeat } from './utils/supabasePresence';
import { useUser } from './context/UserContext';

import Login from './pages/Login';
import UsernameOnboarding from './pages/UsernameOnboarding';
import Home from './pages/Home';
import Explore from './pages/Explore';
import Profile from './pages/Profile';
import EditProfile from './pages/EditProfile';
import Messages from './pages/Messages';
import Chat from './pages/Chat';
import Notifications from './pages/Notifications';
import NewPost from './pages/NewPost';
import NewStory from './pages/NewStory';
import PostDetail from './pages/PostDetail';
import Reels from './pages/Reels';
import PhotoPosts from './pages/PhotoPosts';
import Settings from './pages/Settings';
import SavedPosts from './pages/SavedPosts';
import NotificationPreferences from './pages/NotificationPreferences';
import LanguageRegion from './pages/LanguageRegion';
import PrivacySecurity from './pages/PrivacySecurity';
import FollowRequests from './pages/FollowRequests';
import SwitchAccount from './pages/SwitchAccount';
import Archive from './pages/Archive';

import Loader from './components/common/Loader';
import Splash from './components/common/Splash';
import NotificationToast from './components/common/NotificationToast';
import PWAInstallPrompt from './components/common/PWAInstallPrompt';
import IncomingCallRouter from './components/common/IncomingCallRouter';
import './styles/animations.css';

export default function App() {
  const { currentUser, darkMode, authLoading, profileSetupRequired } = useUser();
  const [page, setPage] = useState({ name: 'home', params: {} });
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
    return startPresenceHeartbeat(currentUser.id);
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
          <Loader isLoading={true} />
        </div>
        <PWAInstallPrompt />
      </>
    );
  }

  if (profileSetupRequired) return <><UsernameOnboarding /><PWAInstallPrompt /></>;
  if (!currentUser) return <><Login /><PWAInstallPrompt /></>;

  const { name, params } = page;

  return (
    <>
      <NotificationToast />
      <PWAInstallPrompt />
      <IncomingCallRouter userId={currentUser.id} navigate={navigate} />
      <main className={"app-shell konnet-screen konnet-screen-" + transitionDirection} key={name + "-" + (params.id || "")}>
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
      </main>
    </>
  );
}
