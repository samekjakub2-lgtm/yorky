'use client';

import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';

type BottomSheetProps = {
  open: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  /** Tlačidlá dole pod palcom (napr. Použiť / Zrušiť). */
  footer?: ReactNode;
  children: ReactNode;
};

/**
 * Spodný panel nad natívnym `<dialog>` (showModal): zameranie, Esc a prekrytie
 * rieši prehliadač. Zatvorí sa aj ťuknutím mimo panelu.
 */
export function BottomSheet({
  open,
  title,
  closeLabel,
  onClose,
  footer,
  children,
}: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        // Klik na samotný <dialog> = klik na pozadie (obsah je vo vnútornom div-e).
        if (event.target === event.currentTarget) onClose();
      }}
      className="bg-background text-foreground m-0 mt-auto max-h-[90dvh] w-full max-w-none rounded-t-3xl p-0 backdrop:bg-black/60 sm:mx-auto sm:max-w-md md:my-auto md:max-h-[85dvh] md:max-w-lg md:rounded-3xl md:shadow-2xl">
      <div className="flex max-h-[90dvh] flex-col md:max-h-[85dvh]">
        <header className="flex items-center justify-between gap-4 px-4 pt-3 pb-1">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="-mr-2 flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]">
            <X aria-hidden className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
        {footer ? (
          <footer className="flex gap-2 border-t border-black/5 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-white/10">
            {footer}
          </footer>
        ) : null}
      </div>
    </dialog>
  );
}
