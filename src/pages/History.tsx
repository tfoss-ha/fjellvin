import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../db/database';
import type { Wine } from '../types/wine';
import { formatDate } from '../lib/format';
import WineImage from '../components/WineImage';
import RatingStars from '../components/RatingStars';
import { IconWine } from '../components/Icons';

/**
 * Sortering: vurderte viner først (nyeste vurdering øverst),
 * resten etter sist oppdatert. Viner med stjerner fra før av
 * (uten ratedAt) grupperes som vurderte via updatedAt.
 */
function byHistory(a: Wine, b: Wine): number {
  const aRated = (a.rating ?? 0) > 0 || Boolean(a.ratedAt);
  const bRated = (b.rating ?? 0) > 0 || Boolean(b.ratedAt);
  if (aRated !== bRated) return aRated ? -1 : 1;
  const at = a.ratedAt ?? a.updatedAt;
  const bt = b.ratedAt ?? b.updatedAt;
  return bt.localeCompare(at);
}

export default function History() {
  const wines = useLiveQuery(() => db.wines.toArray(), []) ?? [];
  const sorted = useMemo(() => [...wines].sort(byHistory), [wines]);

  return (
    <div className="p-4">
      <header className="mb-4">
        <h1 className="text-2xl font-bold">Historikk</h1>
        <p className="mt-0.5 text-sm text-stone-400">Vinene du har hatt – med stjerner og kommentarer</p>
      </header>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <IconWine className="h-10 w-10 text-stone-700" />
          <p className="text-stone-500">Ingen viner ennå.</p>
          <p className="text-sm text-stone-600">
            Skann eller registrer viner – så kan du vurdere og kommentere her.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sorted.map((w) => (
            <Link
              key={w.id}
              to={`/vin/${w.id}`}
              className="block rounded-xl border border-stone-800 bg-stone-900 p-3 transition active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <WineImage
                  src={w.imageUrl}
                  photoData={w.photoData}
                  alt={w.name}
                  className="h-14 w-11 flex-shrink-0 rounded-lg"
                  iconClassName="h-5 w-5"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold text-stone-100">{w.name}</h3>
                  {(w.producer || w.vintage) && (
                    <p className="truncate text-sm text-stone-400">
                      {[w.producer, w.vintage].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <div className="mt-1 flex items-center gap-2">
                    <RatingStars rating={w.rating ?? 0} size="sm" />
                    {w.ratedAt && (
                      <span className="text-xs text-stone-500">Vurdert {formatDate(w.ratedAt)}</span>
                    )}
                  </div>
                </div>
              </div>
              {w.comment && (
                <p className="mt-2 line-clamp-2 border-t border-stone-800 pt-2 text-sm text-stone-300">
                  {w.comment}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}