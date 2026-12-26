import { db, clearAll } from '../db/database';
import type { Wine, Location, WinePlacement } from '../types/wine';

const APP_TAG = 'FjellVin';
const SCHEMA_VERSION = 4;

export interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  wines: Wine[];
  locations?: Location[];
}

export async function buildBackup(): Promise<BackupFile> {
  const [wines, locations] = await Promise.all([
    db.wines.orderBy('updatedAt').reverse().toArray(),
    db.locations.toArray(),
  ]);
  return {
    app: APP_TAG,
    version: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    wines,
    locations,
  };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

export interface ImportResult {
  added: number;
  skipped: number;
}

/**
 * Importerer steder fra en backup. Steder med samme navn finnes fra før
 * blir sett sammen på, og vi bygger en Karte fra gamlet ID til nytt ID.
 */
async function importLocations(locations: Location[]): Promise<Map<number, number>> {
  const idMap = new Map<number, number>();
  const existing = await db.locations.toArray();
  const nameToId = new Map(existing.map((l) => [l.name.toLowerCase(), l.id!]));

  await db.transaction('rw', db.locations, async () => {
    for (const loc of locations) {
      if (loc.id == null || !loc.name) continue;
      const key = loc.name.toLowerCase();
      const known = nameToId.get(key);
      if (known !== undefined) {
        idMap.set(loc.id, known);
      } else {
        const newId = await db.locations.add({
          name: loc.name,
          createdAt: loc.createdAt ?? new Date().toISOString(),
        });
        idMap.set(loc.id, newId);
        nameToId.set(key, newId);
      }
    }
  });

  return idMap;
}

/**
 * Normaliserer éin vin fra backup til nytt format og mapper steder til nye
 * ID-er. Gamle backupar (før v4) har eins `quantity`/`placeId`; dei blir
 * konverterte til ei eine plassering. Ukjende placeId blir «Ikke angitt».
 */
function remapWine(
  w: Wine & { quantity?: number; placeId?: number },
  idMap: Map<number, number>,
): Wine {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, quantity, placeId, placements, ...rest } = w;
  let ps: WinePlacement[];
  if (Array.isArray(placements) && placements.length > 0) {
    ps = placements.map((p) =>
      p.placeId != null ? { ...p, placeId: idMap.get(p.placeId) } : { ...p },
    );
  } else {
    // Legacy-format: éin stad + éin antall
    ps = [{ placeId: placeId != null ? idMap.get(placeId) : undefined, quantity: quantity ?? 0 }];
  }
  return { ...rest, placements: ps } as Wine;
}

/**
 * Importerer viner fra en backup. Viner med samme strekkode som finnes fra
 * før blir hoppet over (med mindre replace er true).
 */
export async function importBackup(json: string, opts?: { replace?: boolean }): Promise<ImportResult> {
  let data: BackupFile;
  try {
    data = JSON.parse(json) as BackupFile;
  } catch {
    throw new Error('Filen er ikke gyldig JSON.');
  }
  if (data.app !== APP_TAG || !Array.isArray(data.wines)) {
    throw new Error('Filen ser ikke ut til å være en FjellVin-backup.');
  }

  if (opts?.replace) {
    await clearAll();
    const idMap = await importLocations(Array.isArray(data.locations) ? data.locations : []);
    const cleaned = data.wines.map((w) => remapWine(w, idMap));
    await db.wines.bulkAdd(cleaned);
    return { added: cleaned.length, skipped: 0 };
  }

  const idMap = await importLocations(Array.isArray(data.locations) ? data.locations : []);

  // Merge: hoppe over samme strekkode
  let added = 0;
  let skipped = 0;
  const existingBarcodes = new Set(
    (await db.wines.toArray()).map((w) => w.barcode).filter(Boolean) as string[],
  );

  await db.transaction('rw', db.wines, async () => {
    for (const w of data.wines) {
      const cleaned = remapWine(w, idMap);
      if (cleaned.barcode && existingBarcodes.has(cleaned.barcode)) {
        skipped++;
        continue;
      }
      await db.wines.add(cleaned);
      if (cleaned.barcode) existingBarcodes.add(cleaned.barcode);
      added++;
    }
  });

  return { added, skipped };
}

export function downloadBackup(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}