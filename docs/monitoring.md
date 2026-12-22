# Monitoring: výpadky a serverové chyby

## `/api/health` – výpadok a zároveň keep-alive

`GET /api/health` s hlavičkou `Authorization: Bearer <HEALTHCHECK_TOKEN>` prečíta jeden riadok z databázy a vráti:

| Odpoveď | Význam                                                                         |
| ------- | ------------------------------------------------------------------------------ |
| `200`   | appka aj databáza fungujú                                                      |
| `503`   | databáza neodpovedá (limit 5 s) alebo chýba `SUPABASE_SECRET_KEY`              |
| `404`   | chýba alebo nesedí token, prípadne je `HEALTHCHECK_TOKEN` kratší než 32 znakov |

Odpoveď neobsahuje žiadne podrobnosti. Každý ping je zároveň požiadavka do databázy, takže Supabase projekt na bezplatnom
pláne má pravidelnú aktivitu. Úplnú záruku proti uspaniu dáva iba platený plán.

**Nastavenie:** vo Verceli (Production) pridaj `HEALTHCHECK_TOKEN` z `openssl rand -hex 32` a znova nasaď appku. Potom
nastav ping každých 5 minút jedným z dvoch spôsobov. Token patrí iba do hlavičky, nikdy do URL (adresy sa zapisujú do logov).

- **UptimeRobot:** HTTP monitor na `https://www.yorky.sk/api/health` s vlastnou hlavičkou `Authorization`. Vlastné hlavičky
  uvádza UptimeRobot medzi funkciami platených plánov, preto najprv over, či ich tvoj plán má.
- **Cloudflare Worker (zadarmo):** kód je v `scripts/monitoring/health-worker.js`. Vytvor Worker, vlož kód, pridaj
  secrets `HEALTHCHECK_URL`, `HEALTHCHECK_TOKEN` a `ALERT_WEBHOOK_URL` a Cron Trigger `*/5 * * * *`.

## Serverové chyby na súkromný webhook

Nastav `ERROR_WEBHOOK_URL` vo Verceli (Production). Funguje Discord, Slack alebo ľubovoľná `https` adresa, ktorá prijme JSON.
Bez premennej sa neposiela nič. Odchádza **iba** toto:

```json
{
  "error": "TypeError",
  "route": "/discover/[id]",
  "version": "3.3",
  "timestamp": "2026-12-22T09:15:00.000Z",
  "digest": "1234567890"
}
```

- **Nechytené chyby** posiela `src/instrumentation.ts` (vykreslenie, Server Actions, Route Handlers, proxy).
- **Ošetrené pády** posiela `reportHandledError()` z `src/lib/monitoring/report-error.ts`. Chyby databázy v Server Actions
  rieši `fromDbError(error, 'oblast.operacia')`: hlási iba pády (spojenie, časový limit, chýbajúca funkcia), nie bežné
  odpovede ako limit alebo zákaz.
- Podľa `digest` nájdeš podrobnosti v logoch Vercelu.
- Rovnaká chyba ide z jednej inštancie najviac raz za 5 minút.

V novom `catch`, ktorý vracia 500 alebo `generic`, zavolaj `reportHandledError('kod_chyby', 'oblast.operacia')`. Oba texty
musia byť pevné, nikdy nie hodnota od používateľa ani `error.message`.

Nezachytí sa: chyba v prehliadači, v Edge Functions a výpadok celého Vercelu (na ten slúži ping vyššie).
