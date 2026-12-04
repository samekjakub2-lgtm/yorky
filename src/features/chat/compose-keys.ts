/** Výber z `KeyboardEvent`, aby sa rozhodnutie dalo testovať bez DOM. */
export type ComposeKey = {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  /** Prebieha skladanie znaku cez IME (napr. diakritika, japončina) – Enter ho iba potvrdí. */
  isComposing: boolean;
  /** Safari pri IME hlási `isComposing = false`, ale `keyCode` 229. */
  keyCode: number;
};

/** Enter = odoslať správu, Shift+Enter (alebo Alt+Enter) = nový riadok. */
export function isSendShortcut(event: ComposeKey): boolean {
  if (event.key !== 'Enter') return false;
  if (event.isComposing || event.keyCode === 229) return false;
  return !event.shiftKey && !event.altKey;
}
