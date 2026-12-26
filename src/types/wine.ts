export type WineType =
  | 'rodvin'
  | 'hvitvin'
  | 'rosevin'
  | 'mousserende'
  | 'dessertvin'
  | 'sterkvin'
  | 'anneat';

export interface WineTypeMeta {
  value: WineType;
  label: string;
  color: string;
}

export const WINE_TYPES: WineTypeMeta[] = [
  { value: 'rodvin', label: 'Rødvin', color: '#9f1239' },
  { value: 'hvitvin', label: 'Hvitvin', color: '#ca8a04' },
  { value: 'rosevin', label: 'Rosé', color: '#db2777' },
  { value: 'mousserende', label: 'Musserende', color: '#eab308' },
  { value: 'dessertvin', label: 'Dessertvin', color: '#b45309' },
  { value: 'sterkvin', label: 'Sterkvin', color: '#92400e' },
  { value: 'anneat', label: 'Annet', color: '#57534e' },
];

const TYPE_MAP = new Map(WINE_TYPES.map((t) => [t.value, t]));

export function wineTypeLabel(t?: WineType | string): string {
  if (!t) return 'Ukjent type';
  return TYPE_MAP.get(t as WineType)?.label ?? 'Ukjent type';
}

export function wineTypeColor(t?: WineType | string): string {
  if (!t) return '#57534e';
  return TYPE_MAP.get(t as WineType)?.color ?? '#57534e';
}

/**
 * Éin stad ein vin kan lagrast på, med eigen antall flasker.
 * `placeId` er undefined når vinen ligg «Ikke angitt» (ikkje knytt til eit stad).
 */
export interface WinePlacement {
  /** ID på stedet (locations). Undefined = «Ikke angitt». */
  placeId?: number;
  /** Flaskeantal på dette stedet. */
  quantity: number;
}

/** Ein vinflaske i kjelleren. */
export interface Wine {
  id?: number;
  /** Globalement unik identitet (UUID) brukt av CloudKit ved deling. */
  cloudId?: string;
  name: string;
  producer?: string;
  vintage?: string;
  wineType?: WineType;
  grapes?: string;
  region?: string;
  country?: string;
  alcohol?: number;
  /** Kjøpspris per flaske i NOK. */
  price?: number;
  /**
   * Stader vinen finst på, med eigen antall per stad. Same vin kan dermed ligge
   * fleire stader samtidig. Samla antall = summen av alle placement.quantity.
   */
  placements: WinePlacement[];
  /** Hylle / kasse i kjelleren (fri tekst). */
  location?: string;
  barcode?: string;
  articleNumber?: string;
  /**lenk til produktssida i Vinmonopolet. */
  productUrl?: string;
  /** Bilete-URL (t.d. frå Vinmonopolet). */
  imageUrl?: string;
  /** Lokalt eigen foto lagret som base64. */
  photoData?: string;
  notes?: string;
  /** Personlig kommentar (historikk). */
  comment?: string;
  rating?: number;
  /** Når vinen sist ble vurdert (ISO-dato). */
  ratedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Samna tal på flasker på tvers av alle stadane vinen ligg på. */
export function totalQuantity(w: Wine): number {
  return (w.placements ?? []).reduce((sum, p) => sum + (p.quantity ?? 0), 0);
}

/** Et sted viner oppbevares (f.eks. «Hyttakjelleren», «Stuehyllen»). */
export interface Location {
  id?: number;
  /** Globalement unik identitet (UUID) brukt av CloudKit ved deling. */
  cloudId?: string;
  name: string;
  createdAt: string;
  /** Sist oppdatert (ISO-dato) – brukt til synk-konfliktløysing. */
  updatedAt?: string;
}

/** Normalisert produkt fra Vinmonopolet (via worker). */
export interface VinmonopoletProduct {
  articleNumber: string;
  name: string;
  producer?: string;
  vintage?: string;
  wineType?: WineType;
  region?: string;
  subRegion?: string;
  country?: string;
  alcohol?: number;
  price?: number;
  imageUrl?: string;
  volume?: number;
  productUrl?: string;
}