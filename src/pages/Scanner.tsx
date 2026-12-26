import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { db, adjustQuantity, adjustPlacementQuantity, findByBarcode } from '../db/database';
import { lookupBarcode } from '../lib/vinmonopolet';
import { totalQuantity, type VinmonopoletProduct } from '../types/wine';
import WineImage from '../components/WineImage';
import { IconScan, IconPlus, IconCheck, IconX } from '../components/Icons';

type ScanResult =
  | { kind: 'wine'; wineId: number }
  | { kind: 'product'; product: VinmonopoletProduct; barcode: string }
  | { kind: 'unknown'; barcode: string };

export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const navigate = useNavigate();
  const [result, setResult] = useState<ScanResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [manual, setManual] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingDelta, setPendingDelta] = useState<number | null>(null);
  const pausedRef = useRef(false);
  const feedbackTimer = useRef<number | null>(null);

  // Live-viste av vinen som vart skanna (oppdaterast når kvantitet endrar seg)
  const scannedWineId = result?.kind === 'wine' ? result.wineId : undefined;
  const scannedWine = useLiveQuery(
    async () => (scannedWineId !== undefined ? await db.wines.get(scannedWineId) : undefined),
    [scannedWineId],
  );
  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 2500);
  };

  useEffect(
    () => () => {
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    },
    [],
  );

  const processCode = useCallback(async (code: string) => {
    pausedRef.current = true;
    setLooking(true);
    setFeedback(null);
    try {
      const existing = await findByBarcode(code);
      if (existing?.id !== undefined) {
        setResult({ kind: 'wine', wineId: existing.id });
        return;
      }
      try {
        const product = await lookupBarcode(code);
        if (product) {
          setResult({ kind: 'product', product, barcode: code });
          return;
        }
      } catch {
        // fell til "unknown"
      }
      setResult({ kind: 'unknown', barcode: code });
    } finally {
      setLooking(false);
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || result) return;
    pausedRef.current = false;

    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128,
    ]);
    // TRY_HARDER gjer decoding meir grundig ( betre treff på litt uskarpe kodar)
    hints.set(DecodeHintType.TRY_HARDER, true);
    const reader = new BrowserMultiFormatReader(hints);
    let controls: { stop: () => unknown } | null = null;
    let cancelled = false;

    (async () => {
      try {
        // Eksplisitte constraint: bakkamera i høg oppløysing.
        // Utan disse vel iOS standard 640×480, som gjer strekkodane for USkarpe til å fokusere på.
        controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            },
            audio: false,
          },
          video,
          (res) => {
            if (res && !pausedRef.current && !cancelled) {
              void processCode(res.getText());
            }
          },
        );

        // Be om kontinuerleg autofocus (støtt ikkje overalt – feles i stilla her).
        try {
          const stream = video.srcObject as MediaStream | null;
          const track = stream?.getVideoTracks()[0];
          void track
            ?.applyConstraints({
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            })
            .catch(() => {
              // ignorer – constrainten finst ikkje på alle plattformer
            });
        } catch {
          // ignerer
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Fikk ikke tilgang til kamera. Sjekk at kameraet er tillatt, og at siden kjører over https.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      pausedRef.current = true;
      if (controls) void controls.stop();
    };
  }, [result, processCode]);

  const scanAgain = () => {
    setResult(null);
    setManual('');
    setFeedback(null);
    pausedRef.current = false;
  };

  const placeName = (placeId?: number) =>
    placeId != null ? locations.find((l) => l.id === placeId)?.name : 'Ikke angitt';

  // Justerer éi plassering (eller første når éi stad) og viser kvittering.
  const applyDelta = async (wineId: number, index: number | null, delta: number) => {
    if (index === null) await adjustQuantity(wineId, delta);
    else await adjustPlacementQuantity(wineId, index, delta);
    const updated = await db.wines.get(wineId);
    const total = updated ? totalQuantity(updated) : 0;
    showFeedback(`${delta > 0 ? '+' : '−'}1 flaske · ${total} igjen`);
  };

  const handleAdjust = (delta: number) => {
    if (result?.kind !== 'wine') return;
    const wine = scannedWine;
    if (!wine || wine.id === undefined) return;
    if (delta < 0 && totalQuantity(wine) <= 0) return;
    // Fleire stader: spyrr kva stad endringa gjeld. Elles verkar vi direkte.
    if ((wine.placements ?? []).length > 1) {
      setPendingDelta(delta);
    } else {
      void applyDelta(wine.id, null, delta);
    }
  };

  const handlePick = (index: number) => {
    if (result?.kind !== 'wine') return;
    const wine = scannedWine;
    if (!wine?.id || pendingDelta === null) return;
    void applyDelta(wine.id, index, pendingDelta);
    setPendingDelta(null);
  };

  const addToForm = (product: VinmonopoletProduct | null, barcode: string) => {
    navigate('/vin/ny', { state: { product: product ?? undefined, barcode } });
  };

  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    const code = manual.trim();
    if (code) void processCode(code);
  };

  return (
    <div className="flex h-full flex-col">
      <header className="p-4 pb-3">
        <h1 className="text-2xl font-bold">Skann strekkode</h1>
        <p className="text-stone-400">Hold koden innenfor ramen – god belysning hjelper fokuset</p>
      </header>

      {!result ? (
        <div className="relative flex-1 overflow-hidden bg-black">
          <video ref={videoRef} className="h-full w-full object-cover" autoPlay muted playsInline />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-36 w-64 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
          </div>
          {looking && (
            <div className="absolute inset-x-0 bottom-6 text-center">
              <span className="rounded-full bg-black/60 px-4 py-2 text-sm text-white">Slår opp …</span>
            </div>
          )}
          {cameraError && (
            <div className="absolute inset-0 flex items-center justify-center bg-stone-950/90 p-6 text-center">
              <p className="text-stone-300">{cameraError}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4">
          {result.kind === 'wine' && (
            <div className="rounded-xl border border-stone-800 bg-stone-900 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-green-400">
                <IconCheck className="h-5 w-5" /> Finnes i kjelleren
              </div>
              {scannedWine === undefined ? (
                <p className="mt-3 text-sm text-stone-400">Laster …</p>
              ) : (
                <>
                  <div className="mt-3 flex items-center gap-3">
                    <WineImage
                      src={scannedWine.imageUrl}
                      photoData={scannedWine.photoData}
                      alt=""
                      className="h-16 w-12 flex-shrink-0 rounded-lg"
                      iconClassName="h-6 w-6"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-stone-100">{scannedWine.name}</div>
                      <div className="text-sm text-stone-400">
                        {totalQuantity(scannedWine)}{' '}
                        {totalQuantity(scannedWine) === 1 ? 'flaske' : 'flasker'}
                      </div>
                    </div>
                  </div>
                  {feedback && (
                    <p className="mt-2 text-sm font-medium text-green-400" role="status">
                      {feedback}
                    </p>
                  )}
                  <div className="mt-4 space-y-2">
                    <button
                      onClick={() => handleAdjust(-1)}
                      disabled={totalQuantity(scannedWine) <= 0}
                      className="w-full rounded-lg bg-wine py-2.5 text-sm font-medium text-white transition active:scale-[0.98] disabled:opacity-40"
                    >
                      Trekk fra 1
                    </button>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAdjust(1)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-stone-700 py-2.5 text-sm text-stone-200"
                      >
                        <IconPlus className="h-4 w-4" /> Legg til 1 til
                      </button>
                      <button
                        onClick={() => navigate(`/vin/${result.wineId}`)}
                        className="flex-1 rounded-lg border border-stone-700 py-2.5 text-sm text-stone-200"
                      >
                        Åpne
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {result.kind === 'product' && (
            <div className="rounded-xl border border-stone-800 bg-stone-900 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-wine-light">
                <IconScan className="h-5 w-5" /> Funnet på Vinmonopolet
              </div>
              <div className="mt-3 flex items-center gap-3">
                <WineImage src={result.product.imageUrl} alt="" className="h-16 w-12 flex-shrink-0 rounded-lg" iconClassName="h-6 w-6" />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-stone-100">{result.product.name}</div>
                  <div className="truncate text-sm text-stone-400">
                    {[
                      result.product.vintage,
                      result.product.subRegion || result.product.region,
                      result.product.price ? `${result.product.price} kr` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
              </div>
              <button
                onClick={() => addToForm(result.product, result.barcode)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-wine py-2.5 text-sm font-medium text-white"
              >
                <IconPlus className="h-4 w-4" /> Legg til i kjelleren
              </button>
            </div>
          )}

          {result.kind === 'unknown' && (
            <div className="rounded-xl border border-stone-800 bg-stone-900 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-stone-400">
                <IconX className="h-5 w-5" /> Ikke funnet
              </div>
              <p className="mt-2 text-sm text-stone-300">
                Strekkode: <span className="font-mono">{result.barcode}</span>
              </p>
              <p className="mt-1 text-sm text-stone-500">Vinen ble ikke funnet på Vinmonopolet.</p>
              <button
                onClick={() => addToForm(null, result.barcode)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-wine py-2.5 text-sm font-medium text-white"
              >
                <IconPlus className="h-4 w-4" /> Legg til manuelt
              </button>
            </div>
          )}

          <button
            onClick={scanAgain}
            className="mt-4 w-full rounded-lg border border-stone-700 py-2.5 text-sm text-stone-200"
          >
            Skann igjen
          </button>
        </div>
      )}

      {!result && (
        <form
          onSubmit={submitManual}
          className="border-t border-stone-800 bg-stone-900 p-4"
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
        >
          <label className="mb-2 block text-sm text-stone-400">Eller skriv inn strekkode:</label>
          <div className="flex gap-2">
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              inputMode="numeric"
              placeholder="EAN eller artikkelnr."
              className="min-w-0 flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2.5 text-stone-100 placeholder-stone-600 focus:border-wine focus:outline-none"
            />
            <button type="submit" className="rounded-lg bg-wine px-4 py-2.5 text-sm font-medium text-white">
              Slå opp
            </button>
          </div>
        </form>
      )}

      {pendingDelta !== null && scannedWine && (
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
              {scannedWine.name} · {pendingDelta > 0 ? '+1' : '−1'} flaske
            </p>
            <div className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
              {(scannedWine.placements ?? []).map((p, i) => {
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
    </div>
  );
}