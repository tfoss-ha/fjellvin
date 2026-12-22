import { db, clearAll } from '../db/database';
import type { Wine } from '../types/wine';

const APP_TAG = 'FjellVin';
const SCHEMA_VERSION = 1;

export interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  wines: Wine[];
}

export async function buildBackup(): Promise<BackupFile> {
  const wines = await db.wines.orderBy('updatedAt').reverse().toArray();
  return {
    app: APP_TAG,
    version: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    wines,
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
 * Importer viner fra a backup-fil. Viner med same strekkode som fins fra før
 * blir hoppet over (med mindre mergeByBarcode er false).
 */
export async function importBackup(json: string, opts?: { replace?: boolean }): Promise<ImportResult> {
  let data: BackupFile;
  try {
    data = JSON.parse(json) as BackupFile;
  } catch {
    throw new Error('Filen er ikkje gyldig JSON.');
  }
  if (data.app !== APP_TAG || !Array.isArray(data.wines)) {
    throw new Error('Filen ser ikkje ut til å vere ei FjellVin-backup.');
  }

  if (opts?.replace) {
    await clearAll();
    const cleaned = data.wines.map((w) => {
      const { id: _id, ...rest } = w;
      return rest as Wine;
    });
    await db.wines.bulkAdd(cleaned);
    return { added: cleaned.length, skipped: 0 };
  }

  // Merge: hoppe over same strekkode
  let added = 0;
  let skipped = 0;
  const existingBarcodes = new Set(
    (await db.wines.toArray()).map((w) => w.barcode).filter(Boolean) as string[],
  );

  await db.transaction('rw', db.wines, async () => {
    for (const w of data.wines) {
      const { id: _id, ...rest } = w;
      if (rest.barcode && existingBarcodes.has(rest.barcode)) {
        skipped++;
        continue;
      }
      await db.wines.add(rest as Wine);
      if (rest.barcode) existingBarcodes.add(rest.barcode);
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