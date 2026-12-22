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