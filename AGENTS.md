# AGENTS.md — Shaorma La Clemi

Ghid pentru viitoarele sesiuni de lucru. **Nu face commit decât dacă utilizatorul o cere explicit.**

## Pornire locală

```bash
npm start        # rulează server.js pe http://localhost:3000
```

`server.js` (Express) este serverul de dezvoltare: servește fișierele statice din rădăcină **și** API-ul local.
Login admin implicit: `admin` / `clemi2026` (suprascrie cu `ADMIN_USER` / `ADMIN_PASSWORD`).
Baza de date SQLite: `data/clemi.db` (git-ignored, creată automat).

Nu există lint/typecheck configurat în proiect. Verifică JS cu `node --check <fisier>.js`.

## Structura rădăcinii

Rădăcina folderului **este** root-ul de hosting Firebase (`firebase.json` → `"public": "."`).
Fișierele web stau direct în rădăcină — nu muta nimic în `src/` sau `public/`.

| Cale | Rol |
|---|---|
| `index.html` | Pagina principală (meniu, livrare, recenzii, locație) |
| `styles.css` | Tot CSS-ul paginii principale |
| `app.js` | JS-ul paginii principale (meniu, limba, linkuri, header) |
| `site-config.js` | Config global expus ca `window.SITE_CONFIG` (telefon, URL-uri, adresă) |
| `products.json` | Meniul (citit de `app.js` și de `GET /api/products`) |
| `surpriza/` | Mini-jocul păcănele, pagina izolată `/surpriza/` |
| `admin/` | Panoul de administrare (`admin/index.html`, `admin.js`, `admin.css`) |
| `admin/manifest.json` + `admin/sw.js` | PWA separat pentru admin (scope `/admin/`) |
| `functions/` | Firebase Functions (`api`) — implementarea din producție a acelorași endpoint-uri |
| `firestore.rules` | Reguli Firestore (modificate doar intenționat) |
| `firebase.json` | Hosting + rewrites + functions + firestore |
| `robots.txt` | Blochează `/surpriza/` și `/admin/` la crawlere |
| `legal.html` | Termeni, confidențialitate, alergeni |
| `manifest.json` + `sw.js` | PWA site principal (instalare + cache offline) |
| `icon-192.png` / `icon-512.png` | Iconițe PWA (decupaj din `assets/logo.jpeg`) |
| `server.js` | Server local Express (nu se deployează; blocat de static host) |
| `assets/` | Imagini (`logo.jpeg`, `hero-shaorma*.jpg`, produse) |
| `data/` | SQLite local (git-ignored) |

## Pagina `/surpriza/`

Creată prin extragerea mini-jocului din pagina principală. Nu re-integra jocul în `index.html`.

- `surpriza/index.html` — HTML-ul jocului + cardul de ofertă + header cu switch RO/EN + buton de întoarcere + footer cu disclaimer
- `surpriza/surpriza.css` — tot CSS-ul `.slot-*` / `.offer-*` / confetti; încarcă și `../styles.css` pentru stilurile de bază
- `surpriza/surpriza.js` — logica jocului, a ofertelor și a limbii (IIFE proprie, independent de `app.js`)

Detalii importante:

- `<meta name="robots" content="noindex, nofollow">` în `<head>` — **păstrează-l**.
- `robots.txt` (rădăcină) conține `Disallow: /surpriza/` și `Disallow: /admin/`.
- Butonul „← Înapoi la pagina principală / Back to home" → `/` (bilingv, `data-ro` / `data-en`).
- Footer: promoție 100% gratuită, fără bani reali, premii exclusiv produse/reduceri Shaorma La Clemi.
- Căile relative din pagină: `../styles.css`, `../site-config.js`, `../assets/logo.jpeg`.
- Elemente cu id-uri folosite de JS: `#surprise-eyebrow`, `#surprise-title`, `#surprise-sub`
  (textele de titlu se schimbă dinamic după mod), `#slot-machine` (mod joc) și `#offer-card` (mod ofertă).
- Layout pe un singur ecran: `<body class="surprise-page-body">`, `#surpriza` are
  `min-height: calc(100svh - var(--header-h))`, `.slot-section > .wrap` e flex column, iar
  `.surprise-back-row` are `margin-top: auto`, deci titlul + cardul + butonul înapoi încap fără scroll.
  Media queries pe `max-height` (700 / 640 / 500px) compactează spațierea pe ecrane scurte
  (ascund marquee-ul/emoji decorativ, micșorează rolele și butoanele).

### Modurile active (`GET /api/surprise/config`)

La încărcare, `loadSurpriseMode()` cere configul și afișează un singur mod:

| Mod | Ce vede clientul |
|---|---|
| `joc` | Mini-jocul de păcănele existent (comportamentul implicit) |
| `gratuit` | Card festiv + buton „Revendică codul / Claim code" + cod unic + QR |
| `reducere` | Card festiv cu textul reducerii + buton „Vezi meniul / View menu" spre `/`; **fără** cod, **fără** QR, **fără** limită zilnică |

- Textele ofertei sunt bilingve (`offerRo` / `offerEn`) și se injectează pe `#offer-title` cu
  `setBilingual(..., asHtml=true)` → `innerHTML` + `sanitizeOfferHtml()` (whitelist tags/styles).
  Elementul primește `data-html="1"`; `applyLanguage()` ramână pe `textContent` fără acest atribut.
- Detaliile (`detailsRo` / `detailsEn`) se injectează identic pe `#offer-details`, **sub titlu și
  deasupra butonului „Vezi meniul"**, în ambele moduri de ofertă; dacă un text lipsește, se
  completează cu cealaltă limbă, iar dacă lipsesc ambele `#offer-details` rămâne `hidden`.
- `#surprise-sub` (subtitlul secțiunii) se schimbă după mod; `#offer-sub` (din card) e afișat **doar în `gratuit`**.
- Cuvântul secret (`#offer-secret-wrap`) și generarea codului există **doar în `gratuit`**.
  Dacă adminul l-a setat, serverul **refuză** revendicarea fără el
  (`403`, `reason: secret-required | secret-invalid`).
- Limita de **1 cod de ofertă pe zi per dispozitiv** se aplică tot doar în `gratuit`
  (`localStorage.clemi_device_id`); serverul returnează codul existent cu `alreadyClaimed: true`.
- Starea zilnică locală: `clemi_offer_daily_v2` (cheie `dayKey` + `code`), ca la joc (`clemi_slot_daily_v2`).
- În `reducere`, `#offer-menu-btn` (`href="/"`, text bilingv „Vezi meniul / View menu") înlocuiește
  butonul de revendicare; `#offer-sub`, `#offer-claim-btn`, `#offer-secret-wrap`, `#offer-result`
  și `#offer-error` rămân ascunse, iar `setupOfferClaim()` nu este apelat
  (deci nici `POST /api/surprise/claim`).
- `[hidden] { display: none !important; }` în `styles.css` — **obligatoriu**. `.btn` și `.offer-secret`
  setează `display`, deci fără regula asta atributul `hidden` e ignorat de browser și elementele
  rămân vizibile. (`admin.css` are deja aceeași regulă.)


### Editor rich text pentru descrierea ofertei (admin)

- Câmpurile `Descriere ofertă (RO)/(EN)` (`#surprise-offer-ro/en`) și
  `Detalii / Condiții ofertă (RO)/(EN)` (`#surprise-details-ro/en`) sunt **contenteditable**
  (`.rt-area`), nu `<input>`; toate patru sunt în `#offer-fields` (ascuns când modul e `joc`).
- Toolbar (`.rt-toolbar`): Bold/Italic/Underline (`execCommand`), culori
  `#e6392f` / `#ffc93c` / `#ffffff` / `#111111` (wrap `<span style="color:...">`),
  mărimi Normal / Mare (`1.4em`) / Titlu (`1.9em`), aliniere stânga/centru
  (`area.style.textAlign` → la save se salvează wrapper `<div style="text-align:...">`).
- Enter → `insertLineBreak` (`<br>` plat); paste → text/plain cu `<br>`.
- `mousedown` pe toolbar → `preventDefault` (nu se pierde selecția).
- Sanitizer **identic** în `admin/admin.js` și `surpriza/surpriza.js`:
  tags `b,strong,i,em,u,br,span,div,p`; style doar color/font-size/text-align/
  font-weight/font-style/text-decoration din whitelist; unwrap restul; `align` → `text-align`.
- Server: `cleanOfferText()` în `server.js` **și** `functions/index.js` (regex echivalent) →
  **fără limită de caractere** (doar sanitizare HTML). `.rt-area` nu mai are `max-height` —
  editorul crește odată cu textul. `prizeRo` din coduri se afișează în admin cu `stripHtml()`.
- Preview (`.rt-preview`) sub fiecare editor — arată cardul dark similar cu `/surpriza/`.
- `sw.js`: `CACHE_NAME` **`clemi-static-v9`**; `admin/sw.js`: **`clemi-admin-v3`** (SHELL → `manifest-admin.json`).


### Urmărire sursă `?ref=`

- `/surpriza/?ref=tiktok` → eticheta e curățată (lowercase, `[a-z0-9_-]`, max 40), păstrată în
  `localStorage` (`clemi_ref_tag`) și trimisă la **oricare** generare de cod (`/api/spin` și `/api/surprise/claim`).
- Câmpurile salvate: `ref` și `device_id` (SQLite) / `ref` și `deviceId` (Firestore).
- În admin, coloana „Sursă (ref)" din lista de coduri + linia „Sursă (ref)" în bannerul de validare
  (la scanare QR sau căutare). Căutarea include și `ref`.

## Butonul plutitor (pagina principală)

- Markup: `index.html`, ultima parte a `<body>`, clasa `.surprise-fab`, `href="/surpriza/"`.
- Atribute bilingve: `data-ro="🎁 Surpriza Zilei"` / `data-en="🎁 Daily Surprise"`.
- CSS: `styles.css`, regula `.surprise-fab` (lângă `.sticky-bar`).
  - mobil: `position: fixed; right: 16px; bottom: calc(90px + env(safe-area-inset-bottom, 0px));` (deasupra barei Call/Order, `z-index: 70`)
  - desktop `@media (min-width: 768px)`: `right: 24px; bottom: 24px;`
  - glassmorphism: fundal `rgba(245, 185, 66, 0.78)`, `backdrop-filter: blur(14px)`, border `rgba(255,255,255,0.35)`, inel interior alb.
- Este tradus automat de `applyLanguage()` din `app.js` (ca orice element cu `data-en`).

## Navigație header pe mobil (`< 900px`)

- `.main-nav` e `display: none` pe baza, dar în `@media (max-width: 899px)` devine al doilea rând al
  header-ului: `.header-inner { flex-wrap: wrap; row-gap: 6px }` + `.main-nav { order: 3; width: 100% }`.
- Rezultat: rândul 1 = brand + RO/EN, rândul 2 = Meniu / Livrare / Recenzii / Locație
  (`justify-content: space-between`, cu `border-top` de separare).
- Header-ul crește de la 64px la ~91px pe mobil → `.section { scroll-margin-top: 100px }`
  în același media query (cel desktop rămâne 76px), ca țintele `#meniu/#livrare/#recenzii/#locatie`
  să nu ascundă sub header la click.
- `index.html` nu se modifică — doar CSS; link-ul „Locație" (`#locatie`) e calea rapidă spre hartă/program.

## Legătura cu `/admin/` (fluxul premiilor)

1. `surpriza/surpriza.js` apelează `POST /api/spin` (mod joc) sau `POST /api/surprise/claim` (doar mod `gratuit`)
   → primește `prizeId`, `symbol`, `prizeRo`, `prizeEn`, `code` (± `ref`).
2. Codul se salvează în `localStorage` sub cheia `clemi_slot_daily_v2` (joc) sau `clemi_offer_daily_v2` (ofertă).
3. La revendicarea pe WhatsApp (doar mod joc): `POST /api/codes/:code/claim-click` (`navigator.sendBeacon`).
4. QR-ul din rezultat duce către același panou de validare:
   `https://shaorma-la-clemi-ro-7aae1.web.app/admin/#codes?code=<CODE>`
5. În `/admin/`, codul se marchează ca folosit prin `POST /api/codes/:code/use` (necesită autentificare).
6. În modul `reducere` nu se cere niciun endpoint: doar `GET /api/surprise/config` + link spre `/`.

### Panoul „Surpriza Zilei" (`admin/` → tab-ul `data-tab="surprise"`)

- Trei radio-uri: `joc` / `gratuit` / `reducere` (`input[name="surprise-mode"]`).
- Câmpuri bilingve `#surprise-offer-ro` / `#surprise-offer-en` (ascunse când modul e `joc`).
- Câmp opțional `#surprise-secret` (`#surprise-secret-field` + `#surprise-secret-hint`) — „Cuvânt secret TikTok";
  **vizibil doar în modul `gratuit`** (în `reducere` e fără sens, pentru că nu se revendică nimic).
- Nota `#reducere-note` se afișează doar în modul `reducere` și explică absența codului/QR-ului.
- Se salvează cu `PUT /api/surprise/config`; se încarcă cu `GET /api/surprise/config`
  (varianta autentificată conține și `secretWord`, cea publică doar `secretRequired: true`).
- Stocare: tabelă SQLite `surprise_config` (rând unic `id = 1`) / document Firestore `settings/surprise`.

Endpoint-uri API (identice local în `server.js` și în producție în `functions/index.js`):

| Endpoint | Acces | Rol |
|---|---|---|
| `POST /api/spin` | public | Generează premiul + codul unic (acceptă `ref`, `deviceId`) |
| `POST /api/surprise/claim` | public | Cod de ofertă (`gratuit`), 1/zi per dispozitiv, verifică `secretWord` |
| `GET /api/surprise/config` | public | Modul activ + textele ofertei + detaliile (`secretWord` doar autentificat) |
| `PUT /api/surprise/config` | `requireAuth` | Salvează modul, textele, detaliile și cuvântul secret |
| `POST /api/codes/:code/claim-click` | public | Marchează click-ul WhatsApp |
| `GET /api/products` | public | Meniu |
| `GET /api/codes` | `requireAuth` | Listă coduri pentru admin (căutarea include `ref`) |
| `POST /api/codes/:code/use` | `requireAuth` | Validează un cod |
| `POST /api/login`, `/api/logout`, `GET /api/auth/status` | public | Sesiune admin (cookie `clemi_session`) |

**Dacă modifici API-ul, schimbă atât `server.js` (local), cât și `functions/index.js` (producție).**
Schema codurilor trebuie să rămână compatibilă: `prize_codes` are coloanele `ref` și `device_id`
(migrare automată prin `ensureColumn`), Firestore primește câmpurile `ref` și `deviceId`.

## Firebase

- Hosting: root-ul repo-ului, rewrites pentru `/admin`, `/admin/**` → `admin/index.html` și `/api/**` → function `api` (europe-west1).
- Nu este nevoie de rewrite pentru `/surpriza/`: folderul are `index.html`, deci e servit direct.
- **Fișierele statice existente bat rewrites** (cum e clasicul SPA `**` → `index.html`), deci
  `/admin/sw.js` și `/admin/manifest.json` se servesc ca fișiere, nu prin rewrite-ul `/admin/**`.
- Firestore: `firestore.rules`. Functions: `functions/` (nodejs22).
- Deploy: `firebase deploy` (doar la cerere).

## PWA (Etapa 3) — două aplicații separate

| | Site clienți | Panou admin |
|---|---|---|
| Manifest | `manifest.json` (rădăcină) | `admin/manifest.json` |
| Service worker | `sw.js` (rădăcină) | `admin/sw.js` |
| Nume | „Shaorma La Clemi" / „La Clemi" | „Admin La Clemi" / „Admin Clemi" |
| `start_url` / `scope` | `/` | `/admin/` (scope `/admin/`) |
| Cache | `clemi-static-v9` | `clemi-admin-v3` |
| Legare | `index.html`: `<link rel="manifest">` + `<script>` cu `navigator.serviceWorker.register("/sw.js")` | `admin/index.html`: idem cu `/admin/manifest.json` și `/admin/sw.js` |

Detalii importante:

- **Doar un SW controlează un scope.** `/admin/**` e preluat de `admin/sw.js` (scope mai specific);
  `sw.js` **ignoră explicit** `/admin/**` și `/api/**` ca să nu se ceară pe sine.
- **`/api/**` trece mereu pe rețea** (niciodată cache) — altfel editările din admin nu s-ar vedea.
- **`products.json` e cache-first cu cheie normalizată** (fără `?v=`), dar e suprascriis imediat de
  `GET /api/products` din `app.js`, deci meniul rămâne proaspăt.
- **HTML**: rețea-întâi cu fallback la cache (offline). **CSS/JS/imagini**: cache-first.
- **`cache.addAll` e înlocuit cu `cache.add(...).catch()`** per URL — un singur URL lipsă nu strică instalarea.
- **La orice modificare a fișierelor statice (`styles.css`, `app.js`, `admin.js`, `*.css`, `*.js`),
  mărește `CACHE_NAME`** (acum `clemi-static-v9` / `clemi-admin-v3`), altfel utilizatorii
  vechi primesc din cache varianta veche. `skipWaiting()` + `clients.claim()` fac schimbul imediat.
- **Iconițe**: `icon-192.png` / `icon-512.png` generate din `assets/logo.jpeg` — decupaj pătrat 500×500
  centrat pe marcajul shaormăi (centru `777, 345`), fără textul „SHAORMA". Regenerate cu PowerShell +
  `System.Drawing` (nu există ImageMagick/Python în mediu). Ambele manifesturi le referă identic.
- Instalabil pe telefon: HTTPS (Firebase) sau `localhost`. Adminul se instalează ca aplicație
  **separată** (nume + scope + iconițe proprii de intrare), deci scannerul QR se deschide standalone.


## Etapa 4 — conținut real, livrare și ANPC

Sursa adevărului pentru datele de contact este **`site-config.js`** (`window.SITE_CONFIG`).
`app.js` le injectează în orice element cu `data-site` / `data-site-en` / `data-href` / `data-partner`.

- **Adresă**: `Strada Amaradia nr. 31A, Craiova, Dolj` (`address` / `addressEn`).
  Textele de rezervă din `index.html` și `legal.html` trebuie actualizate **manual** odată cu configul.
- **Program**: `hours` / `hoursEn` = „Luni - Vineri: 10:00 - 22:00 | Sâmbătă - Duminică: 11:00 - 22:00".
- **Hartă**: `mapsQuery = "Shaorma La Clemi, Strada Amaradia 31A, Craiova"` — din el derivă automat
  iframe-ul (`setupMap`), butonul Google Maps, butonul Waze și linkul de recenzie Google.
  Nu există `.map-fallback` (textul „Bloc interactiv Google Maps" a fost șters).
- **Livrare** (`cfg.delivery`): `wolt` și `bolt` au URL real → `setupDelivery()` scoate clasa `is-soon`,
  badge-ul „Curând" și pune „Comandă acum". `glovo` rămâne `""` → card `is-soon`.
  **Cardul Tazz a fost eliminat complet** (HTML + cheia `delivery.tazz` + `.partner-logo-tazz`).
  - Wolt: `https://wolt.com/ro/rou/craiova/restaurant/shaorma-la-clemi-6af6fc813b7f8a1c7291430e`
  - Bolt: `https://food.bolt.eu/en/1052-craiova/p/5362931-shaorma-la-clemi/`
  - `.partners` are **3** carduri: `repeat(3, ...)` de la 1200px; între 680–1199px al treilea card
    ocupă toată lățimea rândului (`.partners > :last-child { grid-column: 1 / -1 }`).
- **ANPC**: textele „SAL"/„SOL" au fost înlocuite cu **badge-uri SVG inline** în `index.html`
  (`<svg class="anpc-badge">`, `viewBox="0 0 168 56"`, id-uri unice `anpcSalClip` / `anpcSolClip` /
  `anpcStar`). Linkuri: SAL → `https://anpc.ro/ce-este-sal/`, SOL → `https://ec.europa.eu/consumers/odr`
  (`anpcSalUrl` / `anpcSolUrl`). Nu există imagini ANPC în `assets/`.
  `setupAnpcIcons()` rămâne un hook: dacă `salIcon` / `solIcon` primesc un URL, injectează `<img>`.
- **Texte demonstrative șterse** (nu le reintroduce): „Grila este pregătită...",
  „Secțiunea este pregătită pentru conectarea unui widget Google Reviews",
  „Bloc interactiv Google Maps", „Aici pot fi adăugate pictogramele oficiale ANPC (SAL / SOL)".
- Corectură typo: „Totul proaspăt, zilnic" (era „proaspat ,").
- `legal.html` repetă adresa/programul în 3 locuri — ține-le în sincron cu `site-config.js`.
- `sw.js`: `CACHE_NAME` **`clemi-static-v9`** (mărit la Etapa 4, editor ofertă, glassmorphism FAB + nav mobil).


## Limba (RO/EN)

- Mecanism: atribute `data-en` pe element; textul inițional devine `data-ro` la prima aplicare.
- Stare în `localStorage` sub cheia `clemi-lang` (împărtășită de `/` și `/surpriza/`).
- Switch-ul: butoane `.lang-btn` cu `data-lang="ro" | "en"`.
- `surpriza/surpriza.js` are propria copie a logicii de limbă — ține-o în sincron cu `app.js` dacă schimbi mecanismul.

## Convenții

- Fără comentarii în cod, fără emoji în fișierele de cod (emoji doar în conținutul UI existent).
- Stil: JS clasic (ES5-ish, `var`, funcții) pentru compatibilitate; CSS cu variabile din `:root`.
- Nu introduce bundle-uri/npm în frontend — totul este vanilla, scripturi cu `defer`.
- Nu expune `server.js`, `data/`, `firebase.json` prin static host ( deja blocat în `server.js` ).
