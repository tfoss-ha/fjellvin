import { loadSyncState } from './state';
import { sync } from './engine';

/**
 * Auto-sync: køyrer sync() ved appstart og når appen blir synleg igjen.
 *
 * visibilitychange fyrrer i Capacitor si WKWebView når appen kjem frå
 * bakgrunn, og dermed får vi synk både ved oppstart og når appen kjem
 * tilbake til forgrunnen. Dei som ikkje har deling på, blir ignorerte, og
 * sync() kastar aldri – feil blir liggande i utboxa og prøvd på nytt ved
 * neste synk.
 */
export function startAutoSync(): void {
  const run = () => {
    if (!loadSyncState().sharingEnabled) return;
    void sync();
  };

  // Synk ved appstart (hvis deling er skrudd på).
  run();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run();
  });
}