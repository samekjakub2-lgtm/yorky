/**
 * Verejný VAPID kľúč pre Web Push. Je verejný (posiela sa každému prehliadaču pri prihlásení
 * na odber), preto je priamo v kóde a netreba ho nastavovať na Verceli. Súkromný kľúč
 * k nemu je iba v Supabase secrets Edge Function `send-push` (VAPID_PRIVATE_KEY).
 * Pri zmene kľúčov treba zmeniť obe strany – existujúce odbery potom prestanú platiť.
 */
export const VAPID_PUBLIC_KEY =
  'BEu-FxmE5gyGiyqO96nmPGz9vE-johgV5flo6bzYAJTKIJHEYbfJvnsRQJnTa_0CaP3Ik9rEkRT8WQ308wPJc2Y';
