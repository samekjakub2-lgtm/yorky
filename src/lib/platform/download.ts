/**
 * Uloženie súboru z pamäte (napr. GDPR export). V prehliadači cez dočasný odkaz;
 * v Capacitore sa nahradí pluginom Filesystem/Share.
 */
export function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Uvoľni pamäť až po tom, čo prehliadač stiahnutie prevezme.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Názov súboru z hlavičky Content-Disposition (iba bezpečné znaky). */
export function fileNameFromDisposition(header: string | null, fallback: string): string {
  const match = header ? /filename="([\w.-]+)"/.exec(header) : null;
  return match ? match[1] : fallback;
}
