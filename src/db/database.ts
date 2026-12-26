import Dexie, { type Table } from 'dexie';
import type { Wine, Location, WinePlacement } from '../types/wine';

/** Ein ulåst endring som skal pushes til CloudKit ved neste synkronisering. */
export interface OutboxEntry {
  id?: number;
  entity: 'wine' | 'location';
  /** cloudId på rekordendringen (referanse, ikkje kopi). */
  cloudId: string;
  op: 'upsert' | 'delete';
  timestamp: string;
}

export class FjellVinDB extends Dexie {
  wines!: Table<Wine, number>;
  locations!: Table<Location, number>;
  outbox!: Table<OutboxEntry, number>;

  constructor() {
    super('FjellVinDB');
    this.version(1).stores({
      wines: '++id, name, wineType, country, region, vintage, barcode, updatedAt',
    });
    this.version(2).stores({
      wines: '++id, name, wineType, country, region, vintage, barcode, updatedAt, placeId',
      locations: '++id, name',
    });
    this.version(3).stores({
      wines: '++id, name, wineType, country, region, vintage, barcode, updatedAt, placeId, cloudId',
      locations: '++id, name, cloudId',
      outbox: '++id, entity, cloudId, timestamp',
    });
    // v4: fleire stader per vin. placeId + quantity blir til placements[].
    this.version(4)
      .stores({
        wines: '++id, name, wineType, country, region, vintage, barcode, updatedAt, cloudId',
        locations: '++id, name, cloudId',
        outbox: '++id, entity, cloudId, timestamp',
      })
      .upgrade((tx) => {
        return tx.table('wines').toCollection().modify((wine) => {
          const legacy = wine as Wine & { quantity?: number; placeId?: number };
          const qty = typeof legacy.quantity === 'number' ? legacy.quantity : 0;
          const placeId = legacy.placeId;
          legacy.placements = placeId != null ? [{ placeId, quantity: qty }] : [{ quantity: qty }];
          delete legacy.placeId;
          delete legacy.quantity;
        });
      });
  }
}

export const db = new FjellVinDB();

export type NewWine = Omit<Wine, 'id' | 'createdAt' | 'updatedAt'>;

/** Genererer en UUID for CloudKit-identitet, med fallback eldere nettlesere. */
export function newCloudId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Sikrer at en vin har cloudId (legger til om mangler) og returnerer det. */
async function ensureWineCloudId(wine: Wine): Promise<string> {
  if (wine.cloudId) return wine.cloudId;
  const cloudId = newCloudId();
  if (wine.id != null) await db.wines.update(wine.id, { cloudId });
  return cloudId;
}

/** Sikrer at et sted har cloudId (legger til om mangler) og returnerer det. */
async function ensureLocationCloudId(loc: Location): Promise<string> {
  if (loc.cloudId) return loc.cloudId;
  const cloudId = newCloudId();
  if (loc.id != null) await db.locations.update(loc.id, { cloudId });
  return cloudId;
}

/**
 * Køer en oppsert til utbox. Hopper over hvis det allerede venter en oppsert
 * for samme cloudId – synketuren leser uansett den nyeste lagrede tilstanden.
 */
async function queueUpsert(entity: 'wine' | 'location', cloudId: string): Promise<void> {
  const pending = await db.outbox
    .where('cloudId')
    .equals(cloudId)
    .and((e) => e.op === 'upsert')
    .first();
  if (pending) return;
  await db.outbox.add({ entity, cloudId, op: 'upsert', timestamp: new Date().toISOString() });
}

/**
 * Køer en sletting og fjerner eventuelle ventende oppserts for same cloudId,
 * slik at siste operisjon alltid vinner.
 */
async function queueDelete(entity: 'wine' | 'location', cloudId: string): Promise<void> {
  await db.outbox.where('cloudId').equals(cloudId).delete();
  await db.outbox.add({ entity, cloudId, op: 'delete', timestamp: new Date().toISOString() });
}

export async function addWine(wine: NewWine): Promise<number> {
  const now = new Date().toISOString();
  const cloudId = newCloudId();
  const id = await db.wines.add({ ...wine, cloudId, createdAt: now, updatedAt: now });
  await queueUpsert('wine', cloudId);
  return id;
}

export async function updateWine(id: number, changes: Partial<Wine>): Promise<void> {
  const wine = await db.wines.get(id);
  if (!wine) return;
  const cloudId = await ensureWineCloudId(wine);
  await db.wines.update(id, { ...changes, updatedAt: new Date().toISOString() });
  await queueUpsert('wine', cloudId);
}

export async function deleteWine(id: number): Promise<void> {
  const wine = await db.wines.get(id);
  await db.wines.delete(id);
  if (wine?.cloudId) await queueDelete('wine', wine.cloudId);
}

/**
 * Øk eller reduser antall flasker (goer aldri under 0). Justerer den første
 * plasseringa; om vinen ikkje har nokon blir det oppretta ei ufordelt
 * plassering. Når siste flaske på ei plassering fjernast, forsvinn plasseringa
 * i staden for å stå att med 0. For vanlege vinar med eitt stad er dette
 * uendra opplevd.
 */
export async function adjustQuantity(id: number, delta: number): Promise<void> {
  await db.transaction('rw', db.wines, db.outbox, async () => {
    const wine = await db.wines.get(id);
    if (wine) {
      const cloudId = await ensureWineCloudId(wine);
      const placements: WinePlacement[] = [...(wine.placements ?? [])];
      if (placements.length === 0) {
        if (delta > 0) placements.push({ quantity: delta });
      } else {
        const first = placements[0];
        const next = Math.max(0, first.quantity + delta);
        // Siste flaske fjerna: plasseringa forsvinn i staden for å stå att med 0.
        if (next === 0) placements.splice(0, 1);
        else placements[0] = { ...first, quantity: next };
      }
      await db.wines.update(id, { placements, updatedAt: new Date().toISOString() });
      await queueUpsert('wine', cloudId);
    }
  });
}

/**
 * Justerer antall flasker for ei bestemt plassering (indeks i placements[]).
 * Brukt i vindetaljane der kvar stad har sine eigen kontrollar.
 */
export async function adjustPlacementQuantity(
  wineId: number,
  index: number,
  delta: number,
): Promise<void> {
  await db.transaction('rw', db.wines, db.outbox, async () => {
    const wine = await db.wines.get(wineId);
    if (!wine) return;
    const placements: WinePlacement[] = [...(wine.placements ?? [])];
    if (index < 0 || index >= placements.length) return;
    const cloudId = await ensureWineCloudId(wine);
    const next = Math.max(0, placements[index].quantity + delta);
    // Siste flaske fjerna: plasseringa forsvinn i staden for å stå att med 0.
    if (next === 0) placements.splice(index, 1);
    else placements[index] = { ...placements[index], quantity: next };
    await db.wines.update(wineId, { placements, updatedAt: new Date().toISOString() });
    await queueUpsert('wine', cloudId);
  });
}

/** Legg til ei ny plassering (stad + antall) for ein vin. */
export async function addPlacement(
  wineId: number,
  placeId: number | undefined,
  quantity: number,
): Promise<void> {
  await db.transaction('rw', db.wines, db.outbox, async () => {
    const wine = await db.wines.get(wineId);
    if (!wine) return;
    const cloudId = await ensureWineCloudId(wine);
    const placements: WinePlacement[] = [
      ...(wine.placements ?? []),
      { placeId, quantity: Math.max(0, quantity) },
    ];
    await db.wines.update(wineId, { placements, updatedAt: new Date().toISOString() });
    await queueUpsert('wine', cloudId);
  });
}

/** Fjerner ei plassering (indeks i placements[]) frå ein vin. */
export async function removePlacement(wineId: number, index: number): Promise<void> {
  await db.transaction('rw', db.wines, db.outbox, async () => {
    const wine = await db.wines.get(wineId);
    if (!wine) return;
    const placements: WinePlacement[] = [...(wine.placements ?? [])];
    if (index < 0 || index >= placements.length) return;
    placements.splice(index, 1);
    const cloudId = await ensureWineCloudId(wine);
    await db.wines.update(wineId, { placements, updatedAt: new Date().toISOString() });
    await queueUpsert('wine', cloudId);
  });
}

export async function findByBarcode(barcode: string): Promise<Wine | undefined> {
  return db.wines.where('barcode').equals(barcode).first();
}

export async function clearAll(): Promise<void> {
  await db.transaction('rw', db.wines, db.locations, db.outbox, async () => {
    await db.wines.clear();
    await db.locations.clear();
    await db.outbox.clear();
  });
}

export async function addLocation(name: string): Promise<number> {
  const now = new Date().toISOString();
  const cloudId = newCloudId();
  const id = await db.locations.add({ name: name.trim(), cloudId, createdAt: now, updatedAt: now });
  await queueUpsert('location', cloudId);
  return id;
}

export async function renameLocation(id: number, name: string): Promise<void> {
  const loc = await db.locations.get(id);
  if (!loc) return;
  const cloudId = await ensureLocationCloudId(loc);
  await db.locations.update(id, { name: name.trim(), updatedAt: new Date().toISOString() });
  await queueUpsert('location', cloudId);
}

/**
 * Sletter et sted. Plasseringa på det sletta stedet blir «Ikke angitt» med
 * antallet intakt (samanslått med eventuelle andre ufordelte plasseringar),
 * slik at flaskene ikkje gjekk tapt.
 */
export async function deleteLocation(id: number): Promise<void> {
  await db.transaction('rw', db.locations, db.wines, db.outbox, async () => {
    const loc = await db.locations.get(id);
    const allWines = await db.wines.toArray();
    const affected = allWines.filter((w) => (w.placements ?? []).some((p) => p.placeId === id));
    if (affected.length > 0) {
      const updated: Wine[] = [];
      for (const w of affected) {
        const placements: WinePlacement[] = [];
        let unassignedQty = 0;
        for (const p of w.placements ?? []) {
          if (p.placeId === id) {
            unassignedQty += p.quantity;
          } else {
            placements.push({ ...p });
          }
        }
        if (unassignedQty > 0) {
          const existingUnassigned = placements.find((p) => p.placeId == null);
          if (existingUnassigned) {
            existingUnassigned.quantity += unassignedQty;
          } else {
            placements.push({ quantity: unassignedQty });
          }
        }
        const wine: Wine = { ...w, placements };
        if (!wine.cloudId) wine.cloudId = newCloudId();
        updated.push(wine);
        await queueUpsert('wine', wine.cloudId);
      }
      await db.wines.bulkPut(updated);
    }
    await db.locations.delete(id);
    if (loc?.cloudId) await queueDelete('location', loc.cloudId);
  });
}

const PREDEFINED_CLEANUP_KEY = 'fjellvin.predefinedLocationsRemoved';

/** Steder appen auto-opprettet i eldre versjoner – skal ikke finnes lenger. */
const PREDEFINED_LOCATION_NAMES = ['Myrland', 'Mykland', 'Fornebu', 'Spangereid'];

/**
 * Engangsopprydding: fjerner de forhåndsdefinerte stedene fra eldre
 * versjoner. Steder er nå kun brukerdefinerte (Innstillinger → Steder).
 * Viner som lå på et av de gamle stedene blir «Ikke angitt».
 */
export async function removePredefinedLocations(): Promise<void> {
  try {
    if (localStorage.getItem(PREDEFINED_CLEANUP_KEY)) return;
    for (const name of PREDEFINED_LOCATION_NAMES) {
      const matches = await db.locations.where('name').equals(name).toArray();
      for (const loc of matches) {
        if (loc.id != null) await deleteLocation(loc.id);
      }
    }
    localStorage.setItem(PREDEFINED_CLEANUP_KEY, '1');
  } catch {
    // ignorer (f.eks. privat nettlesermodus)
  }
}

/**
 * Sikrer at alle viner og stader har cloudId. Første synkronisering gjev dei
 * ein UUID no, slik at heile kjelleren kan lastast opp.
 */
export async function ensureAllCloudIds(): Promise<void> {
  const wines = await db.wines.toArray();
  for (const w of wines) {
    if (!w.cloudId && w.id != null) await db.wines.update(w.id, { cloudId: newCloudId() });
  }
  const locations = await db.locations.toArray();
  for (const l of locations) {
    if (!l.cloudId && l.id != null) await db.locations.update(l.id, { cloudId: newCloudId() });
  }
}

/**
 * Køer alle viner og stader som oppserts. Brukt ved første synkronisering for
 * å laste opp heile den lokale kjelleren til CloudKit. Idempotent: allereie
 * ventande oppserts blir ikkje dupliserte.
 */
export async function enqueueAllForSync(): Promise<void> {
  const wines = await db.wines.toArray();
  for (const w of wines) if (w.cloudId) await queueUpsert('wine', w.cloudId);
  const locations = await db.locations.toArray();
  for (const l of locations) if (l.cloudId) await queueUpsert('location', l.cloudId);
}