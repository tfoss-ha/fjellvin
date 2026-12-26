import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, addWine, updateWine } from '../db/database';
import { WINE_TYPES, type Wine, type WineType, type VinmonopoletProduct } from '../types/wine';
import { searchVinmonopolet } from '../lib/vinmonopolet';
import WineImage from '../components/WineImage';
import { IconSearch, IconX, IconCamera, IconChevronLeft, IconPlus } from '../components/Icons';

interface ScannerState {
  product?: VinmonopoletProduct;
  barcode?: string;
}

const inputCls =
  'w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2.5 text-stone-100 placeholder-stone-500 focus:border-wine focus:outline-none';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-stone-300">{label}</span>
      {children}
    </label>
  );
}

export default function WineForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const scannerState = (location.state as ScannerState | null) ?? null;

  const existing = useLiveQuery(async () => {
    if (!id) return undefined;
    return await db.wines.get(Number(id));
  }, [id]);

  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];

  const [form, setForm] = useState<Partial<Wine>>({ placements: [{ quantity: 1 }] });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  // Vinmonopolet-søk
  const [showVm, setShowVm] = useState(false);
  const [vmQuery, setVmQuery] = useState('');
  const [vmResults, setVmResults] = useState<VinmonopoletProduct[] | null>(null);
  const [vmLoading, setVmLoading] = useState(false);
  const [vmError, setVmError] = useState<string | null>(null);

  // Forhåndsutfylling fra skanneren
  useEffect(() => {
    if (scannerState) {
      setForm((f) => {
        const p = scannerState.product;
        return {
          ...f,
          ...(p
            ? {
                name: p.name || f.name,
                vintage: p.vintage || f.vintage,
                wineType: p.wineType ?? f.wineType,
                region: p.subRegion || p.region || f.region,
                country: p.country || f.country,
                alcohol: p.alcohol ?? f.alcohol,
                price: p.price ?? f.price,
                imageUrl: p.imageUrl || f.imageUrl,
                articleNumber: p.articleNumber || f.articleNumber,
                productUrl: p.productUrl || f.productUrl,
              }
            : {}),
          barcode: scannerState.barcode ?? f.barcode,
        };
      });
    }
  }, [scannerState]);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({ ...existing, placements: existing.placements ?? [{ quantity: 1 }] });
      setLoading(false);
    }
  }, [isEdit, existing]);

  const set = <K extends keyof Wine>(key: K, value: Wine[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // Plasseringar (sted + antall). Same vin kan ligge fleire stader samtidig.
  const setPlacementPlace = (index: number, placeId: number | undefined) =>
    setForm((f) => {
      const ps = [...(f.placements ?? [])];
      ps[index] = { ...ps[index], placeId };
      return { ...f, placements: ps };
    });

  const setPlacementQty = (index: number, quantity: number) =>
    setForm((f) => {
      const ps = [...(f.placements ?? [])];
      ps[index] = { ...ps[index], quantity };
      return { ...f, placements: ps };
    });

  const addPlacementRow = () =>
    setForm((f) => ({ ...f, placements: [...(f.placements ?? []), { quantity: 1 }] }));

  const removePlacementRow = (index: number) =>
    setForm((f) => {
      const ps = [...(f.placements ?? [])];
      ps.splice(index, 1);
      return { ...f, placements: ps };
    });

  const applyProduct = (p: VinmonopoletProduct) => {
    setForm((f) => ({
      ...f,
      name: p.name || f.name,
      vintage: p.vintage || f.vintage,
      wineType: p.wineType ?? f.wineType,
      region: p.subRegion || p.region || f.region,
      country: p.country || f.country,
      alcohol: p.alcohol ?? f.alcohol,
      price: p.price ?? f.price,
      imageUrl: p.imageUrl || f.imageUrl,
      articleNumber: p.articleNumber || f.articleNumber,
      productUrl: p.productUrl || f.productUrl,
    }));
    setVmResults(null);
    setShowVm(false);
  };

  const runVmSearch = async () => {
    if (!vmQuery.trim()) return;
    setVmLoading(true);
    setVmError(null);
    try {
      setVmResults(await searchVinmonopolet(vmQuery.trim()));
    } catch (e) {
      setVmError(e instanceof Error ? e.message : 'Søket feilet.');
    } finally {
      setVmLoading(false);
    }
  };

  const handlePhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => set('photoData', reader.result as string);
    reader.readAsDataURL(file);
  };

  const valid = (form.name ?? '').trim().length > 0;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const data: Omit<Wine, 'id' | 'createdAt' | 'updatedAt'> = {
        name: (form.name ?? '').trim(),
        producer: form.producer?.trim() || undefined,
        vintage: form.vintage?.trim() || undefined,
        wineType: form.wineType,
        grapes: form.grapes?.trim() || undefined,
        region: form.region?.trim() || undefined,
        country: form.country?.trim() || undefined,
        alcohol: form.alcohol,
        price: form.price,
        placements: (form.placements ?? []).map((p) => ({
          placeId: p.placeId,
          quantity: Math.max(0, Math.round(p.quantity ?? 0)),
        })),
        location: form.location?.trim() || undefined,
        barcode: form.barcode?.trim() || undefined,
        articleNumber: form.articleNumber?.trim() || undefined,
        productUrl: form.productUrl?.trim() || undefined,
        imageUrl: form.imageUrl?.trim() || undefined,
        photoData: form.photoData,
        notes: form.notes?.trim() || undefined,
        comment: form.comment?.trim() || undefined,
        rating: form.rating,
      };
      if (isEdit && existing?.id !== undefined) {
        await updateWine(existing.id, data);
        navigate(`/vin/${existing.id}`, { replace: true });
      } else {
        const newId = await addWine(data);
        navigate(`/vin/${newId}`, { replace: true });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-stone-400">Laster…</div>;
  }

  return (
    <div className="p-4">
      <header className="mb-4 flex items-center gap-2">
        <button onClick={() => navigate(-1)} className="rounded-lg p-2 text-stone-400" aria-label="Tilbake">
          <IconChevronLeft className="h-6 w-6" />
        </button>
        <h1 className="text-2xl font-bold">{isEdit ? 'Rediger vin' : 'Ny vin'}</h1>
      </header>

      <section className="mb-5 rounded-xl border border-stone-800 bg-stone-900 p-3">
        <button
          onClick={() => setShowVm((s) => !s)}
          className="flex w-full items-center justify-between text-sm font-medium text-wine-light"
        >
          <span>Finn på Vinmonopolet</span>
          <span className="text-lg">{showVm ? '−' : '+'}</span>
        </button>
        {showVm && (
          <div className="mt-3">
            <div className="flex gap-2">
              <input
                value={vmQuery}
                onChange={(e) => setVmQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runVmSearch()}
                placeholder="Søk på navn…"
                className="flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100 placeholder-stone-500 focus:border-wine focus:outline-none"
              />
              <button
                onClick={runVmSearch}
                disabled={vmLoading}
                className="rounded-lg bg-wine px-3 py-2 text-white disabled:opacity-50"
                aria-label="Søk"
              >
                <IconSearch className="h-5 w-5" />
              </button>
            </div>
            {vmError && <p className="mt-2 text-sm text-red-400">{vmError}</p>}
            {vmLoading && <p className="mt-2 text-sm text-stone-400">Søker…</p>}
            {vmResults && vmResults.length === 0 && (
              <p className="mt-2 text-sm text-stone-400">Ingen treff.</p>
            )}
            {vmResults && vmResults.length > 0 && (
              <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                {vmResults.map((p) => (
                  <li key={p.articleNumber}>
                    <button
                      onClick={() => applyProduct(p)}
                      className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-stone-800"
                    >
                      <WineImage src={p.imageUrl} alt="" className="h-10 w-8 flex-shrink-0 rounded" iconClassName="h-4 w-4" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-stone-100">{p.name}</span>
                        <span className="block truncate text-xs text-stone-500">
                          {[p.vintage, p.subRegion || p.region, p.price ? `${p.price} kr` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="mb-5">
        <span className="mb-2 block text-sm font-medium text-stone-300">Bilde</span>
        <div className="flex items-center gap-3">
          <WineImage
            src={form.imageUrl}
            photoData={form.photoData}
            alt=""
            className="h-24 w-20 rounded-lg"
            iconClassName="h-8 w-8"
          />
          <div className="flex flex-col gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-stone-800 px-3 py-2 text-sm text-stone-200">
              <IconCamera className="h-4 w-4" /> Last opp
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handlePhoto(e.target.files[0])}
              />
            </label>
            {(form.photoData || form.imageUrl) && (
              <button
                onClick={() => {
                  set('photoData', undefined);
                  set('imageUrl', undefined);
                }}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-stone-400"
              >
                <IconX className="h-4 w-4" /> Fjern bilde
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-4">
        <Field label="Navn *">
          <input
            value={form.name ?? ''}
            onChange={(e) => set('name', e.target.value)}
            className={inputCls}
            placeholder="f.eks. Chablis Premier Cru"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Produsent">
            <input value={form.producer ?? ''} onChange={(e) => set('producer', e.target.value)} className={inputCls} />
          </Field>
          <Field label="Årgang">
            <input
              value={form.vintage ?? ''}
              onChange={(e) => set('vintage', e.target.value)}
              className={inputCls}
              inputMode="numeric"
              placeholder="2022"
            />
          </Field>
        </div>
        <Field label="Type">
          <select
            value={form.wineType ?? ''}
            onChange={(e) => set('wineType', (e.target.value || undefined) as WineType)}
            className={inputCls}
          >
            <option value="">– Velg type –</option>
            {WINE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Region">
            <input value={form.region ?? ''} onChange={(e) => set('region', e.target.value)} className={inputCls} />
          </Field>
          <Field label="Land">
            <input value={form.country ?? ''} onChange={(e) => set('country', e.target.value)} className={inputCls} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Druer">
            <input value={form.grapes ?? ''} onChange={(e) => set('grapes', e.target.value)} className={inputCls} />
          </Field>
          <Field label="Alkohol %">
            <input
              value={form.alcohol ?? ''}
              onChange={(e) => set('alcohol', e.target.value === '' ? undefined : Number(e.target.value))}
              className={inputCls}
              inputMode="decimal"
            />
          </Field>
        </div>
        <Field label="Pris per flaske (kr)">
          <input
            value={form.price ?? ''}
            onChange={(e) => set('price', e.target.value === '' ? undefined : Number(e.target.value))}
            className={inputCls}
            inputMode="decimal"
          />
        </Field>
        <Field label="Steder">
          <div className="space-y-2">
            {(form.placements ?? []).map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <select
                  value={p.placeId?.toString() ?? ''}
                  onChange={(e) =>
                    setPlacementPlace(i, e.target.value ? Number(e.target.value) : undefined)
                  }
                  className={`${inputCls} min-w-0 flex-1`}
                >
                  <option value="">– Ikke angitt –</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
                <input
                  value={p.quantity}
                  onChange={(e) =>
                    setPlacementQty(
                      i,
                      e.target.value === '' ? 0 : Math.max(0, Math.round(Number(e.target.value))),
                    )
                  }
                  className="w-20 flex-shrink-0 rounded-lg border border-stone-700 bg-stone-900 px-3 py-2.5 text-center text-stone-100 focus:border-wine focus:outline-none"
                  inputMode="numeric"
                  aria-label="Antall flasker på dette stedet"
                />
                {(form.placements?.length ?? 0) > 1 && (
                  <button
                    type="button"
                    onClick={() => removePlacementRow(i)}
                    className="flex-shrink-0 rounded-lg bg-stone-800 p-2.5 text-stone-400"
                    aria-label="Fjern sted"
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={addPlacementRow}
              className="flex items-center gap-1.5 text-sm font-medium text-wine-light"
            >
              <IconPlus className="h-4 w-4" /> Legg til sted
            </button>
          </div>
          <p className="mt-1.5 text-xs text-stone-500">
            Velg sted og antall. Du kan legge til flere steder for samme vin.
          </p>
        </Field>
        <Field label="Plassering (hylle / kasse)">
          <input
            value={form.location ?? ''}
            onChange={(e) => set('location', e.target.value)}
            className={inputCls}
            placeholder="Hylle A / kasse 2"
          />
        </Field>
        <Field label="Strekkode (EAN)">
          <input
            value={form.barcode ?? ''}
            onChange={(e) => set('barcode', e.target.value)}
            className={inputCls}
            inputMode="numeric"
          />
        </Field>
        <Field label="Smaksnotater">
          <textarea
            value={form.notes ?? ''}
            onChange={(e) => set('notes', e.target.value)}
            className={`${inputCls} min-h-[96px] resize-y`}
            placeholder="Beskriv duft og smak…"
          />
        </Field>
        <Field label="Kommentar">
          <textarea
            value={form.comment ?? ''}
            onChange={(e) => set('comment', e.target.value)}
            className={`${inputCls} min-h-[72px] resize-y`}
            placeholder="Personlig kommentar, f.eks. «gaven fra bryllupet» …"
          />
        </Field>
      </div>

      <div className="mt-6 flex gap-3">
        <button
          onClick={() => navigate(-1)}
          className="flex-1 rounded-xl border border-stone-700 py-3 font-medium text-stone-300"
        >
          Avbryt
        </button>
        <button
          onClick={save}
          disabled={!valid || saving}
          className="flex-1 rounded-xl bg-wine py-3 font-medium text-white disabled:opacity-40"
        >
          {saving ? 'Lagrer…' : isEdit ? 'Lagre endringer' : 'Lagre vin'}
        </button>
      </div>
    </div>
  );
}