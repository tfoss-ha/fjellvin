# FjellVin – sjekkliste for App Store-innsending

Alt materiale er forberedt. Følg rekkefølgen under. Status per 23. desember 2026.

## ✅ Allerede på plass

| Ting | Status |
|---|---|
| Apple Developer Program-medlemskap | ✅ |
| App-oppføring i App Store Connect (ID 6851308496, bundle `no.tfoss.fjellvin`) | ✅ |
| App Store-icon: `appstore/AppIcon-1024.png` (1024×1024, RGB, ingen alpha) | ✅ |
| Personvernerklæring: https://tfoss-ha.github.io/fjellvin/privacy.html | ✅ (bytt ut e-postplaceholder før innsending!) |
| TestFlight-build (0.2.2/build 6, state VALID) | ✅ |
| Eksport-compliance-svar: «None of the algorithms mentioned above» | ✅ (brukt i TestFlight) |

## Steg 1 – Ny build med versjon 1.0.0

`codemagic.yaml` er oppdatert til marketing version **1.0.0**. Kjør en ny build i Codemagic
(workflow «FjellVin iOS TestFlight» → Start new build). Builden lastes opp til App Store Connect
og kan velges på versjonssiden i steg 4.

## Steg 2 – App-informasjon (App Store Connect → FjellVin → App Information)

- **Personvernerklæring-URL (Privacy Policy URL):** `https://tfoss-ha.github.io/fjellvin/privacy.html`
- **Content Rights:** Ikke tredjeparts innhold → «No»
- **Advertising:** «No»

## Steg 3 – Metadata (iOS App Information)

**Navn:** FjellVin

**Undertittel (maks 30 tegn):**
```
Din vinkjeller i lomma
```

**Skildring (maks 4000 tegn):**
```
FjellVin er din personlige vinkjeller – for deg som tar vinlageret på alvor, hjemme eller på hytta.

REGISTRER RASKT
Søk opp vinen i Vinmonopolet mens du handler, og la appen fylle ut navn, årgang, bilde og pris automatisk. Eller scan strekkoden i butikken for samme effekt.

FLERE LAGERPUNKTER
Fordel vinene på plassene dine – opprett lagrene du vil bruke i Innstillinger, og flytt vinene enkeltvis mellom dem når anledningen byr seg.

OVERSIKT SOM VIRKER
Se oversikt over lageret, verdien og plasseringene. Skjul totalprisen med ett trykk når du vil vise appen for andre.

FUNKERER OFFLINE
Dårlig dekning på hytta? Ingen problem. FjellVin er offline-først: alt lagres på telefonen, og Vinmonopolet-oppslag hentes når du kommer på nett igjen.

INEGEN PLACEHOLDER-KONTO
Ingen konto, ingen sky, ingen sporing. Dine data tilhører deg – eksporter sikkerhetskopi som JSON når du vil.
```

**Nøkkelord (maks 100 tegn):**
```
vin,vinkjeller,vinlager,vinmonopolet,lagerliste,rødvin,hvitvin,bobler,skanner,barcode,wine,cellar
```

**Hovedkategori:** Mat og drikke (Food & Drink)
**Sekundærkategori:** Livsstil (Lifestyle)

**Støtte-URL:** `https://tfoss-ha.github.io/fjellvin/`

## Steg 4 – Skjermbilder

Ta screenshots på iPhone (bumper + volum opp). Fane «iOS App Information» → last opp i de
størrelsene App Store Connect krever (vises i opploaderen; typisk 6.9-tommers og en eldre størrelse).

Anbefalte skjermene (3–6 per størrelse):
1. **Oversikt** (dashboard med verdi og plasseringer)
2. **Vinliste** med filter
3. **Vinmonopolet-søk** i registreringsskjemaet
4. **Skanneren** med strekkode
5. **Vindetalj** (med «Flytt til annet sted»)
6. **Innstillinger** (steder + pris-toggle)

## Steg 5 – Versjonssiden (iOS App → versjon 1.0.0)

- **Version:** 1.0.0
- **What's New:**
  ```
  Første offisielle versjon av FjellVin. Bygg vinlageret, søk i Vinmonopolet, scan strekkoder og hold styr på flere lagrepunkter – offline og på norsk.
  ```
- **Build:** velg den nyeste 1.0.0-builden fra Codemagic
- **App Store Version Release:** vel **«Automatically release this version»** (valgt strategi: appen publiseres ved godkjenning, installeres på enhetene, og fjernes deretter fra salg – se steg 10)

## Steg 6 – Age Rating (aldersgrense)

Svar ærlig. Appen refererer til alkohol (vinnavner, prislager) uten å vise drukking –
velg «few or light references»-alternativet. Forventet resultat: 12+ eller 17+ (begge er
akseptable for formålet; 17+ begrenser ikke installasjon fra TestFlight eller purchase history).

## Steg 7 – Export Compliance

- «None of the algorithms mentioned above»
- Om spurt om unntak: appen bruker kun HTTPS/TLS via operativsystemet (standard unntak).

## Steg 8 – App Review-information

- **Demo-account:** trengs ikke (ingen innlogging) – oppgi «No login required».
- **Notes:**
  ```
  FjellVin krever ingen innlogging og fungerer offline. For å teste Vinmonopolet-oppslaget:
  søk for eks. «Rødvin» eller «Barolo», eller bruk skanneren med en vilkårlig EAN-kode.
  Appen lagrer alle data lokalt på enheten.
  ```
- **Kontaktopplysninger:** fyll inn dine (samme som i TestFlight test-info).

## Steg 9 – Send til review

Trykk «Add for Review» → «Submit». Godkjenning tar vanligvis 1–3 dager.

## Steg 10 – Etter godkjenning (valgt strategi: auto-release → installer → fjern fra salg)

Du valgte **«Automatically release this version»** (releaseType AFTER_APPROVAL).
Når appen går live (status `READY_FOR_SALE`), gjør following:

1. **Installer FØRST:** søk «FjellVin» i App Store på iPhone-en (og vennenes telefoner) – installer med en gang
2. **Fjern deretter fra salg:** App Store Connect → FjellVin → venstremeny **Pricing** → **Remove App From Sale** (bekreft). Appen forsvinner fra App Store innen 24 timer
3. De som har installert **beholder appen for alltid**, får oppdateringer, og kan laste den ned på nytt fra purchase history
4. Vil du gjøre appen offentlig igjen: **Add to Sale** (navn, history og anmeldelser beholdes)

Merk: venner som vil installere etter fjerning, krever midlertidig re-listing (steg 4) – eller fortsett med TestFlight for dem.

## Husk før innsending

- [x] Bytt `SETTINN-EPOST@EKSEMPEL.NO` i `public/privacy.html` mot reell e-post og push ✅ (tbfoss@icloud.com)
- [ ] Ny 1.0.0-build fra Codemagic
- [ ] Skjermbilder fra iPhone