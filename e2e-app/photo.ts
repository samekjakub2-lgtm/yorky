import type { Page } from '@playwright/test';

/** Značka v EXIF metadátach; po nahratí v súbore nesmie byť. */
export const EXIF_MARKER = 'YORKY-E2E-GPS';

/** Vygeneruje farebný JPEG a vloží doň EXIF segment (ako fotka z telefónu). */
export async function createPhotoWithExif(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 800;
    const context = canvas.getContext('2d')!;
    const gradient = context.createLinearGradient(0, 0, 600, 800);
    gradient.addColorStop(0, '#4c1d95');
    gradient.addColorStop(1, '#f97316');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 600, 800);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  const jpeg = Buffer.from(base64, 'base64');
  // Exif hlavička + prázdny TIFF adresár + značka.
  const body = Buffer.concat([
    Buffer.from('Exif\0\0', 'latin1'),
    Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0]),
    Buffer.from(EXIF_MARKER, 'latin1'),
  ]);
  const header = Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]);
  return Buffer.concat([jpeg.subarray(0, 2), header, body, jpeg.subarray(2)]);
}
