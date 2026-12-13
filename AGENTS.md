# AGENTS.md — shaorma-la-clemi

Acest fișier descrie tehnologiile folosite, structura proiectului și regulile stricte pentru a menține codul curat și sigur.  
**Nu face commit decât dacă utilizatorul o cere explicit.**

## Tehnologii folosite

### Frontend (vanilla, fără bundler)
- HTML5, CSS3 (variabile în `:root`, layout responsiv).
- JavaScript clasic (stil ES5-ish în codul existent: `var`, funcții), încărcat cu `defer`.
- Fără framework (React/Vue etc.), fără TypeScript, fără bundler.
- Fără lint/typecheck configurat în repo.
- PWA:
  - Site principal: `manifest.json`, `sw.js`, iconițe `icon-192.png`, `icon-512.png`.
  - Admin separat: `admin/manifest.json`, `admin/sw.js`, scope dedicat `/admin/`.
- Sursă de adevăr pentru date de contact/URL/adresă: `site-config.js` (`window.SITE_CONFIG`), folosit de `app.js` pentru injectare în elemente cu atribute `data-site*` / `data-href*` / `data-partner*`.

### Backend local (dezvoltare)
- Node.js.
- Express `^4.21.2`.
- `better-sqlite3` `^13.2.0` (SQLite local).
- `multer` `^1.4.5-lts.1` (upload-uri, conform dependențelor).
- Pornire: `npm start` → rulează `server.js` pe `http://localhost:3000` (implicit).
- Autentificare admin local implicit: `admin` / `clemi2026` (suprascris cu `ADMIN_USER` / `ADMIN_PASSWORD`).
- Sesiuni simple în memorie (`Set`) + limitare simplă a încercărilor de login (în `server.js`).

### Backend producție (Firebase)
- Firebase Hosting cu `public: "."` (rădăcina repo-ului).
- Firebase Cloud Functions (Node.js 22), sursă în `functions/`:
  - dependențe: `express`, `firebase-admin`, `firebase-functions`, `multer`.
  - endpoint principal API expus prin rewrite către funcția `api` în regiunea `europe-west1`.
- Firestore (reguli în `firestore.rules`).
- Configurație: `firebase.json`, proiect în `.firebaserc`.
- Deploy (doar la cerere): `firebase deploy` sau scripturile din `functions/package.json`.

### Date și stocare
- Local: SQLite în `data/clemi.db` (git-ignored, creat automat). Exemple de tabele: `prize_codes`, `surprise_config` (cu migrații prin `ensureColumn` în `server.js`).
- Producție: Firestore (prin `firebase-admin`), cu reguli în `firestore.rules`.
- Date statice: `products.json`, resurse în `assets/`.

### Tooling
- npm scripts:
  - root: `npm start`
  - `functions/`: `npm run serve`, `npm run deploy` (Firebase emulators/deploy)
- Nu există test runner/linter/typecheck configurat în repo.
- Deploy Firebase se face doar la cerere explicită.

## Structura folderelor

Rădăcina proiectului este și root-ul de hosting Firebase (`firebase.json` → `"public": "."`). Fișierele web principale stau direct în rădăcină (fără `src/` sau `public/` separat pentru app-ul principal).

### Rădăcină (fișiere importante)
- `index.html` — pagina principală (meniu, livrare, recenzii, locație).
- `styles.css` — stiluri globale ale site-ului principal.
- `app.js` — logică frontend principală (meniu, limbă, linkuri, header etc.).
- `site-config.js` — config global `window.SITE_CONFIG` (telefon, URL-uri, adresă, parteneri etc.).
- `products.json` — sursa meniului (consumată de frontend și API).
- `legal.html`, `404.html` — pagini statice.
- `manifest.json`, `sw.js` — PWA site principal.
- `icon-192.png`, `icon-512.png` — iconițe PWA.
- `robots.txt` — reguli crawlere (include restricții pentru zone precum `/surpriza/`, `/admin/` conform setărilor existente).
- `server.js` — server local Express (doar dezvoltare; nu se publică ca static hosting în fluxul normal).
- `package.json`, `package-lock.json` — dependențe și scripturi root.
- `firebase.json`, `.firebaserc` — configurare Firebase Hosting/Functions/Firestore.
- `firestore.rules` — reguli Firestore.
- `opencode.json`, `.gitignore` — configurări proiect/repo.

### Foldere principale
- `surpriza/` — aplicație/pagină izolată pentru mini-joc („Surpriza Zilei”): `index.html`, `surpriza.js`, `surpriza.css` (cu comportamente și note SEO/documentate în proiect).
- `admin/` — panou de administrare: `index.html`, `admin.js`, `admin.css`, plus PWA separat (`manifest.json`, `sw.js`) cu scope `/admin/`.
- `functions/` — cod Firebase Functions (implementarea API în producție), inclusiv `package.json` și logica serverless.
- `assets/` — imagini și resurse statice (logo, hero, produse etc.).
- `data/` — date locale (ex. `clemi.db`), git-ignored.

### Foldere generate/locale (nu edita manual)
- `node_modules/`, `.firebase/`, `.git/` și alte cache-uri locale — generate de unelte; evită modificările manuale.

## Reguli stricte pentru cod curat și sigur

1. **Sursă unică și sincronizare API (local ↔ producție)**  
   Orice modificare a API-ului trebuie făcută atât în `server.js` (local), cât și în `functions/index.js` (producție). Păstrează compatibilitatea schemelor și a câmpurilor existente (ex. `ref`, `device_id`, `deviceId`, structuri pentru coduri/premii), și menține comportamentul documentat pentru endpointurile folosite de frontend/admin.

2. **Fără expunere accidentală a fișierelor sensibile**  
   Nu muta și nu expune prin hosting/static fișiere precum `server.js`, conținutul `data/`, fișiere locale sensibile (`.env*` dacă apar), chei/secrete sau artefacte de dezvoltare. Respectă regulile din `firebase.json` (ignore/rewrites) și practicile existente; nu adăuga rute statice pentru resurse private.

3. **Vanilla + consistență tehnică și de structură**  
   Nu introduce bundler/framework/TypeScript fără decizie explicită. Păstrează stilul existent (JavaScript clasic, CSS cu variabile, scripturi cu `defer`). Pentru date de contact, linkuri și configurări globale, folosește `site-config.js` ca sursă de adevăr și păstrează coerența cu structura curentă a fișierelor din rădăcină.

4. **Disciplină PWA și cache (evită stări vechi la utilizatori)**  
   La modificări în fișiere statice importante (`styles.css`, `app.js`, `admin.js`, CSS/JS din `admin/` și `surpriza/`, manifeste relevante), incrementează `CACHE_NAME` în `sw.js` și/sau `admin/sw.js` după caz. Nu cache-ui rutele `/api/**`. Păstrează scope-urile separate: admin rămâne cu propriul service worker/manifest în `/admin/`.

5. **Siguranță minimă și fără regresii**  
   Nu slăbi mecanismele existente de autentificare, rate limit și sesiuni din `server.js`/Functions. Validează și curăță inputurile pe rutele API (în special coduri, `ref`, ID-uri de dispozitiv, uploaduri) și evită logarea datelor sensibile. Pentru modificări în `firestore.rules`, fă-le doar când este necesar și documentează intenția; nu schimba reguli „de dragul schimbării”.

## Note operaționale
- Nu face commit decât dacă utilizatorul cere explicit.
- Modificările de deploy Firebase se execută doar la cerere explicită.