import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { crc32, createZip } from '@/lib/zip';

describe('createZip', () => {
  it('crc32 zodpovedá známej hodnote', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('vytvorí ZIP, ktorý rozbalí bežný nástroj (UTF-8 názvy, binárne dáta)', () => {
    const binary = new Uint8Array([0, 255, 1, 254, 128]);
    const zip = createZip([
      { name: 'data.json', data: '{"meno":"Ľubo"}' },
      { name: 'photos/profile/1.jpg', data: binary },
    ]);
    const dir = mkdtempSync(join(tmpdir(), 'zip-test-'));
    const file = join(dir, 'export.zip');
    writeFileSync(file, zip);
    execFileSync('python3', [
      '-I',
      '-c',
      'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
      file,
      join(dir, 'out'),
    ]);
    expect(readFileSync(join(dir, 'out', 'data.json'), 'utf8')).toBe('{"meno":"Ľubo"}');
    expect(new Uint8Array(readFileSync(join(dir, 'out', 'photos/profile/1.jpg')))).toEqual(binary);
  });
});
