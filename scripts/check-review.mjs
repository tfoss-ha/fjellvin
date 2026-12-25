// Sjekker review-status for FjellVin via App Store Connect API
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';

const KEY_ID = 'LW8WN34T2H';
const ISSUER_ID = 'd4bc3fff-773c-44e1-a987-51e0aa89e77d';
const APP_ID = '6851308496';
const API = 'https://api.appstoreconnect.apple.com/v1';

const b64url = (b) => Buffer.from(b).toString('base64url');
const pem = readFileSync(new URL('../AuthKey_LW8WN34T2H.p8', import.meta.url), 'utf8');
const d = `${b64url(JSON.stringify({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' }))}.${b64url(JSON.stringify({
  iss: ISSUER_ID, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 900, aud: 'appstoreconnect-v1',
}))}`;
const token = `${d}.${b64url(createSign('sha256').update(d).sign({ key: pem, dsaEncoding: 'ieee-p1363' }))}`;

const res = await fetch(`${API}/apps/${APP_ID}/appStoreVersions`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!res.ok) {
  console.log(`FEIL: ASC svarte ${res.status}`);
  process.exit(1);
}
const j = await res.json();
const versions = j.data || [];
if (!versions.length) {
  console.log('Ingen appStoreVersions funnet ennu.');
  process.exit(0);
}
for (const v of versions) {
  const a = v.attributes;
  console.log(`Versjon ${a.versionString} | state=${a.appStoreState} | releaseType=${a.releaseType ?? '?'} | copyright=${a.copyright ?? '?'}`);
}
const states = versions.map((v) => v.attributes.appStoreState);
if (states.includes('READY_FOR_SALE')) {
  console.log('>>> LIVE i App Store! Installer straks, fjern deretter fra salg.');
} else if (states.includes('PENDING_DEVELOPER_RELEASE')) {
  console.log('>>> GODKJENT! Klar til manuell utgivelse (Release This Version).');
} else if (states.includes('DEVELOPER_REMOVED_FROM_SALE') || states.includes('REMOVED_FROM_SALE')) {
  console.log('>>> Fjernet fra salg. Installerte enheter beholder appen.');
} else if (states.some((s) => ['REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'].includes(s))) {
  console.log('>>> AVVISMT - sjekk Resolution Center i App Store Connect for detaljer.');
} else if (states.includes('IN_REVIEW')) {
  console.log('>>> Under review akkurat no.');
} else {
  console.log('>>> Venter pa review (koy).');
}