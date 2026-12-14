export interface VersionManifest {
  version: string;
  buildId: string;
  builtAt?: string;
}

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.0';

export const BUILD_ID: string =
  typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';

export const DISPLAY_VERSION = `v${APP_VERSION}`;

const SEEN_VERSION_KEY = 'yijing_last_loaded_build_v1';

/**
 * Fetches `./version.json` with a cache-busting timestamp and `cache: 'no-store'`.
 * Returns the remote manifest if a newer version or buildId is detected, otherwise null.
 */
export async function checkForNewVersion(): Promise<{
  hasUpdate: boolean;
  remote: VersionManifest | null;
}> {
  try {
    const res = await fetch(`./version.json?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return { hasUpdate: false, remote: null };
    const remote = (await res.json()) as VersionManifest;
    if (!remote?.version || !remote?.buildId) {
      return { hasUpdate: false, remote: null };
    }
    const isDifferent =
      remote.version !== APP_VERSION || remote.buildId !== BUILD_ID;
    return { hasUpdate: isDifferent, remote };
  } catch {
    return { hasUpdate: false, remote: null };
  }
}

/**
 * Clears browser Cache Storage & any stale Service Workers (without touching localStorage saves!)
 * and reloads with a fresh version query parameter so aggressive mobile/CDN caches bypass stale HTML.
 */
export async function forceRefreshToVersion(target?: VersionManifest | null): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore cache API restrictions
  }

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {
    // Ignore SW restrictions
  }

  const tag = target ? `${target.version}-${target.buildId}` : `${APP_VERSION}-${Date.now()}`;
  try {
    localStorage.setItem(SEEN_VERSION_KEY, tag);
  } catch {
    // Ignore storage errors
  }

  const url = new URL(window.location.href);
  url.searchParams.set('v', tag);
  window.location.replace(url.toString());
}

/**
 * Records current running build on boot and strips stale `?v=` query parameter
 * from the visible address bar once the fresh bundle has loaded.
 */
export function markCurrentBuildLoaded(): void {
  try {
    const currentTag = `${APP_VERSION}-${BUILD_ID}`;
    localStorage.setItem(SEEN_VERSION_KEY, currentTag);
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // Ignore
  }
}
