import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, adjustQuantity, updateWine, deleteWine } from '../db/database';
import { wineTypeLabel, wineTypeColor } from '../types/wine';
import { formatNOK, formatDate } from '../lib/format';
import WineImage from '../components/WineImage';
import QuantityControl from '../components/QuantityControl';
import RatingStars from '../components/RatingStars';
import { IconPencil, IconTrash, IconChevronLeft, IconMapPin, IconTag } from '../components/Icons';

function Row({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-1.5 text-stone-400">
        {icon}
        {label}
      </dt>
      <dd className="text-right text-stone-200">{value}</dd>
    </div>
  );
}

/** Redigerbart kommentarfelt som lagres ved eksplisitt Lagre. */
function CommentEditor({ wineId, initial }: { wineId: number; initial?: string }) {
  const [text, setText] = useState(initial ?? '');
  const [saving, setSaving] = useState(false);
  const dirty = text !== (initial ?? '');

  const save = async () => {
    setSaving(true);
    try {
      await updateWine(wineId, { comment: text.trim() || undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-stone-800 bg-stone-900 p-4">
      <h2 className="mb-2 text-sm font-semibold text-stone-400">Kommentar</h2>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-[80px] w-full resize-y rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-stone-100 placeholder-stone-500 focus:border-wine focus:outline-none"
        placeholder="Personlig kommentar, f.eks. «kjøpt på hytta» …"
      />
      {dirty && (
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => setText(initial ?? '')}
            className="flex-1 rounded-lg border border-stone-700 py-2 text-sm text-stone-300"
          >
            Avbryt
          </button>
          <button
            onClick={() => void save()}
            disabled={saving}
            className="flex-1 rounded-lg bg-wine py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Lagrer…' : 'Lagre'}
          </button>
        </div>
      )}
    </div>
  );
}

export default function WineDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const wine = useLiveQuery(async () => {
    if (!id) return null;
    const w = await db.wines.get(Number(id));
    return w ?? null;
  }, [id]);
  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);

  if (wine === undefined) {
    return <div className="p-8 text-center text-stone-400">Laster…</div>;
  }
  if (wine === null || wine.id === undefined) {
    return (
      <div className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-stone-400">Fant ikke vinen.</p>
        <Link to="/viner" className="rounded-full bg-stone-800 px-4 py-2 text-stone-200">
          Tilbake til viner
        </Link>
      </div>
    );
  }

  const wineId = wine.id;
  const totalValue = (wine.price ?? 0) * wine.quantity;
  const placeName =
    wine.placeId != null ? locations.find((l) => l.id === wine.placeId)?.name : undefined;

  const handleDelete = async () => {
    await deleteWine(wineId);
    navigate('/viner', { replace: true });
  };

  const handleMove = async (placeId: number) => {
    await updateWine(wineId, { placeId });
    setMoveOpen(false);
  };

  return (
    <div className="pb-6">
      <div className="relative">
        <WineImage
          src={wine.imageUrl}
          photoData={wine.photoData}
          alt={wine.name}
          className="h-64 w-full"
          iconClassName="h-16 w-16"
        />
        <button
          onClick={() => navigate(-1)}
          className="absolute left-3 top-3 rounded-full bg-black/50 p-2 text-white backdrop-blur"
          aria-label="Tilbake"
          style={{ marginTop: 'env(safe-area-inset-top)' }}
        >
          <IconChevronLeft className="h-6 w-6" />
        </button>
      </div>

      <div className="p-4">
        <h1 className="text-2xl font-bold">{wine.name}</h1>
        {wine.producer && <p className="mt-0.5 text-stone-400">{wine.producer}</p>}

        <div className="mt-3 flex flex-wrap gap-2">
          {wine.wineType && (
            <span className="flex items-center gap-1.5 rounded-full bg-stone-800 px-3 py-1 text-sm text-stone-200">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: wineTypeColor(wine.wineType) }}
              />
              {wineTypeLabel(wine.wineType)}
            </span>
          )}
          {wine.vintage && (
            <span className="rounded-full bg-stone-800 px-3 py-1 text-sm text-stone-200">{wine.vintage}</span>
          )}
          {wine.alcohol !== undefined && (
            <span className="rounded-full bg-stone-800 px-3 py-1 text-sm text-stone-200">{wine.alcohol}%</span>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between rounded-xl border border-stone-800 bg-stone-900 p-4">
          <div>
            <div className="text-sm text-stone-400">Antall flasker</div>
            {wine.price !== undefined && wine.price > 0 && (
              <div className="mt-1 text-sm text-stone-300">
                {formatNOK(wine.price)}/flaske
                {wine.quantity > 0 && (
                  <span className="text-stone-500"> · {formatNOK(totalValue)} totalt</span>
                )}
              </div>
            )}
          </div>
          <QuantityControl quantity={wine.quantity} onAdjust={(d) => void adjustQuantity(wineId, d)} />
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl border border-stone-800 bg-stone-900 p-4">
          <div>
            <div className="text-sm text-stone-400">Vurdering</div>
            {wine.ratedAt && (
              <div className="mt-0.5 text-xs text-stone-500">Vurdert {formatDate(wine.ratedAt)}</div>
            )}
          </div>
          <RatingStars
            rating={wine.rating}
            onChange={(r) =>
              void updateWine(wineId, {
                rating: r,
                ratedAt: r > 0 ? new Date().toISOString() : undefined,
              })
            }
          />
        </div>

        <CommentEditor wineId={wineId} initial={wine.comment} />

        <dl className="mt-3 space-y-2.5 rounded-xl border border-stone-800 bg-stone-900 p-4 text-sm">
          {wine.region && <Row label="Region" value={wine.region} />}
          {wine.country && <Row label="Land" value={wine.country} />}
          {wine.grapes && <Row label="Druer" value={wine.grapes} />}
          {placeName && <Row label="Sted" value={placeName} icon={<IconMapPin className="h-4 w-4" />} />}
          {wine.location && <Row label="Plassering" value={wine.location} />}
          {wine.barcode && (
            <Row label="Strekkode" value={wine.barcode} icon={<IconTag className="h-4 w-4" />} />
          )}
          {wine.articleNumber && <Row label="Artikkelnr." value={wine.articleNumber} />}
          <Row label="Registrert" value={formatDate(wine.createdAt)} />
        </dl>

        <button
          onClick={() => setMoveOpen(true)}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-stone-800 bg-stone-900 py-3 text-sm font-medium text-stone-200"
        >
          <IconMapPin className="h-4 w-4 text-wine-light" /> Flytt til annet sted
        </button>

        {wine.notes && (
          <div className="mt-3 rounded-xl border border-stone-800 bg-stone-900 p-4">
            <h2 className="mb-1 text-sm font-semibold text-stone-400">Smaksnotater</h2>
            <p className="whitespace-pre-wrap text-stone-200">{wine.notes}</p>
          </div>
        )}

        {wine.productUrl && (
          <a
            href={wine.productUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block rounded-xl border border-stone-800 bg-stone-900 p-4 text-center text-sm text-wine-light"
          >
            Se på Vinmonopolet →
          </a>
        )}

        <div className="mt-6 flex gap-3">
          <Link
            to={`/vin/${wineId}/rediger`}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-stone-700 py-3 font-medium text-stone-200"
          >
            <IconPencil className="h-5 w-5" /> Rediger
          </Link>
          <button
            onClick={() => setConfirmDelete(true)}
            className="flex items-center justify-center gap-2 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 font-medium text-red-400"
            aria-label="Slett vin"
          >
            <IconTrash className="h-5 w-5" />
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
          onClick={() => setConfirmDelete(false)}
        >
          <div className="w-full max-w-sm rounded-2xl bg-stone-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">Slette vinen?</h2>
            <p className="mt-1 text-sm text-stone-400">
              «{wine.name}» blir fjernet fra kjelleren. Handlingen kan ikke angres.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-xl border border-stone-700 py-2.5 text-stone-200"
              >
                Avbryt
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 rounded-xl bg-red-600 py-2.5 font-medium text-white"
              >
                Slett
              </button>
            </div>
          </div>
        </div>
      )}

      {moveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
          onClick={() => setMoveOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl bg-stone-900 p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">Flytt vin</h2>
            <p className="mt-1 truncate text-sm text-stone-400">{wine.name}</p>
            <div className="mt-4 space-y-2">
              {locations.length === 0 && (
                <p className="text-sm text-stone-400">
                  Ingen steder er opprettet ennå. Lag steder i Innstillinger.
                </p>
              )}
              {locations.map((loc) => {
                const isCurrent = loc.id === wine.placeId;
                return (
                  <button
                    key={loc.id}
                    disabled={isCurrent}
                    onClick={() => void handleMove(loc.id!)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                      isCurrent ? 'border-wine/40 bg-wine/10' : 'border-stone-700 active:scale-[0.98]'
                    }`}
                  >
                    <span className={isCurrent ? 'text-stone-400' : 'text-stone-100'}>{loc.name}</span>
                    {isCurrent && <span className="text-xs text-stone-500">Nåværende sted</span>}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setMoveOpen(false)}
              className="mt-4 w-full rounded-xl border border-stone-700 py-2.5 text-stone-200"
            >
              Lukk
            </button>
          </div>
        </div>
      )}
    </div>
  );
}