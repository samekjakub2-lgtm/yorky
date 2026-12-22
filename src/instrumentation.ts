import type { Instrumentation } from 'next';

import { sendErrorReport } from '@/lib/monitoring/report-error';

/**
 * Nechytená serverová chyba (vykreslenie, Server Action, Route Handler, proxy). Posiela sa iba
 * vzor cesty z `context`, nikdy `request` (skutočná adresa, hlavičky, IP).
 */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  await sendErrorReport(error, context.routePath || context.routeType);
};
