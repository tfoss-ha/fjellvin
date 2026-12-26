import {
  db,
  ensureAllCloudIds,
  enqueueAllForSync,
} from '../../db/database';
import type { Wine, Location, WinePlacement } from '../../types/wine';
import { CloudKit, type CKRecordPayload, type ShareRole } from './cloudkit';
import { loadSyncState, saveSyncState } from './state';

/** CloudKit-recordType for alle element i kjelleren (vin + sted). */
const RECORD_TYPE = 'CellarItem';

/**
 * Ei plassering serialisert for synk. placeId er eit lokalt nummerekkeId som
 * ikkje er gyldig på tvers av einingar, så under synk byter vi det ut mot
 * staden si cloudId (placeCloudId). Ved mottaking mappar vi tilbake.
 */
interface SyncedPlacement {
  placeCloudId?: string;
  quantity: number;
}

/** Vin serialisert for synk: plasseringer med placeCloudId i staden for placeId. */
type SyncedWine = Omit<Wine, 'placements'> & { placements: SyncedPlacement[] };

export interface SyncOutcome {
  ok: boolean;
  message: string;
  pushed?: number;
  deleted?: number;
  applied?: number;
  removed?: number;
}

// ---------------------------------------------------------------------------
// Mapping: lokaltobjekt <-> CloudKit-rekkord
// ---------------------------------------------------------------------------

function wineToPayload(w: Wine, locIdToCloudId: Map<number, string>): CKRecordPayload {
  // photoData (lokalt base64-foto) er store og blir ikkje synkronisert – dei
  // held seg på den eiga eininga. imageUrl (liten URL) følger med.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photoData, placements, ...rest } = w;
  void photoData;
  const synced: SyncedWine = {
    ...rest,
    placements: (placements ?? []).map((p) => {
      const cloudId = p.placeId != null ? locIdToCloudId.get(p.placeId) : undefined;
      return cloudId ? { placeCloudId: cloudId, quantity: p.quantity } : { quantity: p.quantity };
    }),
  };
  return {
    recordType: RECORD_TYPE,
    recordName: w.cloudId!,
    fields: {
      kind: 'wine',
      data: JSON.stringify(synced),
      updatedAt: Date.parse(w.updatedAt) || 0,
    },
  };
}

function locationToPayload(l: Location): CKRecordPayload {
  return {
    recordType: RECORD_TYPE,
    recordName: l.cloudId!,
    fields: {
      kind: 'location',
      data: JSON.stringify(l),
      updatedAt: Date.parse(l.updatedAt ?? l.createdAt) || 0,
    },
  };
}

// ---------------------------------------------------------------------------
// Push: tøm utboxa til CloudKit
// ---------------------------------------------------------------------------

async function push(): Promise<{ pushed: number; deleted: number }> {
  const entries = await db.outbox.orderBy('timestamp').toArray();
  if (entries.length === 0) return { pushed: 0, deleted: 0 };

  // Bygg map lokalt placeId -> location cloudId
  const locIdToCloudId = new Map<number, string>();
  for (const l of await db.locations.toArray()) {
    if (l.id != null && l.cloudId) locIdToCloudId.set(l.id, l.cloudId);
  }

  const records: CKRecordPayload[] = [];
  const deleteRecordNames: string[] = [];

  for (const entry of entries) {
    if (entry.op === 'delete') {
      deleteRecordNames.push(entry.cloudId);
      continue;
    }
    if (entry.entity === 'wine') {
      const w = await db.wines.where('cloudId').equals(entry.cloudId).first();
      if (w?.cloudId) records.push(wineToPayload(w, locIdToCloudId));
    } else {
      const l = await db.locations.where('cloudId').equals(entry.cloudId).first();
      if (l?.cloudId) records.push(locationToPayload(l));
    }
  }

  const result = await CloudKit.saveRecords({
    recordsJson: JSON.stringify(records),
    deleteRecordNames,
  });

  // Fjern berre dei behandlede oppføringane (eventuelle nye underveis blir att)
  const ids = entries.map((e) => e.id).filter((id): id is number => id != null);
  if (ids.length) await db.outbox.bulkDelete(ids);

  return { pushed: result.saved, deleted: result.deleted };
}

// ---------------------------------------------------------------------------
// Pull: hent endringar frå CloudKit og innfør dei på Dexie (utan å køe opp att)
// ---------------------------------------------------------------------------

async function applyRemoteWine(
  p: CKRecordPayload,
  cloudIdToLocId: Map<string, number>,
): Promise<void> {
  const synced = JSON.parse(p.fields.data) as SyncedWine;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _staleId, placements, ...rest } = synced;
  const local = {
    ...rest,
    placements: (placements ?? []).map((sp) => ({
      placeId: sp.placeCloudId != null ? cloudIdToLocId.get(sp.placeCloudId) : undefined,
      quantity: sp.quantity,
    })),
  } as Wine;
  local.cloudId = p.recordName;

  const existing = await db.wines.where('cloudId').equals(p.recordName).first();
  if (existing) {
    // Last-write-wins på updatedAt
    if ((local.updatedAt ?? '') > (existing.updatedAt ?? '')) {
      // photoData blir ikkje synkronisert – bevare det lokale fotoet om det
      // finst frå før, slik at det ikkje blir tapt ved ein fjernoppdatering.
      const merged: Wine = { ...local, id: existing.id };
      if (!merged.photoData && existing.photoData) merged.photoData = existing.photoData;
      await db.wines.put(merged);
    }
    // Elles er den lokale versjon nyare – ho ligg i utboxa og blir pusha seinare.
  } else {
    await db.wines.add(local);
  }
}

async function applyRemoteLocation(
  p: CKRecordPayload,
  cloudIdToLocId: Map<string, number>,
): Promise<void> {
  const remote = JSON.parse(p.fields.data) as Location;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _staleId, ...rest } = remote;
  const local = { ...rest } as Location;
  local.cloudId = p.recordName;

  const existing = await db.locations.where('cloudId').equals(p.recordName).first();
  if (existing) {
    const remoteTime = local.updatedAt ?? local.createdAt ?? '';
    const localTime = existing.updatedAt ?? existing.createdAt ?? '';
    if (remoteTime > localTime) {
      await db.locations.put({ ...local, id: existing.id });
    }
    cloudIdToLocId.set(p.recordName, existing.id!);
  } else {
    const newId = await db.locations.add(local);
    cloudIdToLocId.set(p.recordName, newId);
  }
}

async function applyRemoteDelete(recordName: string): Promise<boolean> {
  const wine = await db.wines.where('cloudId').equals(recordName).first();
  if (wine?.id != null) {
    await db.wines.delete(wine.id);
    return true;
  }
  const loc = await db.locations.where('cloudId').equals(recordName).first();
  if (loc?.id != null) {
    // Fjern plasseringar som peikar på det sletta staden og flytt antalet til
    // «Ikke angitt» (speglar deleteLocation lokalt, slik at flaskene ikkje gjekk tapt).
    const allWines = await db.wines.toArray();
    const affected = allWines.filter((w) =>
      (w.placements ?? []).some((pl) => pl.placeId === loc.id),
    );
    if (affected.length > 0) {
      const updated: Wine[] = [];
      for (const w of affected) {
        const placements: WinePlacement[] = [];
        let unassignedQty = 0;
        for (const pl of w.placements ?? []) {
          if (pl.placeId === loc.id) {
            unassignedQty += pl.quantity;
          } else {
            placements.push({ ...pl });
          }
        }
        if (unassignedQty > 0) {
          const existingUnassigned = placements.find((pl) => pl.placeId == null);
          if (existingUnassigned) existingUnassigned.quantity += unassignedQty;
          else placements.push({ quantity: unassignedQty });
        }
        updated.push({ ...w, placements });
      }
      await db.wines.bulkPut(updated);
    }
    await db.locations.delete(loc.id);
    return true;
  }
  return false;
}

async function pull(): Promise<{ applied: number; removed: number }> {
  const state = loadSyncState();
  const result = await CloudKit.fetchChanges({ changeToken: state.changeToken });

  // Byg startkart over alle lokale stader (cloudId -> lokalt id)
  const cloudIdToLocId = new Map<string, number>();
  for (const l of await db.locations.toArray()) {
    if (l.cloudId && l.id != null) cloudIdToLocId.set(l.cloudId, l.id);
  }

  let applied = 0;
  // Stader først, slik at placeCloudId kan mappast til placeId med ein gong.
  for (const p of result.records) {
    if (p.fields.kind === 'location') {
      await applyRemoteLocation(p, cloudIdToLocId);
      applied++;
    }
  }
  for (const p of result.records) {
    if (p.fields.kind === 'wine') {
      await applyRemoteWine(p, cloudIdToLocId);
      applied++;
    }
  }

  let removed = 0;
  for (const recordName of result.deletedRecordNames) {
    if (await applyRemoteDelete(recordName)) removed++;
  }

  if (result.changeToken) {
    saveSyncState({ changeToken: result.changeToken });
  }
  return { applied, removed };
}

// ---------------------------------------------------------------------------
// Offentleg API
// ---------------------------------------------------------------------------

/** in-flight-guard: simultaneouskall deler same pågåande synkronisering. */
let syncInFlight: Promise<SyncOutcome> | null = null;

/** Synkroniser med CloudKit: push utboxa, deretter pull endringar. */
export function sync(): Promise<SyncOutcome> {
  if (syncInFlight) return syncInFlight;
  const run = runSync().finally(() => {
    syncInFlight = null;
  });
  syncInFlight = run;
  return run;
}

async function runSync(): Promise<SyncOutcome> {
  const state = loadSyncState();
  if (!state.sharingEnabled) {
    return { ok: false, message: 'Deling er ikke skrudd på.' };
  }

  const avail = await CloudKit.isAvailable().catch((e) => ({
    available: false,
    reason: `CloudKit utilgjengelig: ${e instanceof Error ? e.message : String(e)}`,
  }));
  if (!avail.available) {
    return { ok: false, message: avail.reason ?? 'CloudKit er ikke tilgjengelig.' };
  }

  try {
    // Første synk: sikra cloudId og køe heile kjelleren
    if (!state.hasSynced) {
      await ensureAllCloudIds();
      await enqueueAllForSync();
    }

    const pushResult = await push();
    const pullResult = await pull();

    saveSyncState({ hasSynced: true, lastSyncAt: new Date().toISOString() });

    const parts: string[] = [];
    if (pushResult.pushed) parts.push(`${pushResult.pushed} sendt`);
    if (pushResult.deleted) parts.push(`${pushResult.deleted} slettet`);
    if (pullResult.applied) parts.push(`${pullResult.applied} motatt`);
    if (pullResult.removed) parts.push(`${pullResult.removed} fjernet`);

    return {
      ok: true,
      message: parts.length ? `Synkronisert: ${parts.join(', ')}.` : 'Allerede oppdatert.',
      pushed: pushResult.pushed,
      deleted: pushResult.deleted,
      applied: pullResult.applied,
      removed: pullResult.removed,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `Synkronisering feilet: ${msg}` };
  }
}

/**
 * Skru på deling: last opp heile kjelleren, opprett ein CKShare med
 * readWrite-tilgang og hent eventuelle endringar. Returnerer delingslenkja.
 */
export async function enableSharing(): Promise<{ ok: boolean; message: string; url?: string }> {
  const avail = await CloudKit.isAvailable().catch((e) => ({
    available: false,
    reason: `CloudKit utilgjengelig: ${e instanceof Error ? e.message : String(e)}`,
  }));
  if (!avail.available) {
    return { ok: false, message: avail.reason ?? 'CloudKit er ikke tilgjengelig.' };
  }

  try {
    // Sikra cloudId og køe heile kjelleren før vi deler
    await ensureAllCloudIds();
    await enqueueAllForSync();
    const pushResult = await push();

    const share = await CloudKit.createShare();
    saveSyncState({ sharingEnabled: true, hasSynced: true, shareUrl: share.url });

    // Hent med ein gong etter deling (t.d. tidlegare delte endringar)
    await pull();
    saveSyncState({ lastSyncAt: new Date().toISOString() });

    return {
      ok: true,
      message: `Deling opprettet. ${pushResult.pushed} poster lastet opp.`,
      url: share.url,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `Kunne ikke opprette deling: ${msg}` };
  }
}

/** Godta ein innkomande delingsinvitasjon frå ei lenkje. */
export async function acceptIncomingShare(url: string): Promise<{ ok: boolean; message: string }> {
  try {
    await CloudKit.acceptShare({ url });
    saveSyncState({ sharingEnabled: true, hasSynced: true });
    // Pull heile kjelleren frå den delte database
    const pullResult = await pull();
    saveSyncState({ lastSyncAt: new Date().toISOString() });
    return {
      ok: true,
      message: `Deling motatt. ${pullResult.applied} poster hentet ned.`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `Kunne ikke ta imot deling: ${msg}` };
  }
}

/** Noverande delingsstatus frå CloudKit. */
export async function getShareStatus(): Promise<{
  shared: boolean;
  role: ShareRole;
  url?: string;
}> {
  try {
    return await CloudKit.shareStatus();
  } catch {
    return { shared: false, role: 'none' };
  }
}

/** Slår av deling lokalt (fjerner sync-state; CloudKit-data blir verande). */
export function disableSharing(): void {
  saveSyncState({ sharingEnabled: false, shareUrl: undefined });
}