/** Záložky Profilu – hodnota je aj v adrese (`/profile?tab=nastavenia`), aby sa dalo odkázať. */
export const PROFILE_TABS = ['upravit', 'nastavenia'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** Záložka z adresy; neznáma = Upraviť profil. */
export function parseProfileTab(value: string | string[] | undefined): ProfileTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return PROFILE_TABS.find((tab) => tab === raw) ?? 'upravit';
}
