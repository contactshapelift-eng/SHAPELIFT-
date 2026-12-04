import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register installable PWA service worker in production builds without breaking dev preview iframe
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      // Offline precache ready silently
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
