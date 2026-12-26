import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../db/database';
import { WINE_TYPES, totalQuantity, type WineType } from '../types/wine';
import WineCard from '../components/WineCard';
import Chip from '../components/Chip';
import { IconPlus, IconSearch } from '../components/Icons';

type SortKey = 'name' | 'updated' | 'quantity';

export default function WineList() {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('name');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Stad- og typefilter ligg i URL-en, slik at Oversikt kan lenkje hit med valt filter.
  const typeFilter = (searchParams.get('type') as WineType | null) ?? 'alle';
  const placeParam = searchParams.get('sted');
  const placeFilter: number | 'alle' | 'none' =
    placeParam === 'none'
      ? 'none'
      : placeParam != null && Number.isFinite(Number(placeParam))
        ? Number(placeParam)
        : 'alle';

  const setTypeFilter = (t: WineType | 'alle') => {
    const next = new URLSearchParams(searchParams);
    if (t === 'alle') next.delete('type');
    else next.set('type', t);
    setSearchParams(next, { replace: true });
  };
  const setPlaceFilter = (p: number | 'alle' | 'none') => {
    const next = new URLSearchParams(searchParams);
    if (p === 'alle') next.delete('sted');
    else if (p === 'none') next.set('sted', 'none');
    else next.set('sted', String(p));
    setSearchParams(next, { replace: true });
  };

  const wines = useLiveQuery(() => db.wines.toArray(), []) ?? [];
  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];
  const hasUnassigned = wines.some((w) => (w.placements ?? []).some((p) => p.placeId == null));

  const filtered = useMemo(() => {
    let list = wines;
    if (typeFilter !== 'alle') list = list.filter((w) => w.wineType === typeFilter);
    // Ein vin kan ligge fleire stader; han visst når ei av plasseringane treffer.
    if (placeFilter === 'none')
      list = list.filter((w) => (w.placements ?? []).some((p) => p.placeId == null));
    else if (placeFilter !== 'alle')
      list = list.filter((w) => (w.placements ?? []).some((p) => p.placeId === placeFilter));
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((w) =>
        [w.name, w.producer, w.region, w.grapes, w.country, w.vintage]
          .filter(Boolean)
          .some((f) => (f as string).toLowerCase().includes(q)),
      );
    }
    const sorted = [...list];
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'nb'));
    else if (sort === 'quantity') sorted.sort((a, b) => totalQuantity(b) - totalQuantity(a));
    else sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return sorted;
  }, [wines, query, typeFilter, placeFilter, sort]);

  return (
    <div className="p-4" style={{ paddingBottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}>
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Viner</h1>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className="rounded-lg border border-stone-700 bg-stone-900 px-2 py-1.5 text-sm text-stone-200"
          aria-label="Sorter"
        >
          <option value="name">Navn</option>
          <option value="updated">Sist registrert</option>
          <option value="quantity">Antall</option>
        </select>
      </header>

      <div className="relative mb-3">
        <IconSearch className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Søk på navn, produsent, region…"
          className="w-full rounded-xl border border-stone-800 bg-stone-900 py-3 pl-10 pr-3 text-stone-100 placeholder-stone-500 focus:border-wine focus:outline-none"
        />
      </div>

      {locations.length > 0 && (
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          <Chip active={placeFilter === 'alle'} onClick={() => setPlaceFilter('alle')}>
            Alle steder
          </Chip>
          {locations.map((loc) => (
            <Chip key={loc.id} active={placeFilter === loc.id} onClick={() => setPlaceFilter(loc.id!)}>
              {loc.name}
            </Chip>
          ))}
          {hasUnassigned && (
            <Chip active={placeFilter === 'none'} onClick={() => setPlaceFilter('none')}>
              Uten sted
            </Chip>
          )}
        </div>
      )}

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <Chip active={typeFilter === 'alle'} onClick={() => setTypeFilter('alle')}>
          Alle
        </Chip>
        {WINE_TYPES.map((t) => (
          <Chip key={t.value} active={typeFilter === t.value} onClick={() => setTypeFilter(t.value)}>
            {t.label}
          </Chip>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-stone-500">
          {wines.length === 0 ? 'Ingen viner ennå.' : 'Ingen treff.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((w) => (
            <WineCard key={w.id} wine={w} locations={locations} />
          ))}
        </div>
      )}

      <button
        onClick={() => navigate('/vin/ny')}
        className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-wine text-white shadow-lg shadow-wine/40 transition active:scale-95"
        style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        aria-label="Registrer ny vin"
      >
        <IconPlus className="h-7 w-7" />
      </button>
    </div>
  );
}