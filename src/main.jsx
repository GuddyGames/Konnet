import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { UserProvider } from './context/UserContext.jsx';
import './styles/animations.css';
import './styles/theme.css';

 // Capture the browser's one-time install event before React screens mount.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.__konnetDeferredInstallPrompt = window.__konnetDeferredInstallPrompt || null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    window.__konnetDeferredInstallPrompt = event;
    window.dispatchEvent(new Event('konnetinstallavailable'));
  });

  window.addEventListener('appinstalled', () => {
    window.__konnetDeferredInstallPrompt = null;
    window.dispatchEvent(new Event('konnetinstalled'));
  });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('Konnet offline support could not be enabled:', error);
    });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <UserProvider>
      <App />
    </UserProvider>
  </StrictMode>
);