import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getWorkerUrl, setWorkerUrl, isWorkerOverridden, DEFAULT_WORKER_URL, isTotalHidden, setTotalHidden } from '../lib/settings';
import { buildBackup, serializeBackup, importBackup, downloadBackup } from '../lib/export';
import { db, addLocation, renameLocation, deleteLocation } from '../db/database';
import type { Location } from '../types/wine';
import { IconDownload, IconUpload, IconCheck, IconPlus, IconPencil, IconTrash, IconX } from '../components/Icons';

export default function Settings() {
  const [workerUrl, setWorkerUrlState] = useState(getWorkerUrl());
  const [workerOverridden, setWorkerOverridden] = useState(isWorkerOverridden());
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const count = useLiveQuery(() => db.wines.count(), []) ?? 0;

  // Prisbryter
  const [hideTotal, setHideTotalState] = useState(isTotalHidden());
  const toggleTotal = () => {
    const next = !hideTotal;
    setTotalHidden(next);
    setHideTotalState(next);
  };

  // Steder
  const locations = useLiveQuery(() => db.locations.toArray(), []) ?? [];
  const [newLocName, setNewLocName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [deletingLoc, setDeletingLoc] = useState<Location | null>(null);

  const handleAddLocation = async () => {
    const name = newLocName.trim();
    if (!name) return;
    await addLocation(name);
    setNewLocName('');
  };

  const handleRename = async (id: number) => {
    const name = editingName.trim();
    if (name) await renameLocation(id, name);
    setEditingId(null);
    setEditingName('');
  };

  const handleDeleteLocation = async () => {
    if (deletingLoc?.id != null) await deleteLocation(deletingLoc.id);
    setDeletingLoc(null);
  };

  const saveWorker = () => {
    const clean = workerUrl.trim();
    if (!clean || clean === DEFAULT_WORKER_URL) {
      setWorkerUrl(''); // tom eller standard → bruk standard
    } else {
      setWorkerUrl(clean);
    }
    setWorkerUrlState(getWorkerUrl());
    setWorkerOverridden(isWorkerOverridden());
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const resetWorker = () => {
    setWorkerUrl('');
    setWorkerUrlState(DEFAULT_WORKER_URL);
    setWorkerOverridden(false);
    setMessage({ type: 'ok', text: 'Tilbakestilt til forhåndsvalgt tilkobling.' });
  };

  const testWorker = async () => {
    setMessage(null);
    const url = getWorkerUrl().replace(/\/$/, '');
    if (!url) {
      setMessage({ type: 'err', text: 'Ingen worker-URL er lagret.' });
      return;
    }
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) setMessage({ type: 'ok', text: 'Tilkobling til Vinmonopolet fungerer.' });
      else setMessage({ type: 'err', text: `Worker svarte ${res.status}.` });
    } catch {
      setMessage({ type: 'err', text: 'Fant ikke workeren. Sjekk URL-en.' });
    }
  };

  const doExport = async () => {
    const backup = await buildBackup();
    const filename = `fjellvin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    downloadBackup(filename, serializeBackup(backup));
    setMessage({ type: 'ok', text: 'Backup lastet ned.' });
  };

  const doImport = async (file: File) => {
    try {
      const text = await file.text();
      const result = await importBackup(text);
      setMessage({
        type: 'ok',
        text: `Importerte ${result.added} viner.${result.skipped ? ` Hopppet over ${result.skipped} (finnes fra før).` : ''}`,
      });
    } catch (e) {
      setMessage({ type: 'err', text: e instanceof Error ? e.message : 'Import feilet.' });
    }
  };

  return (
    <div className="p-4">
      <h1 className="mb-5 text-2xl font-bold">Innstillinger</h1>

      {message && (
        <div
          className={`mb-4 rounded-xl p-3 text-sm ${
            message.type === 'ok' ? 'bg-green-950/50 text-green-300' : 'bg-red-950/50 text-red-300'
          }`}
        >
          {message.text}
        </div>
      )}

      <section className="mb-5 rounded-xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="font-semibold text-stone-100">Visning</h2>
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-stone-200">Skjul totalpris</div>
            <p className="mt-0.5 text-sm text-stone-400">
              Skjul «Samlet verdi» og verdi per sted på forsiden.
            </p>
          </div>
          <button
            role="switch"
            aria-checked={hideTotal}
            aria-label="Skjul totalpris"
            onClick={toggleTotal}
            className={`relative h-7 w-12 flex-shrink-0 rounded-full transition ${
              hideTotal ? 'bg-wine' : 'bg-stone-700'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
                hideTotal ? 'left-6' : 'left-1'
              }`}
            />
          </button>
        </div>
      </section>

      <section className="mb-5 rounded-xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="font-semibold text-stone-100">Steder</h2>
        <p className="mt-1 text-sm text-stone-400">
          Lag steder som «Hyttakjelleren» og «Stuehyllen», og knytt vinene til dem.
        </p>

        {locations.length > 0 && (
          <ul className="mt-3 space-y-2">
            {locations.map((loc) => (
              <li key={loc.id} className="flex items-center gap-2">
                {editingId === loc.id ? (
                  <>
                    <input
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRename(loc.id!)}
                      autoFocus
                      className="min-w-0 flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 focus:border-wine focus:outline-none"
                      aria-label="Nytt navn"
                    />
                    <button
                      onClick={() => handleRename(loc.id!)}
                      className="flex-shrink-0 rounded-lg bg-stone-800 p-2 text-green-400"
                      aria-label="Lagre navn"
                    >
                      <IconCheck className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(null);
                        setEditingName('');
                      }}
                      className="flex-shrink-0 rounded-lg bg-stone-800 p-2 text-stone-400"
                      aria-label="Avbryt"
                    >
                      <IconX className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-stone-200">{loc.name}</span>
                    <button
                      onClick={() => {
                        setEditingId(loc.id!);
                        setEditingName(loc.name);
                      }}
                      className="flex-shrink-0 rounded-lg bg-stone-800 p-2 text-stone-400"
                      aria-label={`Gi ${loc.name} nytt navn`}
                    >
                      <IconPencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setDeletingLoc(loc)}
                      className="flex-shrink-0 rounded-lg bg-stone-800 p-2 text-red-400"
                      aria-label={`Slett ${loc.name}`}
                    >
                      <IconTrash className="h-4 w-4" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 flex gap-2">
          <input
            value={newLocName}
            onChange={(e) => setNewLocName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddLocation()}
            placeholder="Nytt stedsnavn …"
            className="min-w-0 flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 placeholder-stone-600 focus:border-wine focus:outline-none"
          />
          <button
            onClick={handleAddLocation}
            disabled={!newLocName.trim()}
            className="flex-shrink-0 rounded-lg bg-wine px-3 py-2 text-white disabled:opacity-40"
            aria-label="Legg til sted"
          >
            <IconPlus className="h-5 w-5" />
          </button>
        </div>
      </section>

      <section className="mb-5 rounded-xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="font-semibold text-stone-100">Vinmonopolet-tilkobling</h2>
        <p className="mt-1 text-sm text-stone-400">
          Appen har en forhåndsvalgt tilkobling via Cloudflare Worker – inget oppsett nødvendig.
          Vil du bruke din egen worker, lim inn URL-en dens her.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={workerUrl}
            onChange={(e) => setWorkerUrlState(e.target.value)}
            placeholder={DEFAULT_WORKER_URL}
            className="min-w-0 flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 placeholder-stone-600 focus:border-wine focus:outline-none"
          />
          <button
            onClick={saveWorker}
            className="flex-shrink-0 rounded-lg bg-wine px-3 py-2 text-sm text-white"
          >
            {saved ? <IconCheck className="h-5 w-5" /> : 'Lagre'}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className={`rounded-full px-2 py-0.5 text-xs ${workerOverridden ? 'bg-stone-800 text-stone-300' : 'bg-green-900/60 text-green-300'}`}>
            {workerOverridden ? 'Egendefinert worker' : 'Forhåndsvalgt – klar bruk'}
          </span>
          {workerOverridden && (
            <button onClick={resetWorker} className="text-sm text-wine-light">
              Nullstill til standard
            </button>
          )}
          <button onClick={testWorker} className="text-sm text-wine-light">
            Test tilkobling
          </button>
        </div>
      </section>

      <section className="mb-5 rounded-xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="font-semibold text-stone-100">Data ({count} viner)</h2>
        <p className="mt-1 text-sm text-stone-400">
          Eksporter eller importer kjelleren som en JSON-fil. Alt lagres lokalt på enheten.
        </p>
        <div className="mt-3 flex gap-3">
          <button
            onClick={doExport}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-stone-800 py-2.5 text-sm text-stone-200"
          >
            <IconDownload className="h-4 w-4" /> Eksporter
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-stone-800 py-2.5 text-sm text-stone-200"
          >
            <IconUpload className="h-4 w-4" /> Importer
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])}
          />
        </div>
      </section>

      <section className="rounded-xl border border-stone-800 bg-stone-900 p-4 text-sm text-stone-400">
        <h2 className="font-semibold text-stone-100">FjellVin</h2>
        <p className="mt-1">Vinkjelleren på hytta · v0.2.0</p>
        <p className="mt-2">
          Data lagres lokalt på enheten (IndexedDB) og fungerer frakoblet internettilkobling.
        </p>
      </section>

      {deletingLoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
          onClick={() => setDeletingLoc(null)}
        >
          <div className="w-full max-w-sm rounded-2xl bg-stone-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">Slette stedet?</h2>
            <p className="mt-1 text-sm text-stone-400">
              Vinene på «{deletingLoc.name}» blir liggende som «Ikke angitt». Stedet blir fjernet.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => setDeletingLoc(null)}
                className="flex-1 rounded-xl border border-stone-700 py-2.5 text-stone-200"
              >
                Avbryt
              </button>
              <button
                onClick={handleDeleteLocation}
                className="flex-1 rounded-xl bg-red-600 py-2.5 font-medium text-white"
              >
                Slett
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}