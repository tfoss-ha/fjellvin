import type { VinmonopoletProduct } from '../types/wine';
import { getWorkerUrl } from './settings';

function base(): string {
  const url = getWorkerUrl();
  if (!url) throw new Error('Vinmonopolet-tilkobling er ikke konfigurert. Gå til Innstillinger og lim inn worker-URL.');
  return url;
}

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Forespørsel feilet (${res.status}).`);
  return (await res.json()) as T;
}

/** Søk i Vinmonopolet via workeren. */
export async function searchVinmonopolet(query: string, maxResults = 12): Promise<VinmonopoletProduct[]> {
  const data = await getJSON<{ products: VinmonopoletProduct[] }>(
    `${base()}/search?q=${encodeURIComponent(query)}&max=${maxResults}`,
  );
  return Array.isArray(data.products) ? data.products : [];
}

/** Slå opp én strekkode (EAN) via workeren. Returnerer null hvis ikke funnet. */
export async function lookupBarcode(ean: string): Promise<VinmonopoletProduct | null> {
  const data = await getJSON<{ product: VinmonopoletProduct | null }>(
    `${base()}/barcode/${encodeURIComponent(ean)}`,
  );
  return data.product ?? null;
}