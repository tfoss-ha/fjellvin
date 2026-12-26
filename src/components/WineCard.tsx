import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Wine, Location } from '../types/wine';
import { wineTypeLabel, wineTypeColor, totalQuantity } from '../types/wine';
import { formatNOK } from '../lib/format';
import { adjustQuantity, adjustPlacementQuantity } from '../db/database';
import WineImage from './WineImage';
import QuantityControl from './QuantityControl';
import { IconMapPin } from './Icons';

export default function WineCard({ wine, locations }: { wine: Wine; locations: Location[] }) {
  const [pendingDelta, setPendingDelta] = useState<number | null>(null);
  const placements = wine.placements ?? [];

  const placeName = (placeId?: number) =>
    placeId != null ? locations.find((l) => l.id === placeId)?.name : 'Ikke angitt';

  const handleAdjust = (delta: number) => {
    if (wine.id === undefined) return;
    // Fleire stader: spyrr kva stad endringa gjeld. Elles verkar vi direkte.
    if (placements.length > 1) {
      setPendingDelta(delta);
    } else {
      void adjustQuantity(wine.id, delta);
    }
  };

  const handlePick = (index: number) => {
    if (wine.id === undefined || pendingDelta === null) return;
    void adjustPlacementQuantity(wine.id, index, pendingDelta);
    setPendingDelta(null);
  };

  // Tal på ulike stader vinen finst på (brukt for å vise «På N steder»).
  const placeCount = new Set(
    placements.map((p) => p.placeId).filter((id) => id != null),
  ).size;

  return (
    <>
      <div className="flex items-center gap-3 rounded-xl border border-stone-800 bg-stone-900 p-3">
        <Link to={`/vin/${wine.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          <WineImage
            src={wine.imageUrl}
            photoData={wine.photoData}
            alt={wine.name}
            className="h-16 w-12 flex-shrink-0 rounded-lg"
            iconClassName="h-6 w-6"
          />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-semibold text-stone-100">{wine.name}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-stone-400">
              {wine.vintage && <span>{wine.vintage}</span>}
              {wine.vintage && wine.wineType && <span className="text-stone-600">·</span>}
              {wine.wineType && (
                <span className="flex items-center gap-1">
                  <span
                    className="h-2 w-2 flex-shrink-0 rounded-full"
                    style={{ backgroundColor: wineTypeColor(wine.wineType) }}
                  />
                  {wineTypeLabel(wine.wineType)}
                </span>
              )}
            </p>
            {(wine.region || wine.producer) && (
              <p className="truncate text-xs text-stone-500">
                {[wine.region, wine.producer].filter(Boolean).join(' · ')}
              </p>
            )}
            {placeCount > 1 && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500">
                <IconMapPin className="h-3 w-3 flex-shrink-0" /> På {placeCount} steder
              </p>
            )}
          </div>
        </Link>
        <div className="flex flex-shrink-0 flex-col items-end gap-2">
          {wine.price !== undefined && wine.price > 0 && (
            <span className="text-sm font-medium text-stone-300">{formatNOK(wine.price)}</span>
          )}
          <QuantityControl quantity={totalQuantity(wine)} onAdjust={handleAdjust} compact />
        </div>
      </div>

      {pendingDelta !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
          onClick={() => setPendingDelta(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl bg-stone-900 p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">Hvilket sted?</h2>
            <p className="mt-1 truncate text-sm text-stone-400">
              {wine.name} · {pendingDelta > 0 ? '+1' : '−1'} flaske
            </p>
            <div className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
              {placements.map((p, i) => {
                const disabled = pendingDelta < 0 && p.quantity <= 0;
                const next = Math.max(0, p.quantity + pendingDelta);
                return (
                  <button
                    key={i}
                    disabled={disabled}
                    onClick={() => handlePick(i)}
                    className="flex w-full items-center justify-between rounded-xl border border-stone-700 p-3.5 text-left transition active:scale-[0.98] disabled:opacity-40"
                  >
                    <span className="text-stone-100">{placeName(p.placeId)}</span>
                    <span className="text-sm tabular-nums text-stone-400">
                      {p.quantity} → {next}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setPendingDelta(null)}
              className="mt-4 w-full rounded-xl border border-stone-700 py-2.5 text-stone-200"
            >
              Avbryt
            </button>
          </div>
        </div>
      )}
    </>
  );
}