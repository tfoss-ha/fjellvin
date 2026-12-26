import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../db/database';
import { WINE_TYPES, totalQuantity, type Wine } from '../types/wine';
import { formatNOK, formatNumber } from '../lib/format';
import { isTotalHidden, setTotalHidden } from '../lib/settings';
import { IconPlus, IconWine, IconEye, IconEyeOff } from '../components/Icons';

interface Stats {
  totalBottles: number;
  totalValue: number;
  uniqueCount: number;
  byType: Map<string, number>;
}

interface PlaceStats {
  bottles: number;
  value: number;
}

function computeStats(wines: Wine[]): Stats {
  let totalBottles = 0;
  let totalValue = 0;
  const byType = new Map<string, number>();
  for (const w of wines) {
    const qty = totalQuantity(w);
    totalBottles += qty;
    totalValue += (w.price ?? 0) * qty;
    const t = w.wineType ?? 'anneat';
    byType.set(t, (byType.get(t) ?? 0) + qty);
  }
  return { totalBottles, totalValue, uniqueCount: wines.length, byType };
}

function computeByPlace(wines: Wine[]): Map<number | 'none', PlaceStats> {
  const map = new Map<number | 'none', PlaceStats>();
  for (const w of wines) {
    // Same vin kan ligge fleire stader; kvar plassering tel med for seg.
    for (const p of w.placements ?? []) {
      const key = p.placeId ?? 'none';
      const entry = map.get(key) ?? { bottles: 0, value: 0 };
      entry.bottles += p.quantity;
      entry.value += (w.price ?? 0) * p.quantity;
      map.set(key, entry);
    }
  }
  return map;
}

function StatCard({
  label,
  value,
  big = false,
  action,
}: {
  label: string;
  value: string;
  big?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className="relative rounded-xl border border-stone-800 bg-stone-900 p-4">
      {action && <div className="absolute right-2 top-2">{action}</div>}
      <div className={`font-bold tabular-nums text-wine-light ${big ? 'text-2xl' : 'text-xl'}`}>{value}</div>
      <div className="mt-1 text-xs text-stone-400">{label}</div>
    </div>
  );
}

export default function Dashboard() {
  const wines = useLiveQuery(() => db.wines.toArray(), []) ?? [];
  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];
  const [hideTotal, setHideTotalState] = useState(isTotalHidden());

  const stats = useMemo(() => computeStats(wines), [wines]);
  const byPlace = useMemo(() => computeByPlace(wines), [wines]);
  const maxTypeCount = Math.max(1, ...stats.byType.values());
  const avgPrice = stats.totalBottles > 0 ? Math.round(stats.totalValue / stats.totalBottles) : 0;
  const unassigned = byPlace.get('none');

  const toggleTotal = () => {
    const next = !hideTotal;
    setTotalHidden(next);
    setHideTotalState(next);
  };

  if (wines.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-stone-900 text-wine-light">
          <IconWine className="h-10 w-10" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Kjelleren er tom</h1>
          <p className="mt-1 max-w-xs text-stone-400">
            Registrer din første flaske og få oversikt over vinkjelleren på hytta.
          </p>
        </div>
        <Link
          to="/vin/ny"
          className="flex items-center gap-2 rounded-full bg-wine px-5 py-3 font-medium text-white"
        >
          <IconPlus className="h-5 w-5" /> Registrer vin
        </Link>
      </div>
    );
  }

  const typesWithStock = WINE_TYPES.filter((t) => (stats.byType.get(t.value) ?? 0) > 0);
  const hiddenValue = hideTotal ? '••••' : null;

  return (
    <div className="p-4">
      <header className="mb-5">
        <h1 className="text-2xl font-bold">Kjelleren</h1>
        <p className="text-stone-400">Oversikt over vinkjelleren på hytta</p>
      </header>

      <div className="mb-3 grid grid-cols-2 gap-3">
        <StatCard label="Flasker i kjelleren" value={formatNumber(stats.totalBottles)} big />
        <StatCard
          label="Samlet verdi"
          value={hiddenValue ?? formatNOK(stats.totalValue)}
          big
          action={
            <button
              onClick={toggleTotal}
              className="rounded p-1 text-stone-500 transition active:scale-90"
              aria-label={hideTotal ? 'Vis totalpris' : 'Skjul totalpris'}
            >
              {hideTotal ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
            </button>
          }
        />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3">
        <StatCard label="Unike viner" value={formatNumber(stats.uniqueCount)} />
        <StatCard label="Snittpris per flaske" value={formatNOK(avgPrice)} />
      </div>

      {locations.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-400">
            Per sted
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {locations.map((loc) => {
              const entry = byPlace.get(loc.id!) ?? { bottles: 0, value: 0 };
              return (
                <Link
                  key={loc.id}
                  to={`/viner?sted=${loc.id}`}
                  className="rounded-xl border border-stone-800 bg-stone-900 p-4 transition active:scale-[0.98]"
                >
                  <div className="truncate font-semibold text-stone-100">{loc.name}</div>
                  <div className="mt-1 text-sm text-stone-400">
                    {formatNumber(entry.bottles)} {entry.bottles === 1 ? 'flaske' : 'flasker'}
                  </div>
                  <div className="mt-0.5 text-sm font-medium tabular-nums text-wine-light">
                    {hiddenValue ?? formatNOK(entry.value)}
                  </div>
                </Link>
              );
            })}
            {unassigned && unassigned.bottles > 0 && (
              <Link
                to="/viner?sted=none"
                className="rounded-xl border border-dashed border-stone-700 bg-stone-900/50 p-4 transition active:scale-[0.98]"
              >
                <div className="truncate font-semibold text-stone-400">Ikke angitt</div>
                <div className="mt-1 text-sm text-stone-500">
                  {formatNumber(unassigned.bottles)} {unassigned.bottles === 1 ? 'flaske' : 'flasker'}
                </div>
                <div className="mt-0.5 text-sm font-medium tabular-nums text-stone-400">
                  {hiddenValue ?? formatNOK(unassigned.value)}
                </div>
              </Link>
            )}
          </div>
        </section>
      )}

      {typesWithStock.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-400">
            Fordeling på type
          </h2>
          <div className="space-y-2.5">
            {typesWithStock.map((t) => {
              const count = stats.byType.get(t.value) ?? 0;
              const pct = (count / maxTypeCount) * 100;
              return (
                <Link
                  key={t.value}
                  to={`/viner?type=${t.value}`}
                  className="flex items-center gap-3 transition active:scale-[0.99]"
                >
                  <span className="w-24 flex-shrink-0 text-sm text-stone-300">{t.label}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: t.color }}
                    />
                  </div>
                  <span className="w-8 flex-shrink-0 text-right text-sm tabular-nums text-stone-400">
                    {count}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}