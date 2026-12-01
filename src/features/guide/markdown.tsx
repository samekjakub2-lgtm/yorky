import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Malý Markdown renderer pre obsah Sprievodcu a stránok miest.
 *
 * Podporuje iba to, čo články potrebujú: `##`, `###`, odseky, zoznamy (`-`, `1.`),
 * checklist (`- [ ]`), tip (`> `), `**tučné**`, `*kurzíva*` a odkazy `[text](/cesta)`.
 * Vracia React prvky (nie HTML reťazec), takže obsah sa nikdy nevkladá ako surové HTML.
 */

export type Block =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'checklist'; items: string[] }
  | { type: 'tip'; text: string };

const LIST_ITEM = /^(?:-|\d+\.)\s+/;
const CHECK_ITEM = /^- \[ \]\s+/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^(#{2,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ type: 'heading', level: heading[1] === '##' ? 2 : 3, text: heading[2] ?? '' });
      continue;
    }
    if (line.startsWith('> ')) {
      flush();
      const last = blocks.at(-1);
      if (last?.type === 'tip') last.text += ` ${line.slice(2)}`;
      else blocks.push({ type: 'tip', text: line.slice(2) });
      continue;
    }
    if (CHECK_ITEM.test(line)) {
      flush();
      const last = blocks.at(-1);
      const item = line.replace(CHECK_ITEM, '');
      if (last?.type === 'checklist') last.items.push(item);
      else blocks.push({ type: 'checklist', items: [item] });
      continue;
    }
    if (LIST_ITEM.test(line)) {
      flush();
      const ordered = /^\d+\./.test(line);
      const last = blocks.at(-1);
      const item = line.replace(LIST_ITEM, '');
      if (last?.type === 'list' && last.ordered === ordered) last.items.push(item);
      else blocks.push({ type: 'list', ordered, items: [item] });
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;

const LIST_CLASS = 'marker:text-accent flex flex-col gap-2 pl-6';

const LINK_CLASS =
  'font-semibold underline decoration-accent decoration-2 underline-offset-4 hover:decoration-accent-2';

/** Inline formátovanie: tučné, kurzíva a odkazy (interné cez `<Link>`, externé bez refereru). */
export function renderInline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const [, label, href = ''] = link;
      if (href.startsWith('/')) {
        return (
          <Link key={index} href={href} className={LINK_CLASS}>
            {label}
          </Link>
        );
      }
      if (href.startsWith('https://')) {
        return (
          <a key={index} href={href} className={LINK_CLASS} rel="noopener noreferrer nofollow">
            {label}
          </a>
        );
      }
      return label;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

/** Kotva nadpisu bez diakritiky (napr. „Pred stretnutím“ → `pred-stretnutim`). */
export function headingId(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Dlhý text čitateľný na mobile: 17 px, riadkovanie 1,7, šírka do ~65 znakov. */
export function Markdown({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className="flex max-w-[65ch] flex-col gap-5 text-[1.0625rem] leading-[1.7] text-pretty hyphens-auto">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading':
            return block.level === 2 ? (
              <h2
                key={index}
                id={headingId(block.text)}
                className="mt-6 scroll-mt-6 text-[1.375rem] leading-snug font-extrabold tracking-tight text-balance">
                {renderInline(block.text)}
              </h2>
            ) : (
              <h3 key={index} className="mt-3 text-lg leading-snug font-bold text-balance">
                {renderInline(block.text)}
              </h3>
            );
          case 'list': {
            const items = block.items.map((item, itemIndex) => (
              <li key={itemIndex} className="pl-1">
                {renderInline(item)}
              </li>
            ));
            return block.ordered ? (
              <ol key={index} className={`${LIST_CLASS} list-decimal marker:font-bold`}>
                {items}
              </ol>
            ) : (
              <ul key={index} className={`${LIST_CLASS} list-disc`}>
                {items}
              </ul>
            );
          }
          case 'checklist':
            return (
              <ul key={index} className="bg-surface flex flex-col gap-3 rounded-2xl p-4">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="flex gap-3">
                    <span
                      aria-hidden
                      className="border-accent mt-[0.3em] size-5 shrink-0 rounded-md border-2"
                    />
                    <span>{renderInline(item)}</span>
                  </li>
                ))}
              </ul>
            );
          case 'tip':
            return (
              <p
                key={index}
                className="bg-accent-soft border-accent rounded-2xl border-l-4 px-4 py-3 text-base">
                {renderInline(block.text)}
              </p>
            );
          default:
            return <p key={index}>{renderInline(block.text)}</p>;
        }
      })}
    </div>
  );
}
