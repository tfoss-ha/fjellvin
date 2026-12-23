import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from '../db/database';
import { WINE_TYPES, type WineType } from '../types/wine';
import WineCard from '../components/WineCard';
import { IconPlus, IconSearch } from '../components/Icons';

type SortKey = 'name' | 'updated' | 'quantity';

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex-shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
        active ? 'bg-wine text-white' : 'bg-stone-800 text-stone-300'
      }`}
    >
      {children}
    </button>
  );
}

export default function WineList() {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<WineType | 'alle'>('alle');
  const [placeFilter, setPlaceFilter] = useState<number | 'alle' | 'none'>('alle');
  const [sort, setSort] = useState<SortKey>('name');
  const navigate = useNavigate();

  const wines = useLiveQuery(() => db.wines.toArray(), []) ?? [];
  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];
  const hasUnassigned = wines.some((w) => w.placeId == null);

  const filtered = useMemo(() => {
    let list = wines;
    if (typeFilter !== 'alle') list = list.filter((w) => w.wineType === typeFilter);
    if (placeFilter === 'none') list = list.filter((w) => w.placeId == null);
    else if (placeFilter !== 'alle') list = list.filter((w) => w.placeId === placeFilter);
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
    else if (sort === 'quantity') sorted.sort((a, b) => b.quantity - a.quantity);
    else sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return sorted;
  }, [wines, query, typeFilter, placeFilter, sort]);

  return (
    <div className="p-4">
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
            <WineCard key={w.id} wine={w} />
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