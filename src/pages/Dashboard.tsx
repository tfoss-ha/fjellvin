import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../db/database';
import { WINE_TYPES, type Wine } from '../types/wine';
import { formatNOK, formatNumber } from '../lib/format';
import { IconPlus, IconWine } from '../components/Icons';

interface Stats {
  totalBottles: number;
  totalValue: number;
  uniqueCount: number;
  byType: Map<string, number>;
}

function computeStats(wines: Wine[]): Stats {
  let totalBottles = 0;
  let totalValue = 0;
  const byType = new Map<string, number>();
  for (const w of wines) {
    totalBottles += w.quantity;
    totalValue += (w.price ?? 0) * w.quantity;
    const t = w.wineType ?? 'anneat';
    byType.set(t, (byType.get(t) ?? 0) + w.quantity);
  }
  return { totalBottles, totalValue, uniqueCount: wines.length, byType };
}

function StatCard({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="rounded-xl border border-stone-800 bg-stone-900 p-4">
      <div className={`font-bold tabular-nums text-wine-light ${big ? 'text-2xl' : 'text-xl'}`}>{value}</div>
      <div className="mt-1 text-xs text-stone-400">{label}</div>
    </div>
  );
}

export default function Dashboard() {
  const wines = useLiveQuery(() => db.wines.toArray(), []) ?? [];
  const stats = useMemo(() => computeStats(wines), [wines]);
  const maxTypeCount = Math.max(1, ...stats.byType.values());
  const avgPrice = stats.totalBottles > 0 ? Math.round(stats.totalValue / stats.totalBottles) : 0;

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

  return (
    <div className="p-4">
      <header className="mb-5">
        <h1 className="text-2xl font-bold">Kjelleren</h1>
        <p className="text-stone-400">Oversikt over vinkjelleren på hytta</p>
      </header>

      <div className="mb-3 grid grid-cols-2 gap-3">
        <StatCard label="Flasker i kjelleren" value={formatNumber(stats.totalBottles)} big />
        <StatCard label="Samlet verdi" value={formatNOK(stats.totalValue)} big />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3">
        <StatCard label="Unike viner" value={formatNumber(stats.uniqueCount)} />
        <StatCard label="Snittpris per flaske" value={formatNOK(avgPrice)} />
      </div>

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
                <div key={t.value} className="flex items-center gap-3">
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
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}