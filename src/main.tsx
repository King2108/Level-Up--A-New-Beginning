import { createRoot } from 'react-dom/client';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { isNativeApp } from './lib/api.ts';
import {
  notifyServiceWorkerUpdateReady,
  registerServiceWorkerUpdater,
} from './lib/appUpdater.ts';
import './index.css';

if (typeof window !== 'undefined') {
  if (isNativeApp()) {
    // Configure native Android chrome and smoothly dismiss splash screen
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: '#070914' }).catch(() => {});
    void SplashScreen.hide().catch(() => {});
  } else {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        notifyServiceWorkerUpdateReady();
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          // Periodically poll the browser for a new Service Worker while open
          window.setInterval(() => {
            void registration.update().catch(() => {});
          }, 30 * 60 * 1000);
        }
      },
    });
    registerServiceWorkerUpdater(updateSW);
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
