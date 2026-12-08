/**
 * Predvyplnená správa pri prechode z profilu do chatu („Odpovedať na toto“, žiadosť o album).
 * Text je iba v pamäti stránky (navigácia v appke ho nezmaže, reload áno) – nikdy v URL
 * (skončil by v logoch a histórii), v localStorage ani v cache service workera.
 */
const pending = new Map<string, string>();

export function setPendingDraft(conversationId: string, text: string): void {
  pending.set(conversationId, text);
}

/** Pozrie sa bez zmazania (inicializácia stavu môže v StrictMode prebehnúť dvakrát). */
export function peekPendingDraft(conversationId: string): string | undefined {
  return pending.get(conversationId);
}

export function clearPendingDraft(conversationId: string): void {
  pending.delete(conversationId);
}
