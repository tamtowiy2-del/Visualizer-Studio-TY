import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import './index.css';

const RELOAD_GUARD_KEY = 'ty-studio-recovery-reload';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error ? error.message : 'Terjadi kesalahan tak terduga saat memuat aplikasi.';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('TY Visualizer Studio crash:', error, info.componentStack);
  }

  private handleReload = () => {
    try {
      window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
    } catch {
      // ignore storage restrictions
    }
    window.location.reload();
  };

  private handleResetAndReload = async () => {
    try {
      window.localStorage.removeItem('ty-visualizer-studio-v2');
      window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
    } catch {
      // ignore
    }
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090b] px-6 text-center text-zinc-100">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111116] p-7 shadow-2xl">
          <h1 className="text-lg font-semibold text-zinc-100">
            TY Visualizer Studio Gagal Dimuat
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            {this.state.errorMessage || 'Terjadi kendala saat membuka tampilan studio.'}
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
            >
              Muat Ulang Aplikasi
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetAndReload()}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
            >
              Reset Cache &amp; Muat Ulang
            </button>
          </div>
        </div>
      </div>
    );
  }
}

if (typeof window !== 'undefined') {
  // Auto-reload once if a stale cached chunk fails to load after an update
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      if (!window.sessionStorage.getItem(RELOAD_GUARD_KEY)) {
        window.sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
        window.location.reload();
      }
    } catch {
      // ignore
    }
  });

  if (import.meta.env.PROD) {
    try {
      registerSW({
        immediate: true,
        onRegisterError() {
          // Never block rendering if service worker registration fails (e.g. iframe / private mode)
        },
      });
    } catch {
      // Never block rendering
    }
  } else {
    // Clean up any stale dev-sw.js left over from earlier builds so returning users recover immediately
    const cleanupDevSw = async () => {
      let hadController = false;
      try {
        if ('serviceWorker' in navigator) {
          hadController = Boolean(navigator.serviceWorker.controller);
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        if ('caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k)));
        }
        if (hadController && !window.sessionStorage.getItem(RELOAD_GUARD_KEY)) {
          window.sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
          window.location.reload();
        }
      } catch {
        // ignore restricted environments
      }
    };
    void cleanupDevSw();
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <FirebaseProvider>
        <App />
      </FirebaseProvider>
    </AppErrorBoundary>,
  );
  (window as Window & { __TY_MOUNTED__?: boolean }).__TY_MOUNTED__ = true;
}

