# FjellVin 🍷

Vinkjeller-app (PWA) for hytta – registrer flasker, skann strekkoder, få med vininfo fra Vinmonopolet og hold styr på antall og verdi. Alt lagres lokalt på iPhone-en og fungere fint uten internett.

## Funksjoner

- **Lagerbeholdning** – antall flasker per vin, med +/−-knapper
- **Vinfakta og notater** – årgang, type, region, druer, alkohol, plassering, smaksnotater og stjerner
- **Strekkode-skanning** – kamera-skann EAN-kode; kjente viner økes med én flaske, nye viners hentes fra Vinmonopolet
- **Priser og verdi** – pris per flaske og samlet kjellerverdi; totalpris kan skjules (Innstillinger → Visning)
- **Steder** – velg hvor vinene oppbevares (f.eks. Myrland, Fornebu, Spangereid), oversikt per sted og flytt av viner mellom steder
- **Vinmonopolet-oppslag** – søk på navn i appen for å autofylle fakta (worker er forhåndsvalgt, se under)
- **Backup** – eksporter/importer hele kjelleren som JSON-fil

## Kjøre lokalt

```powershell
npm install
npm run dev
```

Åpne http://localhost:5173

## Bygge

```powershell
npm run build
```

Resultat landet i `dist/`.

## Deploy til iPhone (GitHub Pages)

1. **Installer Git** (engangs): kjør `winget install --id Git.Git -e` i PowerShell, eller last ned [GitHub Desktop](https://desktop.github.com).
2. Opprett et tomt repository på github.com (f.eks. `fjellvin`).
3. Fra prosjektmappen:
   ```powershell
   git init
   git add .
   git commit -m "FjellVin v1"
   git branch -M main
   git remote add origin https://github.com/<ditt-brukernavn>/fjellvin.git
   git push -u origin main
   ```
   (GitHub Desktop: «Add existing repository» og «Publish» fungerer også.)
4. På github.com: **Settings → Pages → Source: GitHub Actions**. Workflowen `.github/workflows/deploy.yml` bygger og publiserer appen automatisk ved hver push.
5. Åpne appen på iPhone-en: `https://<ditt-brukernavn>.github.io/fjellvin/` → **Del → Legg til på Hjem-skjerm**.

## Vinmonopolet-tilkobling (Cloudflare Worker)

Vinmonopolet blokkerer direkte kall fra nettlesere, så appen bruker en liten proxy (Cloudflare Worker, gratis).

**Worker-URL (allerede deployet og forhåndsvalgt i appen):** `https://fjellvin-proxy.fjellvin-proxy.workers.dev`

Appen fungerer ut av boksen – ingen oppsett nødvendig. Vil du likevel bruke din egen worker:
**Innstillinger → Vinmonopolet-tilkobling → lim inn URL → Lagre**.

Slik deployer du din egen worker (valgfritt):

1. Logg inn på [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Create Worker**.
2. Åpne filen `worker/src/index.ts` i prosjektet, kopier **all kode** og lim inn i Worker-editoren → **Deploy**.
3. Gi workeren et navn (f.eks. `fjellvin-proxy`) – du får en URL som `https://fjellvin-proxy.<ditt-navn>.workers.dev`.
4. Åpne FjellVin-appen → **Innstillinger → Vinmonopolet-tilkobling** → lim inn worker-URL-en → **Lagre** → **Test tilkobling**.

Alternativt med wrangler CLI:
```powershell
cd worker
npm install
npx wrangler deploy
```

### Sikkerhetsnotat

Workeren bruker Vinmonopolets åpne nettside-endepunkter – den trenger **ingen** API-nøkkel. Nøkkelen som ble delt i chatten bør regenereres på [vinmonopolet.no/API-nøkkel](https://www.vinmonopolet.no/os/lovvalg) og aldri legges inn i app-kode.

## iOS-app (TestFlight)

Appen pakkes som en ekte iOS-app med [Capacitor](https://capacitorjs.com) og bygges i skyen via GitHub Actions (macOS-runner). Signatur og upload til TestFlight håndteres av fastlane med en App Store Connect API-nøkkel.

**Krever engangsoppsett (secrets i GitHub-repoet):**
- `ASC_KEY_ID` – Key ID fra App Store Connect API-nøkkelen
- `ASC_ISSUER_ID` – Issuer ID
- `ASC_KEY_P8_BASE64` – innholdet av `AuthKey_<KEY_ID>.p8`, base64-kodet

**Bygge og sende til TestFlight:**
1. Push endringer til `main` (PWA deployes automatisk).
2. På github.com: **Actions → iOS TestFlight → Run workflow** (gjøres manuelt for å spare macOS-minutter).
3. Buildene dukker opp i [App Store Connect](https://appstoreconnect.apple.com) → TestFlight after processing (ca. 5–15 min).
4. Installer [TestFlight](https://apps.apple.com/app/testflight/id899247664) på iPhone-en og accepter invitasjonen.

**Lokalt (kun synkronisering av web-assets til iOS-prosjektet):**
```powershell
npm run build
npx cap sync ios
```

Selve bygget krever Xcode (kun macOS), derfor gjøres det i CI. `AuthKey_*.p8`-filer er ignorert av git og skal aldri committes.

## Struktur

```
src/
  pages/        Oversikt, Viner, Skann, Innstillinger m.m.
  components/   UI-deler (WineCard, QuantityControl, ...)
  db/           Dexie/IndexedDB – lokal lagring
  lib/          Vinmonopolet-klient, formatering, backup
worker/         Cloudflare Worker-proxy for Vinmonopolet
scripts/        Ikon-generering (sharp)
```