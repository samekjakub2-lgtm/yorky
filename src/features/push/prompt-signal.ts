/**
 * Signál „používateľ práve odoslal správu alebo lajk“ pre výzvu na upozornenia (PushPrompt).
 * Iba udalosť v pamäti – bez údajov o tom, komu.
 */
/** Miesto pre výzvu priamo v obrazovke (chat ju má nad poľom na písanie, aby nezakryla správy). */
export const PUSH_PROMPT_SLOT_ID = 'push-prompt-slot';

type Listener = () => void;
const listeners = new Set<Listener>();

export function signalSent(): void {
  for (const listener of listeners) listener();
}

export function onSent(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
