import { buildMyDataExport } from '@/features/legal/export';
import { reportHandledError } from '@/lib/monitoring/report-error';

// Osobné údaje: nikdy necachovať (ani CDN, ani prehliadač, ani service worker).
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store, private' };

/** GDPR export vlastných dát (ZIP). Rate limit 1× za 24 h; vyžaduje prihlásenie. */
export async function GET() {
  const startedAt = Date.now();
  const result = await buildMyDataExport();
  if (!result.ok) {
    if (result.status === 500) {
      console.error('data_export_failed', { durationMs: Date.now() - startedAt });
      reportHandledError('data_export_failed', '/api/me/export');
    }
    return Response.json({ error: result.status }, { status: result.status, headers: NO_STORE });
  }
  return new Response(result.zip.buffer as ArrayBuffer, {
    headers: {
      ...NO_STORE,
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${result.fileName}"`,
    },
  });
}
