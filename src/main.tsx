import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App';
import { SessionProvider } from './lib/session';
import { Toaster } from './components/Toast';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* En GitHub Pages sin dominio propio la web cuelga de /<repositorio>/ (VITE_BASE_PATH). */}
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <SessionProvider>
        <App />
        <Toaster />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
