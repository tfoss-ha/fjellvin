import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getWorkerUrl, setWorkerUrl, isWorkerConfigured } from '../lib/settings';
import { buildBackup, serializeBackup, importBackup, downloadBackup } from '../lib/export';
import { db } from '../db/database';
import { IconDownload, IconUpload, IconCheck } from '../components/Icons';

export default function Settings() {
  const [workerUrl, setWorkerUrlState] = useState(getWorkerUrl());
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const count = useLiveQuery(() => db.wines.count(), []) ?? 0;

  const saveWorker = () => {
    setWorkerUrl(workerUrl);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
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
        <h2 className="font-semibold text-stone-100">Vinmonopolet-tilkobling</h2>
        <p className="mt-1 text-sm text-stone-400">
          Lim inn URL-en til Cloudflare Worker-en din for å slå opp vininfo og strekkoder.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={workerUrl}
            onChange={(e) => setWorkerUrlState(e.target.value)}
            placeholder="https://fjellvin-proxy.<ditt-navn>.workers.dev"
            className="min-w-0 flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 placeholder-stone-600 focus:border-wine focus:outline-none"
          />
          <button
            onClick={saveWorker}
            className="flex-shrink-0 rounded-lg bg-wine px-3 py-2 text-sm text-white"
          >
            {saved ? <IconCheck className="h-5 w-5" /> : 'Lagre'}
          </button>
        </div>
        {isWorkerConfigured() && (
          <button onClick={testWorker} className="mt-2 text-sm text-wine-light">
            Test tilkobling
          </button>
        )}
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
        <p className="mt-1">Vinkjelleren på hytta · v0.1.0</p>
        <p className="mt-2">
          Data lagres lokalt på enheten (IndexedDB) og fungerer frakoblet internettilkobling.
        </p>
      </section>
    </div>
  );
}