# E-maily Supabase Auth v jazyku používateľa

Registračný kód a kód pri zabudnutom hesle chodia v jazyku, ktorý má používateľ v
`user_metadata.locale` (`sk` / `cs`):

- pri registrácii ho pošle `signInWithOtp({ options: { data: { locale } } })` – jazyk UI v tej chvíli,
- prepínač SK | CZ a synchronizácia po prihlásení ho aktualizujú cez `auth.updateUser`
  (`src/features/locale/server.ts`),
- bez neho šablóna použije slovenčinu.

Šablóny sú v repe (`supabase/templates/`), lokálne ich načíta `supabase/config.jsonc`.
**GitHub integrácia ich do produkcie nenasadzuje** – treba ich vložiť ručne:

1. Supabase Dashboard → projekt `uywulupiovvzofbcrocj` → **Authentication → Emails → Templates**.
2. **Confirm signup**: Subject
   `{{ if eq .Data.locale "cs" }}Tvůj kód pro Yorky{{ else }}Tvoj kód pre Yorky{{ end }}`,
   Body = obsah `supabase/templates/confirmation.html`.
3. **Magic Link**: rovnaký Subject, Body = obsah `supabase/templates/magic_link.html`.
4. Uložiť a otestovať: registrácia s prepínačom na CZ → e-mail po česky.

Šablóny neobsahujú meno ani iné údaje profilu (CLAUDE.md, pravidlo 7).
