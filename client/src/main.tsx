import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthGate } from './components/AuthGate';
import './styles.css';
import './images.css';
import './auth.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthGate>{(auth, signOut) => <App onSignOut={auth.required ? signOut : undefined} />}</AuthGate>
  </StrictMode>,
);
