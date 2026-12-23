import Dexie, { type Table } from 'dexie';
import type { Wine, Location } from '../types/wine';

export class FjellVinDB extends Dexie {
  wines!: Table<Wine, number>;
  locations!: Table<Location, number>;

  constructor() {
    super('FjellVinDB');
    this.version(1).stores({
      wines: '++id, name, wineType, country, region, vintage, barcode, updatedAt',
    });
    this.version(2).stores({
      wines: '++id, name, wineType, country, region, vintage, barcode, updatedAt, placeId',
      locations: '++id, name',
    });
  }
}

export const db = new FjellVinDB();

export type NewWine = Omit<Wine, 'id' | 'createdAt' | 'updatedAt'>;

export async function addWine(wine: NewWine): Promise<number> {
  const now = new Date().toISOString();
  return db.wines.add({ ...wine, createdAt: now, updatedAt: now });
}

export async function updateWine(id: number, changes: Partial<Wine>): Promise<void> {
  await db.wines.update(id, { ...changes, updatedAt: new Date().toISOString() });
}

export async function deleteWine(id: number): Promise<void> {
  await db.wines.delete(id);
}

/** Øk eller reduser antall flasker (goer aldri under 0). */
export async function adjustQuantity(id: number, delta: number): Promise<void> {
  await db.transaction('rw', db.wines, async () => {
    const wine = await db.wines.get(id);
    if (wine) {
      const next = Math.max(0, wine.quantity + delta);
      await db.wines.update(id, { quantity: next, updatedAt: new Date().toISOString() });
    }
  });
}

export async function findByBarcode(barcode: string): Promise<Wine | undefined> {
  return db.wines.where('barcode').equals(barcode).first();
}

export async function clearAll(): Promise<void> {
  await db.transaction('rw', db.wines, db.locations, async () => {
    await db.wines.clear();
    await db.locations.clear();
  });
}

export async function addLocation(name: string): Promise<number> {
  return db.locations.add({ name: name.trim(), createdAt: new Date().toISOString() });
}

export async function renameLocation(id: number, name: string): Promise<void> {
  await db.locations.update(id, { name: name.trim() });
}

/** Sletter et sted. Viner på stedet blir «Ikke angitt». */
export async function deleteLocation(id: number): Promise<void> {
  await db.transaction('rw', db.locations, db.wines, async () => {
    const affected = await db.wines.where('placeId').equals(id).toArray();
    if (affected.length > 0) {
      await db.wines.bulkPut(
        affected.map(({ placeId: _placeId, ...rest }) => rest as Wine),
      );
    }
    await db.locations.delete(id);
  });
}

/** Standardsteder som opprettes ved første oppstart. */
export const DEFAULT_LOCATIONS = ['Myrland', 'Fornebu', 'Spangereid'];

const SEEDED_KEY = 'fjellvin.seededLocations';
const RENAMED_KEY = 'fjellvin.renamedMyklandToMyrland';

/**
 * Oppretter standardstedene første gang appen åpnes.
 * Har brukeren allerede laget egne steder, gjøres ingenting.
 */
export async function ensureDefaultLocations(): Promise<void> {
  try {
    // Engangsretting: «Mykland» var en skrivefeil i v0.2.1 – hei til «Myrland».
    if (!localStorage.getItem(RENAMED_KEY)) {
      localStorage.setItem(RENAMED_KEY, '1');
      const wrong = await db.locations.where('name').equals('Mykland').toArray();
      for (const loc of wrong) {
        if (loc.id != null) await renameLocation(loc.id, 'Myrland');
      }
    }
    if (localStorage.getItem(SEEDED_KEY)) return;
    localStorage.setItem(SEEDED_KEY, '1');
    const count = await db.locations.count();
    if (count > 0) return;
    for (const name of DEFAULT_LOCATIONS) {
      await addLocation(name);
    }
  } catch {
    // ignorer (f.eks. privat nettlesermodus)
  }
}