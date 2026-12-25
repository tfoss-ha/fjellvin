import { registerPlugin } from '@capacitor/core';

/**
 * En CloudKit-rekkord broover til JS. Feltene er generiske slik at den native
 * pluginen ikkje treng å kjenne til Wine/Location-skjemaet – heile objektet
 * følgjer med som JSON i `data`.
 */
export interface CKRecordPayload {
  recordType: string;
  /** CloudKit-recordName = appens cloudId (UUID). */
  recordName: string;
  fields: {
    kind: 'wine' | 'location';
    data: string;
    updatedAt: number;
  };
}

/** Rolla til eiinga i delinga (brukt i Deling-visninga). */
export type ShareRole = 'owner' | 'participant' | 'none';

/** Interface mot den native Swift-pluginen «CloudKit». */
export interface CloudKitPlugin {
  /** Er CloudKit-tilgang tilgjengeleg (iCloud innlogga, container sett opp)? */
  isAvailable(): Promise<{ available: boolean; reason?: string }>;

  /**
   * Lagre/opprerekkfør rekkorder og slett dei oppgitte record-navna.
   * Rekkordene sender vi som éin JSON-streng – robust broposting over bridge.
   */
  saveRecords(options: {
    recordsJson: string;
    deleteRecordNames: string[];
  }): Promise<{ saved: number; deleted: number }>;

  /** Hent endringar sidan lagret endrings-token. */
  fetchChanges(options: {
    changeToken?: string;
  }): Promise<{
    records: CKRecordPayload[];
    deletedRecordNames: string[];
    changeToken: string;
  }>;

  /**
   * Opprett ein delingslenkje (CKShare) for heile sona med readWrite-tilgang.
   * Returnerer eksisterande lenkje dersom sona allereie er delt.
   */
  createShare(): Promise<{ url: string }>;

  /** Godta ein innkomande deling frå lenkja. */
  acceptShare(options: { url: string }): Promise<{ ok: boolean }>;

  /** Noverande delingsstatus: eigar, deltakar eller ingen deling. */
  shareStatus(): Promise<{
    shared: boolean;
    role: ShareRole;
    url?: string;
  }>;
}

export const CloudKit = registerPlugin<CloudKitPlugin>('CloudKit');

/** Trygt kall: returnerer fallback i staden for å kaste om pluginen manglar. */
export async function safeCall<T>(
  fn: () => Promise<T>,
  fallback: T,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    void fallback;
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}