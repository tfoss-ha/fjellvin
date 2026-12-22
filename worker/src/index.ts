/**
 * FjellVin – Vinmonopolet-proxy (Cloudflare Worker)
 *
 * Proxy for Vinmonopolets nettside-endepunkter. Tjenesten finnes fordi
 * Vinmonopolets API-svar ikke tillater direkte kall fra nettlesere (CORS).
 *
 * Endepunkter:
 *   GET /health            → { ok: true }
 *   GET /search?q=<q>&max=<n>  → { products: [...] }
 *   GET /barcode/:ean      → { product: {...} | null }
 */

const VM_BASE = 'https://www.vinmonopolet.no/vmpws/v2/vmp/products';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 time

/** Map Vinmonopolets kategorikode til appens vintype. */
const CATEGORY_MAP: Record<string, string> = {
  rødvin: 'rodvin',
  hvitvin: 'hvitvin',
  rosévin: 'rosevin',
  musserende_vin: 'mousserende',
  perlende_vin: 'mousserende',
  sterkvin: 'sterkvin',
  brennevin: 'sterkvin',
};

interface RawProduct {
  code?: string | number;
  name?: string;
  alcohol?: { value?: number };
  price?: { value?: number };
  volume?: { value?: number };
  district?: { name?: string };
  sub_District?: { name?: string };
  main_category?: { code?: string; name?: string };
  main_country?: { name?: string };
  images?: Array<{ format?: string; url?: string }>;
  url?: string;
}

interface NormalizedProduct {
  articleNumber: string;
  name: string;
  vintage?: string;
  wineType?: string;
  region?: string;
  subRegion?: string;
  country?: string;
  alcohol?: number;
  price?: number;
  imageUrl?: string;
  volume?: number;
  productUrl?: string;
}

function normalize(p: RawProduct | undefined | null): NormalizedProduct | null {
  if (!p || !p.code) return null;

  const name = (p.name ?? '').trim();
  // Finn årgang i produktnavnet (f.eks. "Chablis ... 2025").
  const yearMatch = name.match(/\b(19|20)\d{2}\b/);
  const vintage = yearMatch ? yearMatch[0] : undefined;

  // Velg største bilde som fins; ellers thumbnail.
  const images = Array.isArray(p.images) ? p.images : [];
  const product = images.find((i) => i.format === 'product') ?? images.find((i) => i.url);

  const categoryCode = p.main_category?.code ?? '';

  return {
    articleNumber: String(p.code),
    name,
    vintage,
    wineType: CATEGORY_MAP[categoryCode] ?? 'anneat',
    region: p.district?.name,
    subRegion: p.sub_District?.name,
    country: p.main_country?.name,
    alcohol: typeof p.alcohol?.value === 'number' ? p.alcohol.value : undefined,
    price: typeof p.price?.value === 'number' ? p.price.value : undefined,
    imageUrl: product?.url,
    volume: typeof p.volume?.value === 'number' ? p.volume.value : undefined,
    productUrl: p.url ? `https://www.vinmonopolet.no${p.url}` : undefined,
  };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      'Cache-Control': 'no-store',
    },
  });
}

async function fetchVM(path: string): Promise<Response> {
  // Sjekk hurtigcache (Cache API). Nøkkelen er den fullstelige Vinmonopolet-URL-en.
  const cacheUrl = `${VM_BASE}${path}`;
  const cache = await caches.open('fjellvin');
  const cached = await cache.match(cacheUrl);
  if (cached) {
    const cachedAt = Number(cached.headers.get('X-Cached-At') ?? 0);
    if (Date.now() - cachedAt < CACHE_TTL_MS) {
      const body = await cached.text();
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }
  }

  const res = await fetch(`${VM_BASE}${path}`, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'nb-NO,nb;q=0.9',
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    },
  });

  if (!res.ok) {
    // 404 fra barCodeSearch betyr bare "ikke funnet" – returner tom JSON.
    if (res.status === 404) {
      return json({ product: null, products: [] });
    }
    return json({ error: `Vinmonopolet svarte ${res.status}` }, 502);
  }

  const data = await res.json();
  const response = json(data);
  // Lagre i cache med tidsstempel.
  const toCache = new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json', 'X-Cached-At': String(Date.now()) },
  });
  await cache.put(cacheUrl, toCache);
  return response;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== 'GET') {
      return json({ error: 'Metoden støttes ikke' }, 405);
    }

    if (url.pathname === '/health' || url.pathname === '/') {
      return json({ ok: true, service: 'fjellvin-proxy' });
    }

    if (url.pathname === '/search') {
      const q = (url.searchParams.get('q') ?? '').trim();
      const max = Math.min(Math.max(Number(url.searchParams.get('max') ?? 12) || 12, 1), 30);
      if (!q) return json({ error: 'Mangler søkeord (q)' }, 400);

      const path = `/search?query=${encodeURIComponent(q)}&size=${max}`;
      const res = await fetchVM(path);
      const data = (await res.json()) as { products?: RawProduct[] };
      const products = (data.products ?? [])
        .map(normalize)
        .filter((p): p is NormalizedProduct => p !== null)
        .slice(0, max);
      return json({ products });
    }

    const barcodeMatch = url.pathname.match(/^\/barcode\/(\d{6,14})$/);
    if (barcodeMatch) {
      const ean = barcodeMatch[1];
      const res = await fetchVM(`/barCodeSearch/${ean}`);
      const data = (await res.json()) as { product?: RawProduct } & RawProduct;
      // Endpointet kan svare med {product: ...} eller direkte produktobjekt.
      const raw = data.product ?? (data.code ? (data as RawProduct) : null);
      return json({ product: normalize(raw) });
    }

    return json({ error: 'Ukjent endepunkt' }, 404);
  },
};