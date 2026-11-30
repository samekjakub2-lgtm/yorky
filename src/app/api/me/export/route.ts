import { buildMyDataExport } from '@/features/legal/export';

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
