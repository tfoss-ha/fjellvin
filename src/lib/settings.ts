const WORKER_URL_KEY = 'fjellvin.workerUrl';

export function getWorkerUrl(): string {
  try {
    return localStorage.getItem(WORKER_URL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setWorkerUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(WORKER_URL_KEY, clean);
    else localStorage.removeItem(WORKER_URL_KEY);
  } catch {
    // ignorer
  }
}

export function isWorkerConfigured(): boolean {
  return getWorkerUrl().length > 0;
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