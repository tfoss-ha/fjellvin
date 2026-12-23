/**
 * Utforsker/setter opp App Store Connect via API:
 *   1. Sjekk/opprett bundle-ID (no.tfoss.fjellvin)
 *   2. Sjekk/opprett app-oppføring (FjellVin)
 *   3. Sjekk om Xcode Cloud-produkter finnes
 * LeserAuthKey_PU57DW9492.p8 lokalt - print aldri nøkkelinnhold.
 * Kjøres: node scripts/asc-setup.mjs
 */
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';

const KEY_ID = 'PU57DW9492';
const ISSUER_ID = 'd4bc3fff-773c-44e1-a987-51e0aa89e77d';
const BUNDLE_ID = 'no.tfoss.fjellvin';
const API = 'https://api.appstoreconnect.apple.com/v1';

// --- JWT (ES256) ---
function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function makeToken() {
  const pem = readFileSync(new URL('../AuthKey_PU57DW9492.p8', import.meta.url), 'utf8');
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: ISSUER_ID,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 900,
      aud: 'appstoreconnect-v1',
    }),
  );
  const data = `${header}.${payload}`;
  const sig = createSign('sha256').update(data).sign({
    key: pem,
    dsaEncoding: 'ieee-p1363',
  });
  return `${data}.${b64url(sig)}`;
}

const token = makeToken();

async function api(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

// --- 1. Bundle-ID ---
let bundleRes = await api('GET', `/bundleIds?filter[identifier]=${BUNDLE_ID}&limit=1`);
console.log(`[bundleId] GET -> ${bundleRes.status}`);
let bundleIdRecordId;
if (bundleRes.status === 200 && bundleRes.json.data?.length > 0) {
  bundleIdRecordId = bundleRes.json.data[0].id;
  console.log(`[bundleId] Finnes fra før: ${bundleIdRecordId}`);
} else if (bundleRes.status === 200) {
  const create = await api('POST', '/bundleIds', {
    data: {
      type: 'bundleIds',
      attributes: { name: 'FjellVin', identifier: BUNDLE_ID, platform: 'IOS' },
    },
  });
  console.log(`[bundleId] POST opprett -> ${create.status}`);
  if (create.status === 201) {
    bundleIdRecordId = create.json.data.id;
    console.log(`[bundleId] Opprettet: ${bundleIdRecordId}`);
  } else {
    console.log(JSON.stringify(create.json, null, 2));
  }
} else {
  console.log(JSON.stringify(bundleRes.json, null, 2));
}

// --- 2. App-oppføring ---
let appRes = await api('GET', `/apps?filter[bundleId]=${BUNDLE_ID}&limit=1`);
console.log(`[app] GET -> ${appRes.status}`);
let appId;
if (appRes.status === 200 && appRes.json.data?.length > 0) {
  appId = appRes.json.data[0].id;
  console.log(`[app] Finnes fra før: ${appId} (${appRes.json.data[0].attributes.name})`);
} else if (appRes.status === 200 && bundleIdRecordId) {
  const create = await api('POST', '/apps', {
    data: {
      type: 'apps',
      attributes: {
        name: 'FjellVin',
        bundleId: BUNDLE_ID,
        sku: 'fjellvin-app',
        primaryLocale: 'en-US',
      },
      relationships: {
        bundleId: { data: { type: 'bundleIds', id: bundleIdRecordId } },
      },
    },
  });
  console.log(`[app] POST opprett -> ${create.status}`);
  if (create.status === 201) {
    appId = create.json.data.id;
    console.log(`[app] Opprettet: ${appId}`);
  } else {
    console.log(JSON.stringify(create.json, null, 2));
  }
} else {
  console.log(JSON.stringify(appRes.json, null, 2));
}

// --- 3. Xcode Cloud-produkter ---
if (appId) {
  const prodRes = await api('GET', `/ciProducts?filter[app]=${appId}&limit=10`);
  console.log(`[ciProducts] GET -> ${prodRes.status}`);
  console.log(JSON.stringify(prodRes.json, null, 2).slice(0, 2000));
}

// --- 4. Eksisterende workflows ---
if (appId) {
  const wfRes = await api('GET', `/ciWorkflows?filter[app]=${appId}&limit=10`);
  console.log(`[ciWorkflows] GET -> ${wfRes.status}`);
  console.log(JSON.stringify(wfRes.json, null, 2).slice(0, 2000));
}