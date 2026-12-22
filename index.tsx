import './index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Apply saved theme before first render to avoid flash
const savedTheme = localStorage.getItem('theme') ?? 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);

// Sau mỗi lần cập nhật web, trang đang mở có thể gọi file cũ đã bị xoá → tải lại một lần.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('preload_reload_at') ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem('preload_reload_at', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);