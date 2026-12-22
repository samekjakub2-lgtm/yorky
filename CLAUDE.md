# Yorky

Mobilná zoznamka pre gay, bi a queer mužov na Slovensku a v Česku.
Progresívna webová aplikácia (PWA), neskôr prípadne natívny obal cez Capacitor.

## Produkt

- **Profil** – fotky, krátky popis, voliteľné údaje (vek, výška, záujmy, čo hľadám).
- **Discovery** – mriežka ľudí v okolí zoradená podľa vzdialenosti (zobrazuje sa len pásmo vzdialenosti).
- **Chat** – 1:1 správy v reálnom čase, odosielanie fotiek.
- **Bezpečnosť** – blokovanie, nahlasovanie, skrytie vzdialenosti, inkognito režim (prémium).
- **Prémium** – predplatné cez Stripe (napr. neobmedzené prehliadanie, inkognito, filtre).

### Citlivosť dát

Sexuálna orientácia je **osobitná kategória osobných údajov (čl. 9 GDPR)**. Únik dát môže viesť k
nedobrovoľnému outingu, vydieraniu alebo fyzickému ohrozeniu. Preto:

- minimalizácia dát – nezbierame nič, čo nevyhnutne nepotrebujeme,
- používateľ musí mať možnosť exportu dát a úplného zmazania účtu (vrátane fotiek, správ a predplatného),
- pri každom rozhodnutí má súkromie prednosť pred pohodlím či metrikami.

## Stack

| Oblasť         | Technológia                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------- |
| Aplikácia      | Next.js 16 (App Router, Turbopack), TypeScript `strict`, Tailwind CSS 4                           |
| Backend        | Supabase – Postgres + PostGIS, Auth, Storage, Realtime, Edge Functions                            |
| Auth v Next.js | `@supabase/ssr` (session v cookies, obnova v `src/proxy.ts`; overenie cez `getClaims()`)          |
| i18n           | `next-intl` – jazyky `sk`, `cs`                                                                   |
| PWA            | Web App Manifest (`src/app/manifest.ts`), service worker (`@serwist/turbopack`), Web Push (VAPID) |
| Platby         | Stripe Checkout + Customer Portal, webhook → tabuľka `entitlements`                               |
| Client state   | TanStack Query (dáta v klientských komponentoch, Realtime)                                        |
| Validácia      | Zod (formuláre, Server Actions, Route Handlers, Edge Functions)                                   |
| Testy          | Vitest (unit), Playwright (e2e na mobilnom viewporte), pgTAP (DB)                                 |
| Nasadenie      | Vercel (aplikácia), Supabase Cloud (DB, Edge Functions)                                           |
| Neskôr         | Capacitor (natívny obal pre iOS/Android)                                                          |

## Štruktúra priečinkov

```
src/
  app/
    (auth)/sign-in/         # prihlásenie e-mailovým OTP kódom
    (public)/               # verejný SEO obsah SK: sprievodca/[slug], mesta/[slug] (bez prihlásenia)
    cs/                     # česká úvodka + (content)/pruvodce/[slug], (content)/mesta/[slug]
    (app)/                  # chránená časť: discover, swipe (Karty), likes, chat, profile (+ spodná navigácia)
    admin/                  # interná správa (404 pre ne-adminov, 2FA, bez odkazu z appky)
    api/stripe/webhook/     # Route Handler pre Stripe webhook (zatiaľ nie je)
    api/health/             # ping pre externý monitor (token v hlavičke, 200/503)
    serwist/[path]/route.ts # zostaví a servuje /serwist/sw.js
    manifest.ts             # Web App Manifest (lokalizovaný)
    sw.ts                   # zdroj service workera (cache iba statiky, Web Push)
    providers.tsx           # TanStack Query + registrácia service workera
  components/               # znovupoužiteľné UI komponenty (bez dátovej logiky)
  features/                 # doménová logika podľa funkcie
    <feature>/actions.ts    #   Server Actions ('use server', Zod) – všetky zápisy
    <feature>/api.ts        #   TanStack Query hooky – čítanie v klientovi
    <feature>/*-view.tsx    #   klientské UI danej obrazovky
    auth/ discovery/ swipe/ likes/ profile/ chat/ premium/ safety/ push/ admin/ onboarding/ email/
    seo/ guide/ cities/     #   verejný obsah: metadata, JSON-LD, cesty, Sprievodca, mestá
  lib/
    supabase/
      client.ts             # prehliadačový klient (publishable key)
      server.ts             # serverový klient s cookies používateľa
      admin.ts              # service_role – `import 'server-only'`, iba webhooky/admin úlohy
    action-result.ts        # jednotný výsledok Server Actions
    db-error.ts             # chyba DB → kód pre UI + hlásenie pádu databázy
    monitoring/             # anonymné hlásenie serverových chýb na webhook (docs/monitoring.md)
    env.ts                  # verejné NEXT_PUBLIC_* premenné (Zod)
    platform/               # geolokácia, obrázky (EXIF), push – rozhranie pre neskorší Capacitor
  i18n/                     # next-intl: config.ts (jazyky), request.ts (výber jazyka)
  proxy.ts                  # (Next 16 náhrada middleware) obnova session, ochrana rout
  __tests__/                # Vitest
  types/database.ts         # GENEROVANÉ: `npm run db:types`
messages/
  sk.json  cs.json          # preklady (namespace = kľúč na najvyššej úrovni)
  global-error.json         # iba texty pre global-error.tsx (celé preklady by sa ťahali na každú stránku)
content/
  guide/{sk,cs}/*.ts        # články Sprievodcu (Markdown v TS), zoznam v guide/index.ts
  cities/*.ts               # stránky miest (SK + CZ text v jednom súbore), zoznam v cities/index.ts
public/icons/               # ikony PWA
supabase/
  migrations/               # SQL migrácie – jediný zdroj pravdy pre schému
  functions/                # Edge Functions (Deno): delete-account, admin-delete-user, send-push, send-message-email, email-unsubscribe
  tests/                    # pgTAP testy (RLS politiky, RPC funkcie)
e2e/                        # Playwright testy verejnej časti (mobilný viewport)
e2e-app/                    # Playwright: dva účty proti lokálnemu Supabase (nikdy nie produkcia)
scripts/db/                 # nástroje pre migrácie (db:new, db:check, db:bundle) a DB testy bez Dockeru
docs/databaza-migracie.md   # postup tvorby a nasadzovania migrácií
AGENTS.md                   # pokyny Next.js pre agentov (generuje `next dev`, needituj)
```

Next.js 16 sa líši od starších verzií (napr. `middleware.ts` → `proxy.ts`). Pred písaním kódu
pre Next.js si prečítaj príslušný návod v `node_modules/next/dist/docs/` (viď @AGENTS.md).
`cacheComponents` je vypnuté – aplikácia je takmer celá personalizovaná (cookies).

## Príkazy

```bash
npm run dev              # vývojový server
npm run check            # lint + typecheck + kontrola migrácií + Vitest – musí prejsť pred commitom
npm run build            # produkčný build (potrebuje NEXT_PUBLIC_* premenné)
npm run test:e2e         # Playwright (mobilný viewport, spúšťa `next start` nad buildom)
npm run test:e2e:app     # E2E prihlásenej časti (Docker; Supabase spustí sám)
npm run test:db          # pgTAP testy (potrebuje `npx supabase start`)
npm run test:db:local    # pgTAP testy bez Dockeru
npm run db:types         # po každej migrácii
npm run db:new -- nazov  # nová migrácia so šablónou
npm run db:check         # kontrola migrácií (súčasť `check`)
npm run db:status        # história migrácií v produkčnom Supabase
```

## Konvencie kódu

- TypeScript `strict`, **žiadne `any`** (ak treba, `unknown` + Zod parse).
- Súbory `kebab-case.ts(x)`, komponenty `PascalCase`, hooky `useXxx`.
- Named exporty; default export iba tam, kde ho vyžaduje Next.js (`page.tsx`, `layout.tsx`, …).
- Predvolene Server Components; `'use client'` iba tam, kde treba interakciu, Realtime alebo API prehliadača.
- Stránky v `src/app/` sú tenké – logika patrí do `src/features/*`.
- Import cez alias `@/` (= `src/`).
- Zápisy cez Server Actions alebo Route Handlers so Zod validáciou; čítanie v Server Components
  alebo cez TanStack Query hooky v `features/*/api.ts`. Žiadne volania Supabase priamo v JSX komponentoch.
- Typy DB sa nepíšu ručne – po každej migrácii spusti `npm run db:types`.
- Schéma DB sa mení **iba cez migrácie** v `supabase/migrations/`, nikdy ručne v dashboarde.
- Prémiový prístup overuje **server** podľa tabuľky `entitlements` (plní ju Stripe webhook), nikdy podľa tvrdenia klienta.
- Kód pre API prehliadača (poloha, push, fotoaparát) iba cez `src/lib/platform/`, aby sa dal neskôr nahradiť Capacitor pluginmi.
- Commity podľa Conventional Commits (`feat:`, `fix:`, `chore:`…).

## ⛔ Nepreklenuteľné pravidlá

### 1. Poloha – nikdy presná GPS iných používateľov

- Klient **nikdy** nedostane súradnice iného používateľa – ani v odpovedi API, ani v Realtime evente, ani v HTML zo servera, ani v logu.
- Polohu získavame iba v popredí (Geolocation API), klient ju pred odoslaním zaokrúhli na 3 desatinné miesta a nikde ju neukladá (ani localStorage, ani cache service workera).
- Server ju uloží **zaokrúhlenú na mriežku ~500 m** do tabuľky v schéme `private`, ktorú cez RLS klienti nečítajú; pristupujú k nej iba `SECURITY DEFINER` RPC funkcie.
- Vzdialenosť počíta **iba server** (PostGIS) a vracia ju v pásmach: `< 1 km`, 1–10 km po 1 km, nad 10 km po 5 km.
- Ochrana proti trilaterácii: minimálne pásmo `< 1 km`, žiadne desatinné čísla, radenie podľa pásma, rate limit na aktualizáciu polohy aj na discovery.
- Používateľ môže zobrazenie svojej vzdialenosti úplne vypnúť.
- Z fotiek sa pred uploadom odstraňujú EXIF metadáta (prekódovanie cez canvas v prehliadači; Storage prijíma iba JPEG/WebP).

Implementácia: `private.user_locations`, `private.snap_to_grid`, `private.distance_bucket_km`,
RPC `update_my_location` / `discover_nearby` / `get_profile`. Nové RPC nesmú vracať stĺpce
s polohou – stráži to `supabase/tests/01_location_privacy.test.sql`.

### 2. RLS na všetkých tabuľkách

- Každá nová tabuľka má `ALTER TABLE … ENABLE ROW LEVEL SECURITY` **v tej istej migrácii**, kde vzniká.
- Ku každej tabuľke explicitné politiky pre `select / insert / update / delete` – čo nie je povolené, je zakázané.
- Blokovanie sa vynucuje na úrovni RLS: zablokovaní používatelia sa navzájom nevidia v discovery ani v chate.
- Každá politika má pgTAP test; test `00_rls_enabled` zlyhá pri tabuľke bez RLS.
- K údajom **iných** používateľov (profily, fotky) sa pristupuje iba cez RPC, nie priamym SELECT-om.
- `service_role` (admin klient) obchádza RLS – smie sa použiť iba v `src/lib/supabase/admin.ts` (Stripe webhook, admin panel) a v Edge Functions, nikdy na čítanie dát pre bežnú požiadavku používateľa. V admin paneli (`src/features/admin/`) iba **po** úspešnej `admin_*` RPC a iba na kroky mimo databázy (súbor v Storage, ban v Supabase Auth, podpísané URL fotiek na 60 s); dáta sa čítajú cez `admin_*` RPC s reláciou admina.
- V politikách píš `(select auth.uid())`, nie `auth.uid()` (vyhodnotí sa raz na dotaz); každý cudzí kľúč má index –
  stráži `44_profile_limits_rls_push`.
- Stĺpcové `GRANT/REVOKE` platia iba bez tabuľkového grantu (najprv `revoke update on …`).
- Žiadne `SECURITY DEFINER` funkcie bez explicitnej kontroly `auth.uid()` a nastaveného `search_path`.

### 3. Všetky UI texty v slovenčine a češtine

- **Žiadne natvrdo napísané texty v UI** – všetko cez `next-intl` (`useTranslations` / `getTranslations`).
  Stráži to ESLint pravidlo `i18next/no-literal-string` pre JSX.
- Každý kľúč musí existovať v `messages/sk.json` aj `messages/cs.json` – kontroluje test parity; kľúče sú typovo kontrolované.
- Platí aj pre `<title>`, metadata, manifest, e-maily, texty notifikácií a chybové hlášky.
- Množné čísla cez ICU syntax (`{count, plural, one {…} few {…} other {…}}`) – SK aj CZ majú tvar pre 2–4.
- Jazyk: ručná voľba (cookie `NEXT_LOCALE` z prepínača SK | CZ) → `Accept-Language` → fallback `sk`
  (`resolveLocale` v `src/i18n/config.ts`). URL bez jazykového prefixu. Prepínač (`src/features/locale/`) uloží voľbu
  do cookie a prihlásenému aj do `profiles.preferred_language` + `user_metadata.locale` (e-maily); po prihlásení
  vyhráva jazyk z účtu. Zmena bez reloadu cez `router.refresh()`. Žiadny localStorage.
  **Výnimka – verejný SEO obsah:** jazyk určuje URL (SK bez prefixu, CZ pod `/cs`), proxy nastaví
  hlavičku `x-yorky-locale` (`src/features/seo/paths.ts`) a `src/i18n/request.ts` ju uprednostní pred cookie.
- Dátumy a čísla cez formátovače `next-intl` podľa aktívneho jazyka.

### 4. Žiadne tajné kľúče v repe

- Tajomstvá (`HEALTHCHECK_TOKEN`, `ERROR_WEBHOOK_URL`, `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `VAPID_PRIVATE_KEY`, `RESEND_API_KEY`) iba
  v nastaveniach prostredia Vercel / Supabase secrets a v lokálnom `.env.local` (v `.gitignore`).
- Prefix `NEXT_PUBLIC_` majú **iba** verejné hodnoty (Supabase URL, publishable key, Stripe publishable key, VAPID public key).
- Moduly s tajomstvami začínajú `import 'server-only'`.
- `.env.example` obsahuje iba názvy premenných, nikdy hodnoty.

### 5. Mobile-first dizajn

- Štýly sa píšu najprv pre mobil (šírka 360–430 px); `sm:`/`md:` breakpointy iba rozširujú.
- Dotykové ciele min. 44 × 44 px, rešpektovať `env(safe-area-inset-*)`, ovládanie palcom v spodnej časti.
- Primárna navigácia = spodná lišta; žiadne hover-only interakcie.
- Každá obrazovka musí fungovať v nainštalovanej PWA (standalone) aj v prehliadači; e2e testy bežia na mobilnom viewporte.
- Desktop (od `md`): bočná navigácia `SideNav` namiesto spodnej lišty, obsah do `max-w-6xl`, formuláre a nastavenia
  v `NarrowColumn` (`max-w-2xl`), chat od `lg` v dvoch paneloch (`ChatShell` – zoznam konverzácií je v DOM iba raz,
  má vlastný Realtime kanál). Mobilné triedy sa pri desktopových úpravách nemenia; `e2e/*.desktop.spec.ts` beží na 1440 × 900.
- Téma: predvolený **tmavý** režim; voľba Tmavý | Svetlý iba v cookie `yorky_theme` (`src/features/theme/`), server dá
  triedu `dark`/`light` na `<html>` a `theme-color`. Farby sa neriadia `prefers-color-scheme`, `dark:` = trieda `.dark`.
- Tematické pozadie obrazovky: `<ScreenBackdrop variant="…" />` (`src/components/screen-backdrop.tsx`, farby `--bd-*`
  a `.bd-screen-*` v `globals.css`) vkladá stránka, v chate `ChatShell`. Iba vložené SVG + CSS gradienty, vzor do ~8 %
  krytia, bez animácií a `filter`; zoznamy a karty na plnej `bg-surface`, hlavičky a lišty bez plnej `bg-background`
  plochy (inak vznikne pruh). Pri `prefers-contrast: more` / `forced-colors` sa vypne.

### 6. Notifikácie nikdy neobsahujú text správ ani mená

- Payload Web Push obsahuje iba typ udalosti a jazyk príjemcu (napr. `{ "type": "message", "lang": "cs" }`) – žiadny text,
  meno, fotku ani ID používateľa. Payload je šifrovaný pre konkrétne zariadenie (RFC 8291).
- Text notifikácie skladá service worker z prekladov v jazyku z payloadu, inak podľa jazyka zariadenia
  (`src/features/push/push-texts.ts`, napr. „Nová správa“ / „Nová zpráva“).
- Nové nahlásenie → push `report` adminom a moderátorom s neutrálnym textom a cieľom `/profile`; service worker je verejný
  súbor, preto v ňom nikdy neuvádzaj adresu admin panela.
- Odhlásenie (všetky zariadenia) zmaže všetky push odbery používateľa; po prihlásení ich obnoví `PushSync`.
  Jeden endpoint = jeden účet (`unique`): `save_push_subscription` ho prevezme, `PushRelease` (layout `(onboarding)`)
  ho odoberie cudziemu účtu hneď po prihlásení cez `release_push_endpoint`.
- E-mail o neprečítanej správe má rovnaké pravidlo: iba „máš novú správu“ (`supabase/functions/_shared/message-email.ts`),
  nikdy meno, text, počet správ ani odkaz na konkrétny chat.
- Výzva na upozornenia (`PushPrompt`) sa ukáže až po odoslaní správy alebo lajku (`signalSent()`), nikdy po registrácii;
  povolenie sa pýta až po ťuknutí. Odmietnutia iba v cookie `yorky_push_hint` (počet + dátum): po prvom znova o 14 dní, po druhom nikdy.
- Ikona a názov notifikácie sú neutrálne. Po kliknutí sa otvorí aplikácia, obsah sa načíta až po prihlásení.

### 7. Nikdy nelogovať osobné údaje

- Do `console`, logov Vercelu/Supabase, chybových hlásení ani analytiky nesmie ísť: poloha, obsah správ,
  mená, e-mail, fotky či ich URL, údaje profilu, tokeny ani ID predplatiteľa v kombinácii s identitou.
- Logujeme iba technické údaje (kód chyby, názov operácie, trvanie). Chyby pred odoslaním do monitoringu očisti.
- Žiadne analytické ani reklamné skripty tretích strán bez schválenia.
- Serverové chyby idú na súkromný webhook (`ERROR_WEBHOOK_URL`) iba ako `ErrorEvent` (`src/lib/monitoring/error-event.ts`: názov chyby,
  vzor adresy, verzia, čas, digest) – nové pole iba po schválení. Nový serverový `catch`/chyba, ktorá vracia 500 alebo `generic`,
  volá `reportHandledError('kod', 'oblast.operacia')`, chyby DB `fromDbError(error, 'oblast.operacia')`; oba texty pevné.

## Databáza

Schéma je iba v `supabase/migrations/` (poradie podľa časovej pečiatky v názve), testy v `supabase/tests/`.

| Tabuľka                            | Obsah                                                                                                                                                                                                                                                                                                                                                      | Kto číta                                                                                                                                                                                                                       | Kto zapisuje                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.profiles`                  | profil (meno, dátum narodenia, bio, výška, jazyk, rola, orientácia, čo hľadám, profilové otázky `prompts` – max. 3 z `private.profile_prompt_keys()`, odpoveď ≤ 160, skrytie vzdialenosti a online stavu, inkognito, `show_albums`, `email_notifications`, `last_active_at`)                                                                               | vlastník priamo; ostatní **iba cez RPC** `discover_nearby` (so serverovými filtrami), `get_profile`, `list_matches`, `list_incoming_likes`, `list_conversations`                                                               | vlastník (len povolené stĺpce); `last_active_at` iba RPC `touch_activity` (max. raz za 4 min); mazanie cez `delete-account`                   |
| `public.profile_attribute_options` | voľby „O mne v skratke“ (`role` / `orientation` / `looking_for`): stabilný kľúč, názov SK + CZ, poradie, `is_active`; profil ukladá iba kľúč, platnosť stráži trigger na `profiles` (skrytú už uloženú voľbu nezhodí)                                                                                                                                      | prihlásení iba aktívne voľby (nie je osobný údaj); admin všetky + počty cez `admin_list_profile_options`                                                                                                                       | iba admin RPC `admin_save/set_active/move/delete_profile_option` (rola `admin`, audit) – panel `/admin/moznosti`                              |
| `public.profile_photos`            | metadáta fotiek (cesta v bucketi `profile-photos`, poradie)                                                                                                                                                                                                                                                                                                | vlastník; súbory ostatných cez Storage politiku `private.can_view_photos_of`                                                                                                                                                   | vlastník, cesta musí začínať `<user_id>/`                                                                                                     |
| `private.user_locations`           | poloha zaokrúhlená na ~500 m                                                                                                                                                                                                                                                                                                                               | nikto z klientov, iba RPC                                                                                                                                                                                                      | RPC `update_my_location`                                                                                                                      |
| `private.rate_limits`              | počítadlá rate limitov                                                                                                                                                                                                                                                                                                                                     | nikto z klientov                                                                                                                                                                                                               | `private.check_rate_limit`                                                                                                                    |
| `public.likes`                     | like `liker_id → likee_id`                                                                                                                                                                                                                                                                                                                                 | odoslané vlastník; prijaté iba s prémiom                                                                                                                                                                                       | iba RPC `like_profile`; unlike = `DELETE` vlastného                                                                                           |
| `public.profile_passes`            | preskočený profil (swipe vľavo) na 30 dní, expirované maže pg_cron                                                                                                                                                                                                                                                                                         | vlastník; karty iných iba cez RPC `get_swipe_deck` / `rewind_last_swipe` (Prémium)                                                                                                                                             | iba RPC `record_swipe`; delete vlastník, `reset_passes`                                                                                       |
| `public.stories`                   | príbeh (fotka v privátnom buckete `stories`, cesta `<user_id>/<uuid>.jpg`, text ≤ 120) na 24 h; expirované maže pg_cron `yorky-stories-purge` (súbor cez `storage_purge_queue`); zobrazenia v `private.story_views` (iba RPC)                                                                                                                              | vlastník; cudzie iba cez RPC `nearby_stories` (publikum ako Okolie – 100 km, blok, ban, inkognito), súbor cez `private.can_view_story_file`; autor vidí počet (`my_stories`) a divákov bez inkognita a bloku (`story_viewers`) | iba RPC `create_story` (max. 3 aktívne, 10 za 24 h, nie inkognito); delete vlastník; moderátor `admin_delete_story`                           |
| `public.matches`                   | vzájomný like (`user_a < user_b`)                                                                                                                                                                                                                                                                                                                          | účastníci bez bloku                                                                                                                                                                                                            | iba server (`like_profile`, triggery pri unlike/bloku)                                                                                        |
| `public.conversations`             | 1:1 konverzácia (`user_a < user_b`), chat je otvorený aj bez matchu                                                                                                                                                                                                                                                                                        | účastníci bez bloku; zoznam s menom druhej strany cez RPC `list_conversations`                                                                                                                                                 | iba RPC `start_conversation`                                                                                                                  |
| `public.conversation_user_state`   | môj stav konverzácie (iba pre mňa): `archived_at` (archív, kým nepríde nová správa), `cleared_at` (zmazané – staršie správy a ich súbory skryje RLS `messages` aj Storage; keď zmažú obaja, správy sa naozaj vymažú)                                                                                                                                       | vlastník; `list_conversations` vracia `is_archived`                                                                                                                                                                            | iba RPC `set_conversation_archived` / `delete_conversation_for_me` (voliteľne zruší prístup k mojim albumom)                                  |
| `public.messages`                  | správy v konverzácii – text, fotka (`photo_path` v privátnom buckete `chat-photos`, cesta `<conversation_id>/<sender_id>/<uuid>.jpg`) alebo hlasovka (`voice_path` v `chat-voice`, `.m4a/.webm/.ogg`, 1–60 s); žiadosť o album (`album_request_status` `pending`/`closed`, iba RPC `request_album_access`, zavrie `share_album` / `dismiss_album_request`) | účastníci konverzácie bez bloku (stránkovanie po 50 cez kurzor `(created_at, id)`); súbory fotiek iba účastníci cez Storage politiku                                                                                           | odosielateľ v mene seba (fotka aj hlasovka: max. 30/hod, súbor musí existovať); príjemca mení iba `read_at`                                   |
| `public.blocks`                    | blok `blocker_id → blocked_id`                                                                                                                                                                                                                                                                                                                             | iba blokujúci                                                                                                                                                                                                                  | blokujúci (insert/delete)                                                                                                                     |
| `public.reports`                   | nahlásenie používateľa + stav (`open`/`in_review`/`resolved`/`dismissed`), `admin_note`, `resolved_by/at`                                                                                                                                                                                                                                                  | nahlasujúci iba bezpečné stĺpce (nie `admin_note`, `resolved_by`); moderátori cez `admin_*` RPC                                                                                                                                | nahlasujúci (insert obsahu, nie stavu; zabanovaný nie); stav iba `admin_*` RPC                                                                |
| `private.admin_users`              | rola `admin` / `moderator`                                                                                                                                                                                                                                                                                                                                 | nikto z klientov (`is_admin()`, `my_staff_role()` iba o volajúcom)                                                                                                                                                             | iba SQL / service_role                                                                                                                        |
| `private.admin_audit_logs`         | append-only audit každej moderačnej akcie (bez FK, 3 roky)                                                                                                                                                                                                                                                                                                 | iba RPC `admin_list_audit`                                                                                                                                                                                                     | iba `private.audit()` z admin RPC; UPDATE/DELETE zakázané triggerom                                                                           |
| `private.user_bans`                | ban účtu (dôvod, kto) – zapojený do `private.is_blocked_with`                                                                                                                                                                                                                                                                                              | nikto z klientov (`my_account_status()` iba o volajúcom)                                                                                                                                                                       | iba `admin_ban_user` / `admin_unban_user`                                                                                                     |
| `private.banned_email_hashes`      | HMAC-SHA-256 normalizovaného e-mailu (kľúč `ban_email_pepper` vo Vault), 5 rokov                                                                                                                                                                                                                                                                           | nikto; trigger na `auth.users` nepustí registráciu                                                                                                                                                                             | iba admin RPC                                                                                                                                 |
| `private.premium_grants`           | ručné prémium od admina (oddelené od Stripe)                                                                                                                                                                                                                                                                                                               | nikto z klientov; započíta `private.has_premium`                                                                                                                                                                               | iba `admin_grant_premium` / `admin_revoke_premium`                                                                                            |
| `public.entitlements`              | **zdroj pravdy o prémiu** (`is_premium`, `expires_at`)                                                                                                                                                                                                                                                                                                     | vlastník                                                                                                                                                                                                                       | iba Stripe webhook (service_role)                                                                                                             |
| `public.subscriptions`             | prehľad predplatných zo Stripe (produkt, expirácia, obnova) – len na zobrazenie                                                                                                                                                                                                                                                                            | vlastník                                                                                                                                                                                                                       | iba Stripe webhook (service_role)                                                                                                             |
| `public.push_subscriptions`        | Web Push odbery (endpoint + kľúče, nič iné)                                                                                                                                                                                                                                                                                                                | vlastník                                                                                                                                                                                                                       | RPC `save_push_subscription` (prevezme endpoint zariadenia), `release_push_endpoint` (zmaže odber zariadenia pod iným účtom); delete vlastník |
| `private.push_outbox`              | fronta upozornení (iba príjemca + typ) – plnia triggery na `messages`/`likes`                                                                                                                                                                                                                                                                              | nikto z klientov                                                                                                                                                                                                               | triggery; vyberá Edge Function `send-push` cez `claim_push_outbox` (service_role)                                                             |
| `private.message_email_state`      | e-maily o neprečítanej správe: čas posledného, počet bez reakcie, kľúč na odhlásenie; denný počet v `private.message_email_daily`                                                                                                                                                                                                                          | nikto z klientov                                                                                                                                                                                                               | iba RPC `claim_message_emails` / `finish_message_emails` / `unsubscribe_message_emails` (service_role, Edge Functions)                        |
| `public.user_consents`             | append-only audit súhlasov (`age_18`, `terms`, `privacy`, `sensitive_data` – čl. 9 GDPR) s verziou dokumentu, bez IP                                                                                                                                                                                                                                       | vlastník                                                                                                                                                                                                                       | iba RPC `accept_legal_consents` (oba súhlasy povinné); bez súhlasov `age_18` + `sensitive_data` nevznikne profil                              |
| `public.stripe_customers`          | `user_id → customer_id`                                                                                                                                                                                                                                                                                                                                    | nikto z klientov                                                                                                                                                                                                               | iba service_role (webhook, `delete-account`)                                                                                                  |
| `public.verification_requests`     | žiadosť o overenie profilu (gesto, cesta k selfie v buckete `verification-selfies` – po rozhodnutí `null`, stav, dôvod zamietnutia)                                                                                                                                                                                                                        | vlastník bez `reviewed_by` a cesty; moderátori cez `admin_*` RPC (selfie iba podpísaná URL 60 s cez service_role)                                                                                                              | iba RPC `submit_verification` / `cancel_verification` / `admin_approve_verification` / `admin_reject_verification`                            |
| `private.verification_challenges`  | gesto pridelené serverom (30 min)                                                                                                                                                                                                                                                                                                                          | nikto z klientov                                                                                                                                                                                                               | RPC `begin_verification`                                                                                                                      |

Pravidlá pre ďalšie kroky (celý postup v `docs/databaza-migracie.md`):

- Novú migráciu vytvor cez `npm run db:new -- nazov`. Migrácia, ktorá je už v `main`, sa **nikdy nemení**
  (oprava = nová migrácia); nová musí mať vyššiu verziu ako posledná v `main`; žiadne `begin`/`commit`.
  Stráži `npm run db:check` a CI.
- Migrácie sú spätne kompatibilné s bežiacou verziou aplikácie (nasadzujú sa zhruba súčasne s ňou) – deštruktívne zmeny
  v dvoch krokoch (expand → contract). Down migrácie nepoužívame.
- Nasadenie: merge do `main` → Supabase GitHub integrácia aplikuje nové migrácie do produkcie sama.
  `db:push`, workflow _DB migrate_ a `db:bundle` sú iba záloha, nikdy nie súbežne s integráciou.
- Nová tabuľka = nová migrácia s `enable row level security`, politikami pre select/insert/update/delete
  (alebo komentárom, prečo politika chýba) a pgTAP testom v novom súbore `supabase/tests/NN_*.test.sql`.
- Supabase projekt **nedáva novým tabuľkám žiadne práva** (vypnuté „auto expose new tables“) – v tej istej
  migrácii daj explicitné `grant … to authenticated, service_role` (nikdy `anon`); stráži `11_table_grants`.
- Blokovanie platí **oboma smermi** – používaj `private.is_blocked_with(other)` v politikách aj RPC.
- Údaje iných používateľov vracaj iba cez `SECURITY DEFINER` RPC s kontrolou `auth.uid()`, blokovania
  a inkognita; nikdy nevracaj polohu (stráži `01_location_privacy`).
- Zápisy, ktoré musí overiť server (match, konverzácia, like), idú cez RPC, nie priamy `INSERT`.
- Voľby „O mne v skratke“ nie sú v kóde ani v `messages/*` – appka ich číta z `profile_attribute_options`
  (`useAttributeLabels()`, server `getAttributeCatalog()`); neznámy/skrytý kľúč sa nezobrazí. Nová voľba = admin panel, nie migrácia.
- Výber ľudí pre Okolie je jediný – `private.discovery_people` (do 100 km `discover_nearby`, ďalej `discover_farther`).
  `discover_farther` („Ďalej od teba“, najviac 24, iba v obdĺžniku SK/CZ) vráti ľudí, iba keď je do 100 km menej ako 15
  ľudí aktívnych za 30 dní, ktorí spĺňajú filtre. Krajina sa nikdy nevracia.
- **Skrytá vzdialenosť nesmie presakovať ani cez poradie:** kto má `hide_distance`, radí sa v Okolí, Kartách aj Príbehoch
  na konci (`bucket nulls last`), nie podľa skutočného pásma – stráži `45_farther_and_hidden_distance_order`.
- `has_my_location()` vracia iba áno/nie o volajúcom (sprievodca, dokončenie profilu), nikdy súradnice.
- E-maily o neprečítanej správe: cron `yorky-message-email` (5 min) → `send-message-email` → `claim_message_emails`; všetky
  podmienky a limity sú v databáze (20 min neprečítané, nie online, raz za 12 h – 6 h po otvorení appky, ticho po 3 bez
  reakcie, najviac 60 denne, blok/ban, prepínač `profiles.email_notifications`, súhlas so zásadami od 2026-12-22).
- Online stav: RPC vracajú iba `is_online` cez `private.is_online` (10 min; inkognito a `hide_online` = false), nikdy čas aktivity –
  stráži `13_profile_attributes_filters`.
- Overenie profilu: `profiles.is_verified` mení iba admin RPC a trigger (zmizne, keď používateľ zmaže všetky fotky, ktoré moderátor videl);
  bucket `verification-selfies` nemá pre klientov žiadnu SELECT politiku – selfie sa po rozhodnutí maže cez `storage_purge_queue`.
- Limity proti spamu: text 30/min a 600/hod (trigger `messages_check_chat_text`), nový chat 30/hod, účet do 24 h najviac 15
  (existujúci chat sa nepočíta), nahlásenie 20/hod. Otvorenie cudzieho profilu (`get_profile`, zvlášť `get_profile_albums`)
  30/min, 300/hod, 1000/deň; účet do 24 h 15/min, 60/hod, 200/deň (`private.check_profile_open_limit`, vek podľa
  `profiles.created_at`, ktorý nastavuje server). Zoznam mojich blokov iba cez `list_blocked_users` (meno + dátum);
  odblokovanie = DELETE vlastného riadka v `blocks` (`/profile/zablokovani`).
- Prémium overuj iba cez `private.has_premium(uid)` / `entitlements`, nikdy cez `subscriptions` ani ID produktu.
- Admin/moderácia: každá `public.admin_*` RPC začína `private.require_staff('moderator'|'admin')` (rola z
  `private.admin_users` + 2. faktor `aal2`) a každú akciu zapíše cez `private.audit()` v tej istej transakcii;
  `17_admin_rbac` overí, že každá `admin_*` funkcia odmietne bežného používateľa. Ban sa vynucuje cez
  `private.is_blocked_with` / `is_blocked_between` – nová RPC s cudzími používateľmi ho musí rešpektovať.
- Neprihlásený dostane 404 na každej adrese mimo `SIGN_IN_REQUIRED_PREFIXES` (`src/lib/route-access.ts`) –
  admin panel sa tak nedá odlíšiť od neexistujúcej adresy; novú chránenú sekciu appky pridaj do zoznamu.
- Admin panel `/admin`: každá stránka volá `requireStaffPage()`, každá Server Action `requireStaffAction()`
  (`src/features/admin/guard.ts`) – Server Action je verejný endpoint, layout ju nechráni. Hľadanie
  používateľov ide cez POST (Server Action), nikdy cez `?q=` v URL (e-mail by skončil v logoch).
  Role pridáva/odoberá iba SQL: `insert into private.admin_users (user_id, role) select id, 'admin' from auth.users where email = '…'`.
- Nové dáta naviaž na `profiles`/`auth.users` cez `on delete cascade`, aby zmazanie účtu zmazalo všetko;
  súbory v Storage maže `supabase/functions/_shared/delete-user.ts` (používa `delete-account` aj `admin-delete-user`).
- Po každej migrácii pregeneruj typy (`npm run db:types` lokálne s Dockerom; na vetve ich vygeneruje
  a commitne workflow `DB types`, CI na PR kontroluje, že sedia). `src/types/database.ts` needituj ručne.
- DB testy: `npm run test:db` (Docker) alebo `npm run test:db:local`; CI ich spúšťa na každom PR.

## Zálohy a prevádzka

- Denná šifrovaná záloha DB do Cloudflare R2 (`db-backup.yml`, `scripts/db/backup.sh`), obnova `restore-backup.sh`, návod `docs/zalohy.md`.
  Repozitár aj logy sú **verejné**: žiadny názov bucketu, adresa úložiska, ID účtu ani dump v artifacte; skripty nevypisujú údaje.
- Retencia najviac 14 dní je sľub v zásadách súkromia (lifecycle pravidlo bucketu na 13 dní) – nepredlžuj ju bez zmeny zásad.
- Nová tabuľka v `public`/`private` sa zálohuje sama; tabuľka v `auth` iba po pridaní do `backup.sh`.
- Funkcia, ktorá volá Edge Function, má adresu v `private.<nieco>_function_url()` – `disable-outbound-urls.sql` ju v testoch
  a po obnove vypne, aby testovacia databáza nevolala produkciu.
- `/api/health` (`HEALTHCHECK_TOKEN`) pinguje externý monitor – výpadky aj keep-alive (`docs/monitoring.md`). Jediné použitie
  service_role mimo webhookov a admina: číta iba kľúč z `profile_attribute_options`.

## Verejný SEO obsah (Sprievodca, mestá)

- Indexuje sa iba `/`, `/cs`, `/sprievodca/*`, `/cs/pruvodce/*`, `/mesta/*`, `/cs/mesta/*` a právne stránky
  (`isIndexable` v `src/lib/route-access.ts`); každá taká stránka volá `seoMetadata()` (canonical, hreflang, OG).
- robots.txt je allowlist + `Disallow: /` – **nikdy v ňom nemenuj `/admin`** (prezradil by skrytý panel).
- Stránky Sprievodcu a miest nevolajú Supabase, nečítajú session a neukazujú dáta používateľov; CTA vedie na `/sign-in?mode=register`.
  Prihlásenému sa až v prehliadači (iba podľa prítomnosti cookie relácie – `src/lib/auth-cookie.ts`) doplní spodná lišta appky
  a odkaz „Do aplikácie“ (`src/features/seo/app-return-nav.tsx`); HTML zo servera je pre všetkých rovnaké.
- JSON-LD cez `<JsonLd>` (`src/features/seo/json-ld.tsx`, escapuje `<`); FAQPage musí zodpovedať FAQ na stránke.
- Nový článok: súbor v `content/guide/sk/` aj `content/guide/cs/` + záznam v `content/guide/index.ts`
  (600–900 slov, odkazy iba v rovnakom jazyku). Nové mesto: súbor v `content/cities/` + `index.ts`.
  Testy `guide-content` a `cities-content` strážia párovanie, dĺžky a že texty miest nie sú copy-paste.
- Novinky = kategória Sprievodcu `news` (prvá v zozname, od najnovšej, dátum na karte): v texte „Stav k …“, každý fakt
  overený z dôveryhodného média a na konci sekcia `## Zdroje` s externými odkazmi; píše sa vlastnými slovami, nekopíruje sa.
- Obsah: žiadne vymyslené štatistiky, počty používateľov ani mená konkrétnych barov a klubov; tvrdenia o Yorky
  musia zodpovedať architektúre (mriežka ~500 m, pásma, EXIF, inkognito…).
- Zdieľaný obrázok `public/og/yorky.jpg` (1200×630, bez fotiek ľudí).

## Právne a GDPR

- Údaje prevádzkovateľa, kontakty, sprostredkovatelia a verzie dokumentov (`TERMS_VERSION`, `PRIVACY_VERSION`) iba v `src/config/legal.ts`.
- Verejné stránky `/podmienky`, `/sukromie`, `/kontakt` (texty v `messages/*` – `legalTerms`, `legalPrivacy`, `legalContact`) musia zodpovedať reálnej architektúre – pri zmene sprostredkovateľa, úložiska či funkcie s osobnými údajmi uprav aj zásady.
- Zvýšenie verzie dokumentu vyžiada od všetkých nový súhlas (layout `(app)` → `/suhlas`).
- Export dát: `GET /api/me/export` (ZIP, 1× za 24 h cez `begin_data_export`, iba relácia používateľa) – novú tabuľku s osobnými údajmi pridaj aj do `src/features/legal/export.ts`.

## Ďalšie pravidlá súkromia a bezpečnosti

- Heslo sa ukladá iba cez Server Action `setPassword`, ktorá ho overí v Have I Been Pwned (`src/features/auth/pwned-password.ts`):
  von ide iba 5 znakov SHA-1, timeout 2 s, pri výpadku sa heslo uloží (fail-open). Heslo, hash ani prefix nikdy neloguj.
- Fotky v **privátnom** Storage buckete, prístup iba cez podpísané URL s krátkou platnosťou.
- Service worker cachuje iba statické súbory aplikácie – **nikdy** odpovede API, stránky s osobnými údajmi ani podpísané URL fotiek.
- Bezpečnostné hlavičky: CSP, `Referrer-Policy: no-referrer`, `Permissions-Policy` (geolokácia iba pre vlastnú doménu).
  - CSP je prísna s nonce pre každú požiadavku (`src/lib/security/csp.ts`, nastavuje `src/proxy.ts`): bez `'unsafe-inline'`
    a `'unsafe-eval'`, mimo vlastnej domény iba presný Supabase host (`https` + `wss`). Novú externú doménu pridaj iba tam
    a do `csp.test.ts`; e2e `security-headers.spec.ts` zlyhá pri akomkoľvek porušení CSP.
  - Žiadne `style={{…}}` (atribút `style` v HTML zo servera CSP zablokuje) – statické hodnoty cez triedy Tailwindu,
    dynamické cez ref (`element.style`). Stráži ESLint `react/forbid-dom-props`.
  - Zod iba cez `@/lib/zod` (režim `jitless`, inak skúša `new Function`) – stráži ESLint `no-restricted-imports`.
  - Stripe Checkout/Portal sú presmerovania (`window.location.assign`), nie formulár – `form-action 'self'` by ich zablokoval.
- Zmazanie účtu skutočne maže dáta (vrátane Storage) a zruší predplatné v Stripe; nie iba soft-delete.
- Stripe webhook overuje podpis; stav predplatného berie zo Stripe API, nie z tela udalosti.
- „Píše…“ = Realtime Broadcast na **súkromnom** kanáli `conversation:<id>` (RLS na `realtime.messages`:
  iba účastníci bez bloku; posielať nesmie, kto má `hide_online` alebo inkognito). Payload iba `{ typing }`, nič sa neukladá.
- Odhlásenie e-mailov funguje bez prihlásenia: `/odhlasit-emaily#t=<kľúč>` (kľúč za `#`, aby nebol v logoch) a jedným klikom
  zo schránky (`List-Unsubscribe-Post`, Edge Function `email-unsubscribe`). GET nikdy nič nevypne; kľúč sa neloguje.
- Sprievodca `/onboarding/kroky` (fotka alebo súkromný album, čo hľadám, poloha) – každý krok sa dá preskočiť, nikdy netlač
  na fotku tváre. Dokončenie profilu v % (`profile-completion.ts`) sa počíta v prehliadači, neukladá sa a vidí ho iba majiteľ.
- Hlasovky v chate: nahrávanie iba cez `src/lib/platform/audio-recorder.ts` (MediaRecorder, preferované MP4/AAC kvôli iOS),
  iba v pamäti; prehrávajú sa z Blobu (`media-src 'self' blob:`), podpísané URL iba na stiahnutie (60 s).
  `Permissions-Policy: microphone=(self)`.
- Fotky v chate: prijaté sú rozmazané, kým ich používateľ neodkryje (iba v pamäti); `delete-account` maže fotky
  oboch strán v každej konverzácii mazaného používateľa (konverzácie zmiznú kaskádou).
- Selfie pri overení: kamera priamo v stránke cez `src/lib/platform/camera.ts` (getUserMedia, `camera=(self)`),
  nie `<input capture>` – Android pri externom fotoaparáte často zabije kartu a fotka sa stratí. Snímka iba v pamäti.
- Príbehy (`src/features/stories/`): fotka sa pred uploadom prekóduje (`stripMetadataAndResize`), podpísané URL iba na 60 s
  a až pri otvorení príbehu; publikum = Okolie (`nearby_stories`), autor vidí počet aj zoznam divákov – `story_viewers` (inkognito divák sa
  nezapíše, blok/ban sa skryje), po 24 h maže pg_cron riadok aj súbor. Nová tabuľka/súbor k príbehom → aj `export.ts` a `delete-user.ts`.
- Web Push na iOS funguje iba v PWA pridanej na plochu (iOS 16.4+) – UI to musí vysvetliť.
- Detail profilu (`src/features/profile-detail/`) zdieľajú `/discover/[id]`, náhľad vlastného profilu aj panel v Kartách.
  Zväčšenie fotiek = `src/components/photo-lightbox.tsx` (natívny `<dialog>`, gestá v `src/lib/gestures/zoom-math.ts`,
  transformácie iba cez `ref.style`, žiadne knižnice). Upútavka na album dostane zo `get_profile` iba `private_photos_count`
  (fotky v odomknutých albumoch, ku ktorým volajúci nemá prístup) – nikdy ID, názov ani cestu.
- Súkromné albumy v detaile profilu (`src/features/profile-detail/profile-albums.tsx`): RPC `get_profile_albums` vracia bez prístupu
  iba počet fotiek (nikdy ID, názov ani cestu), s prístupom aj cesty; odznak zámku v Okolí/Kartách cez `users_with_albums` (iba ID).
  Vlastník ich skryje `profiles.show_albums`. Žiadosť o prístup = správa v chate; odmietnutie je tiché (žiadateľ vidí iba `closed`).
- Kontrola súkromných albumov v admin paneli (`src/features/admin/album-review.tsx`): obsah až po dôvode cez
  `admin_list_user_albums` (admin kedykoľvek, moderátor iba s nahlásením toho používateľa – `private.require_album_review`),
  audit `album_view` iba s počtami, fotky rozmazané a podpísané URL na 60 s iba v pamäti. Mazanie `admin_delete_album(_photo)`
  → `storage_purge_queue`. Nahlásenie albumu (`reports.album_id`, dôvod `illegal_content`) smie iba ten, kto album videl.
  Jednorazové fotky ani chat správca nevidí.
- Predvyplnená správa z profilu („Odpovedať na toto“, žiadosť o album) ide do chatu iba cez pamäť
  (`src/features/chat/pending-draft.ts`), nikdy cez URL, localStorage ani cache.

## Rozpracované (ďalšie kroky)

- Stripe: Checkout + Customer Portal, Route Handler `api/stripe/webhook` (podpis, stav zo Stripe API → `entitlements`, `subscriptions`, `stripe_customers`).
- Fotky: upload v profile a zobrazenie cez podpísané URL; obrazovka premium.
- Doplniť údaje prevádzkovateľa v `src/config/legal.ts` (build varuje, kým sú tam `[DOPLNIŤ: …]`); pred Stripe checkoutom pridať súhlas so začatím plnenia (strata práva na odstúpenie).
- Ikony podľa dizajnu.
