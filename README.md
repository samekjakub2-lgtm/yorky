# Yorky

Mobilná zoznamka pre gay, bi a queer mužov na Slovensku a v Česku – progresívna webová aplikácia (PWA).
Pravidlá projektu, architektúra a konvencie sú v [CLAUDE.md](./CLAUDE.md).

## Požiadavky

- Node.js 22+
- Docker (pre lokálny Supabase cez `supabase start`)
- Účty: Supabase, Stripe, Vercel

## Spustenie

```bash
npm install
cp .env.example .env.local      # doplň hodnoty (súbor nikdy necommituj)
npx supabase start              # lokálny Supabase (Docker)
npx supabase db reset           # aplikuje migrácie
npm run db:types                # pregeneruje src/types/database.ts
npm run dev                     # http://localhost:3000
```

Web Push: verejný VAPID kľúč je v `src/features/push/vapid.ts`, súkromný iba v Supabase secrets
(`VAPID_PRIVATE_KEY` pre Edge Function `send-push`; ak meníš kľúče, zmeň verejný kľúč aj v nej). Nové kľúče: `npx web-push generate-vapid-keys`.

E-maily o neprečítanej správe: `RESEND_API_KEY` (iba odosielanie, doména yorky.sk) v Supabase secrets pre Edge Function
`send-message-email`; bez neho sa nič neposiela. V Resende nechaj vypnuté sledovanie otvorení a kliknutí.

## Kontroly

| Príkaz | Čo robí |
|---|---|
| `npm run check` | lint + typecheck + kontrola migrácií + Vitest |
| `npm run db:check` | kontrola migrácií (názvy, RLS, nemennosť) |
| `npm run build` | produkčný build |
| `npm run test:e2e` | Playwright na mobilnom viewporte (nad buildom) |
| `npm run test:db` | pgTAP testy RLS a RPC (cez `supabase start`) |
| `npm run test:db:local` | to isté bez Dockeru (lokálny Postgres + PostGIS + pgTAP) |

## Nasadenie

- **Vercel** – aplikácia. Premenné prostredia podľa `.env.example`; tajné bez prefixu `NEXT_PUBLIC_`.
- **Supabase** – migrácie sa po merge do `main` nasadia samé cez Supabase GitHub integráciu
  (záložné spôsoby v [docs/databaza-migracie.md](./docs/databaza-migracie.md)); Edge Functions:

```bash
npx supabase functions deploy delete-account
```

```bash
npx supabase secrets set STRIPE_SECRET_KEY=...
```
