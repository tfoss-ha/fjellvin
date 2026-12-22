import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { adjustQuantity, findByBarcode } from '../db/database';
import { lookupBarcode } from '../lib/vinmonopolet';
import { isWorkerConfigured } from '../lib/settings';
import type { Wine, VinmonopoletProduct } from '../types/wine';
import WineImage from '../components/WineImage';
import { IconScan, IconPlus, IconCheck, IconX } from '../components/Icons';

type ScanResult =
  | { kind: 'wine'; wine: Wine }
  | { kind: 'product'; product: VinmonopoletProduct; barcode: string }
  | { kind: 'unknown'; barcode: string };

export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const navigate = useNavigate();
  const [result, setResult] = useState<ScanResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [manual, setManual] = useState('');
  const pausedRef = useRef(false);

  const processCode = useCallback(async (code: string) => {
    pausedRef.current = true;
    setLooking(true);
    try {
      const existing = await findByBarcode(code);
      if (existing) {
        setResult({ kind: 'wine', wine: existing });
        return;
      }
      if (isWorkerConfigured()) {
        try {
          const product = await lookupBarcode(code);
          if (product) {
            setResult({ kind: 'product', product, barcode: code });
            return;
          }
        } catch {
          // fell til "unknown"
        }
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
    const reader = new BrowserMultiFormatReader(hints);
    let controls: { stop: () => unknown } | null = null;
    let cancelled = false;

    (async () => {
      try {
        controls = await reader.decodeFromVideoDevice(undefined, video, (res) => {
          if (res && !pausedRef.current && !cancelled) {
            void processCode(res.getText());
          }
        });
      } catch {
        if (!cancelled) {
          setCameraError(
            'Fikk ikke tilgang til kamera. Sjekk at kameraer er tillatt, og at siden kjører over https.',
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
    pausedRef.current = false;
  };

  const addOne = async (wine: Wine) => {
    if (wine.id !== undefined) await adjustQuantity(wine.id, 1);
    scanAgain();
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
        <p className="text-stone-400">Hold EAN-koden innenfor ramen</p>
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
              <div className="mt-3 flex items-center gap-3">
                <WineImage
                  src={result.wine.imageUrl}
                  photoData={result.wine.photoData}
                  alt=""
                  className="h-16 w-12 flex-shrink-0 rounded-lg"
                  iconClassName="h-6 w-6"
                />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-stone-100">{result.wine.name}</div>
                  <div className="text-sm text-stone-400">{result.wine.quantity} flasker</div>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => void addOne(result.wine)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-wine py-2.5 text-sm font-medium text-white"
                >
                  <IconPlus className="h-4 w-4" /> Legg til 1 til
                </button>
                <button
                  onClick={() => navigate(`/vin/${result.wine.id}`)}
                  className="flex-1 rounded-lg border border-stone-700 py-2.5 text-sm text-stone-200"
                >
                  Åpne
                </button>
              </div>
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
              <p className="mt-1 text-sm text-stone-500">
                {isWorkerConfigured()
                  ? 'Vinen ble ikke funnet på Vinmonopolet.'
                  : 'Koble til Vinmonopolet i Innstillinger for oppslag, eller legg til manuelt.'}
              </p>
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
    </div>
  );
}