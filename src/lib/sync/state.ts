/**
 * Synkroniseringstilstand lagra lokalt (localStorage). Held status for
 * CloudKit-deling mellom synkroniseringar.
 */
export interface SyncState {
  /** Er deling skrudd på (ein CKShare er oppretta eller motteke)? */
  sharingEnabled: boolean;
  /** Har enheten minst éin vellykka synk med CloudKit? */
  hasSynced: boolean;
  /** CloudKit endrings-token for neste pull (opaque streng). */
  changeToken?: string;
  /** Tidspunkt for siste vellykka synk (ISO). */
  lastSyncAt?: string;
  /** Delingslenkja (CKShare URL) viss enheten er owners. */
  shareUrl?: string;
}

const KEY = 'fjellvin.syncState';

const DEFAULT_STATE: SyncState = {
  sharingEnabled: false,
  hasSynced: false,
};

export function loadSyncState(): SyncState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<SyncState>;
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveSyncState(patch: Partial<SyncState>): SyncState {
  const next = { ...loadSyncState(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignorer (privat nettlesermodus etc.)
  }
  return next;
}

export function resetSyncState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignorer
  }
}