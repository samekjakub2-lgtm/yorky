'use client';

import { Moon, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore, useTransition } from 'react';

import { setTheme } from './actions';
import { DEFAULT_THEME, type Theme, THEME_COLOR, themes } from './theme';

const ICONS = { dark: Moon, light: Sun } as const;

/** Aktuálna téma = trieda na <html>, ktorú nastavil server (a prepínač hneď po kliknutí). */
function readDocumentTheme(): Theme {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/** Okamžite prefarbí stránku (bez čakania na server) – trieda na <html> + farba lišty. */
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove(...themes);
  root.classList.add(theme);
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute('content', THEME_COLOR[theme]));
}

/** Prepínač „Tmavý | Svetlý“. Voľba sa uloží do cookie a server ju použije pri ďalšom vykreslení. */
export function ThemeSwitcher() {
  const t = useTranslations('theme');
  const router = useRouter();
  const current = useSyncExternalStore(subscribe, readDocumentTheme, () => DEFAULT_THEME);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const choose = (theme: Theme) => {
    if (theme === current || pending) return;
    const previous = current;
    applyTheme(theme);
    startTransition(async () => {
      const result = await setTheme(theme);
      setFailed(!result.ok);
      if (!result.ok) {
        applyTheme(previous);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div>
      <div
        role="radiogroup"
        aria-label={t('label')}
        aria-busy={pending}
        className="text-muted inline-flex rounded-full bg-black/5 p-1 dark:bg-white/10">
        {themes.map((theme) => {
          const selected = theme === current;
          const Icon = ICONS[theme];
          return (
            <button
              key={theme}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={pending}
              onClick={() => choose(theme)}
              className={`flex min-h-11 min-w-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors ${
                selected ? 'bg-accent text-on-accent' : ''
              }`}>
              <Icon aria-hidden className="size-4" />
              {t(theme)}
            </button>
          );
        })}
      </div>
      {failed ? (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {t('error')}
        </p>
      ) : null}
    </div>
  );
}
