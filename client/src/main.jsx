import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <main>
      <h1>food+one</h1>
      <p>Connecting surplus food with people who can use it.</p>
    </main>
  </React.StrictMode>,
);
