/**
 * Worker for Vinmonopolet-oppslag (Cloudflare).
 * Inneholder ingen API-nøkkel – workeren bruker Vinmonopolets åpne endepunkter.
 * URL-en er hardcodet; endres den, oppdater denne filen.
 */
export const DEFAULT_WORKER_URL = 'https://fjellvin-proxy.fjellvin-proxy.workers.dev';

const OLD_WORKER_URL_KEY = 'fjellvin.workerUrl';

// Engangsopprydding: fjør gammel overstyrings-URL fra eldre versjoner.
try {
  localStorage.removeItem(OLD_WORKER_URL_KEY);
} catch {
  // ignorer
}

export function getWorkerUrl(): string {
  return DEFAULT_WORKER_URL;
}

const HIDE_TOTAL_KEY = 'fjellvin.hideTotal';

/** Skal «Samlet verdi» skjules på forsiden? */
export function isTotalHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_TOTAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTotalHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(HIDE_TOTAL_KEY, '1');
    else localStorage.removeItem(HIDE_TOTAL_KEY);
  } catch {
    // ignorer
  }
}