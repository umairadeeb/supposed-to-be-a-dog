import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { migrateLegacyBrowserData } from './storage-migration';
import './design/index.css';

if (import.meta.env.DEV) {
  void import('react-grab');
  void import('react-scan').then((mod) => {
    mod.scan({ enabled: true });
  });
}

migrateLegacyBrowserData();

const root = document.querySelector('#app');
if (!root) {
  throw new Error('App root was not found.');
}

const reactRoot = createRoot(root);
const finale3d = new URLSearchParams(window.location.search).get('finale3d');
if (finale3d === 'faces') {
  // Pictures of the 3D heads for scripts/faces/render.mjs.
  void import('./components/finale3d/faces').then(({ showFaces }) => showFaces(root));
} else if (finale3d === 'real') {
  // Sample of the realistic stage, not linked from the game.
  void import('./components/finale3d/real/Demo').then(({ Demo }) => reactRoot.render(<Demo />));
} else if (finale3d !== null) {
  // Device speed test for the 3D finale; loaded on demand so the game does not download it.
  void import('./components/finale3d/SpeedTest').then(({ SpeedTest }) => reactRoot.render(<SpeedTest />));
} else {
  // Avoid StrictMode double-mount for WebSocket room creation.
  reactRoot.render(<App />);
}

registerServiceWorker();

function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Online play still works without PWA caching.
    });
  });
}
