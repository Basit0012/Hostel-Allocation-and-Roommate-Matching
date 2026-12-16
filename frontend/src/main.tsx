import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/anek-latin/wdth.css';
import App from './App';
import './styles/variables.css';
import './styles/base.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
