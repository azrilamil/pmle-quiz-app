export const SW_UPDATE_READY_EVENT = 'pmle_sw_update_ready';
const RELOAD_GUARD_KEY = 'gcp_pmle_chunk_reload_at';

/**
 * Registers the generated service worker for offline support.
 * Never throws: resolves to null when registration is skipped or fails.
 * When a newer worker finishes installing behind an existing one, dispatches SW_UPDATE_READY_EVENT on
 * window so the app can offer a reload.
 */
export function registerServiceWorker(
  swUrl = "/sw.js",
  forceEnable = false,
): Promise<ServiceWorkerRegistration | null> {
  return new Promise((resolve) => {
    const enabled = import.meta.env.PROD || forceEnable;
    if (!enabled) {
      resolve(null);
      return;
    }
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      resolve(null);
      return;
    }
    try {
      navigator.serviceWorker
        .register(swUrl)
        .then((registration) => {
          watchForUpdates(registration);
          resolve(registration);
        })
        .catch(() => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

function notifyUpdateReady(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SW_UPDATE_READY_EVENT));
}

/** Fire SW_UPDATE_READY_EVENT when a new worker is waiting behind the current controller. */
export function watchForUpdates(registration: ServiceWorkerRegistration): void {
  try {
    const hasController = () => typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller);
    if (registration.waiting && hasController()) notifyUpdateReady();
    registration.addEventListener?.('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && hasController()) notifyUpdateReady();
      });
    });
  } catch {
    // Update notifications are best effort.
  }
}

/**
 * Apply a pending update: ask the waiting worker to take over and reload once it controls the page.
 * Falls back to a plain reload when there is no worker (dev, unsupported browser) or nothing waits.
 */
export async function applyServiceWorkerUpdate(reload: () => void = () => window.location.reload()): Promise<void> {
  try {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!sw) { reload(); return; }
    let registration = await sw.getRegistration();
    if (registration && !registration.waiting) {
      await registration.update().catch(() => undefined);
      registration = await sw.getRegistration();
    }
    const waiting = registration?.waiting;
    if (!waiting) { reload(); return; }
    let reloaded = false;
    const once = () => { if (!reloaded) { reloaded = true; reload(); } };
    sw.addEventListener('controllerchange', once);
    waiting.postMessage({ type: 'SKIP_WAITING' });
    // If the worker never takes over (killed, stuck), reload anyway so the user is not left hanging.
    setTimeout(once, 4000);
  } catch {
    reload();
  }
}

/**
 * When a lazy chunk fails to load (an old page asking for assets a new deploy removed), reload once.
 * The guard stops a reload loop when the network is simply down.
 */
export function installChunkErrorRecovery(reload: () => void = () => window.location.reload()): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
      if (Date.now() - last < 30_000) return;
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // sessionStorage unavailable, still try one reload.
    }
    event.preventDefault();
    reload();
  });
}
