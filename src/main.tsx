import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/fonts';
import './design/tokens.css';
import './design/base.css';
import { App } from './app/App';
import { DbGate } from './app/DbGate';
import { ErrorBoundary } from './app/ErrorBoundary';
// Registra cedo o aviso de instalação (o navegador o dispara uma única vez).
import './services/install';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <DbGate>
        <App />
      </DbGate>
    </ErrorBoundary>
  </StrictMode>,
);
