/**
 * Je v prehliadači cookie relácie Supabase (`sb-<projekt>-auth-token`, prípadne po častiach `.0`, `.1`…)?
 *
 * Iba prítomnosť – obsah relácie sa nečíta ani neoveruje. Slúži verejným stránkam (Sprievodca, mestá),
 * ktoré nesmú čítať session na serveri, aby prihlásenému ukázali cestu späť do appky.
 * Platnosť relácie overí až chránená časť appky (proxy + `getClaims()`).
 */
export function hasAuthCookie(cookie: string): boolean {
  return /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=[^;]/.test(cookie);
}
