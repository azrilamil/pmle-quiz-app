import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { registerServiceWorker, applyServiceWorkerUpdate, installChunkErrorRecovery, watchForUpdates, SW_UPDATE_READY_EVENT } from '../utils/pwaRegister';
import manifestRaw from '../../public/manifest.webmanifest?raw';
import indexHtml from '../../index.html?raw';

const publicDir = path.resolve(__dirname, '../../public');

describe('manifest.webmanifest', () => {
  it('parses as valid JSON with the expected PWA fields', () => {
    const manifest = JSON.parse(manifestRaw);
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#1a1b26');
    expect(manifest.background_color).toBe('#1a1b26');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.name).toBe('GCP PMLE Prep');
    expect(manifest.short_name).toBe('PMLE Prep');
  });

  it('declares installable PNG icons, a separate maskable icon and an id', () => {
    const manifest = JSON.parse(manifestRaw);
    expect(manifest.id).toBe('/');
    const bySrc = (src: string) => manifest.icons.find((i: { src: string }) => i.src === src);
    expect(bySrc('/icon-192.png')).toMatchObject({ sizes: '192x192', type: 'image/png', purpose: 'any' });
    expect(bySrc('/icon-512.png')).toMatchObject({ sizes: '512x512', type: 'image/png', purpose: 'any' });
    expect(bySrc('/icon-maskable-512.png')).toMatchObject({ sizes: '512x512', type: 'image/png', purpose: 'maskable' });
    // "any maskable" on one icon makes Android crop the regular icon; the purposes stay separate.
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose.includes('any') && i.purpose.includes('maskable'))).toBe(false);
  });

  it('every icon the manifest and index.html reference exists in public/ as a real PNG or SVG', () => {
    const manifest = JSON.parse(manifestRaw);
    const linked = [...indexHtml.matchAll(/<link[^>]+rel="(?:icon|apple-touch-icon)"[^>]+href="([^"]+)"/g)].map((m) => m[1]);
    expect(linked).toContain('/apple-touch-icon.png');
    for (const src of [...manifest.icons.map((i: { src: string }) => i.src), ...linked]) {
      const file = path.join(publicDir, src);
      expect(fs.existsSync(file), src).toBe(true);
      const head = fs.readFileSync(file).subarray(0, 8);
      if (src.endsWith('.png')) expect(head.toString('hex')).toBe('89504e470d0a1a0a');
    }
  });
});

describe('registerServiceWorker', () => {
  it('registers the service worker and resolves to the registration', async () => {
    const registration = { scope: '/' } as unknown as ServiceWorkerRegistration;
    const register = vi.fn().mockResolvedValue(registration);
    vi.stubGlobal('navigator', { serviceWorker: { register } });

    const result = await registerServiceWorker('/sw.js', true);

    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(result).toBe(registration);
  });

  it('resolves to null when serviceWorker is not available', async () => {
    vi.stubGlobal('navigator', {});

    const result = await registerServiceWorker('/sw.js', true);

    expect(result).toBeNull();
  });

  it('resolves to null when registration rejects', async () => {
    const register = vi.fn().mockRejectedValue(new Error('boom'));
    vi.stubGlobal('navigator', { serviceWorker: { register } });

    const result = await registerServiceWorker('/sw.js', true);

    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(result).toBeNull();
  });

  it('resolves to null when register throws synchronously', async () => {
    const register = vi.fn().mockImplementation(() => {
      throw new Error('sync boom');
    });
    vi.stubGlobal('navigator', { serviceWorker: { register } });

    const result = await registerServiceWorker('/sw.js', true);

    expect(result).toBeNull();
  });
});

describe('service worker updates', () => {
  it('announces a worker that finished installing behind an existing controller', () => {
    const listeners: Record<string, () => void> = {};
    const installing = { state: 'installing', addEventListener: (_: string, fn: () => void) => { listeners.state = fn; } };
    const registration = {
      waiting: null,
      installing,
      addEventListener: (_: string, fn: () => void) => { listeners.updatefound = fn; },
    } as unknown as ServiceWorkerRegistration;
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} } });
    const onReady = vi.fn();
    window.addEventListener(SW_UPDATE_READY_EVENT, onReady);

    watchForUpdates(registration);
    listeners.updatefound();
    installing.state = 'installed';
    listeners.state();

    expect(onReady).toHaveBeenCalledTimes(1);
    window.removeEventListener(SW_UPDATE_READY_EVENT, onReady);
  });

  it('tells the waiting worker to take over and reloads once it controls the page', async () => {
    let onControllerChange: (() => void) | undefined;
    const postMessage = vi.fn(() => onControllerChange?.());
    const registration = { waiting: { postMessage }, update: vi.fn() };
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: vi.fn().mockResolvedValue(registration),
        addEventListener: (_: string, fn: () => void) => { onControllerChange = fn; },
      },
    });
    const reload = vi.fn();

    await applyServiceWorkerUpdate(reload);

    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(registration.update).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('checks for an update first and falls back to a plain reload when nothing is waiting', async () => {
    const registration = { waiting: null, update: vi.fn().mockResolvedValue(undefined) };
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: vi.fn().mockResolvedValue(registration), addEventListener: vi.fn() } });
    const reload = vi.fn();

    await applyServiceWorkerUpdate(reload);

    expect(registration.update).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads once when a lazy chunk fails to load, not in a loop', () => {
    sessionStorage.clear();
    const reload = vi.fn();
    installChunkErrorRecovery(reload);

    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
