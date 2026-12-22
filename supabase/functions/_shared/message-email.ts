// Neutrálny e-mail o neprečítanej správe – iba zloženie textu, bez importov, aby ho overil aj Vitest
// (src/__tests__/message-email.test.ts). Nikdy v ňom nesmie byť meno, text správy, počet správ,
// fotka ani odkaz na konkrétny chat (CLAUDE.md, pravidlo 6).

const SITE_URL = 'https://www.yorky.sk';

const TEXTS = {
  sk: {
    subject: 'Máš novú správu',
    body: 'Na Yorky máš novú správu.',
    open: 'Otvoriť Yorky',
    why: 'Tento e-mail posielame, keď ťa čaká neprečítaná správa a nie si v aplikácii.',
    unsubscribe: 'Nechcem tieto e-maily',
  },
  cs: {
    subject: 'Máš novou zprávu',
    body: 'Na Yorky máš novou zprávu.',
    open: 'Otevřít Yorky',
    why: 'Tento e-mail posíláme, když na tebe čeká nepřečtená zpráva a nejsi v aplikaci.',
    unsubscribe: 'Nechci tyto e-maily',
  },
} as const;

export type MessageEmail = {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

/**
 * `unsubscribeEndpoint` = verejná adresa Edge Function email-unsubscribe. Schránka na ňu pri
 * „Odhlásiť“ pošle POST (RFC 8058). Odkaz v pätičke má kľúč za `#`, aby sa nedostal do logov.
 */
export function buildMessageEmail(input: {
  email: string;
  lang: string | null;
  token: string;
  unsubscribeEndpoint: string;
}): MessageEmail {
  const lang = input.lang === 'cs' ? 'cs' : 'sk';
  const t = TEXTS[lang];
  const token = encodeURIComponent(input.token);
  const openUrl = `${SITE_URL}/chat`;
  const unsubscribeUrl = `${SITE_URL}/odhlasit-emaily#t=${token}`;

  return {
    from: 'Yorky <upozornenia@yorky.sk>',
    to: [input.email],
    subject: t.subject,
    html: `<!doctype html>
<html lang="${lang}">
  <body style="margin:0;padding:24px;background:#fffaf8;font-family:Arial,Helvetica,sans-serif;color:#1d1422">
    <div style="max-width:480px;margin:0 auto">
      <h1 style="font-size:22px">${t.body}</h1>
      <p style="margin:24px 0"><a href="${openUrl}" style="display:inline-block;padding:14px 28px;border-radius:16px;background:#b3264a;color:#ffffff;font-weight:bold;text-decoration:none">${t.open}</a></p>
      <p style="color:#6b6070;font-size:13px">${t.why}<br><a href="${unsubscribeUrl}" style="color:#6b6070">${t.unsubscribe}</a></p>
    </div>
  </body>
</html>`,
    text: `${t.body}\n\n${t.open}: ${openUrl}\n\n${t.why}\n${t.unsubscribe}: ${unsubscribeUrl}\n`,
    headers: {
      'List-Unsubscribe': `<${input.unsubscribeEndpoint}?t=${token}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

/** Čo s e-mailom po odpovedi Resendu. */
export type SendOutcome = 'done' | 'retry' | 'stop';

/**
 * 2xx = odoslané. 400/422 = túto adresu Resend neprijme, 409 = rovnaký e-mail už odišiel –
 * opakovať nemá zmysel. Limit, zlý kľúč alebo výpadok = skončiť dávku, zvyšok skúsi ďalší beh.
 */
export function outcomeOf(status: number): SendOutcome {
  if (status >= 200 && status < 300) return 'done';
  if (status === 400 || status === 409 || status === 422) return 'done';
  if (status === 401 || status === 403 || status === 429 || status >= 500) return 'stop';
  return 'retry';
}
