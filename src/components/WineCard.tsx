import { Link } from 'react-router-dom';
import type { Wine } from '../types/wine';
import { wineTypeLabel, wineTypeColor, totalQuantity } from '../types/wine';
import { formatNOK } from '../lib/format';
import { adjustQuantity } from '../db/database';
import WineImage from './WineImage';
import QuantityControl from './QuantityControl';
import { IconMapPin } from './Icons';

export default function WineCard({ wine }: { wine: Wine }) {
  const handleAdjust = (delta: number) => {
    if (wine.id !== undefined) void adjustQuantity(wine.id, delta);
  };
  // Tal på ulike stader vinen finst på (brukt for å vise «På N steder»).
  const placeCount = new Set(
    (wine.placements ?? []).map((p) => p.placeId).filter((id) => id != null),
  ).size;

  return (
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
  );
}