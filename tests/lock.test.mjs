import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { unlock } from '../src/logic/family';

describe('family programs', () => {
  it('opens with the right code only', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lock-'));
    const [plain, locked] = [join(dir, 'a.json'), join(dir, 'a.bin')];
    writeFileSync(plain, JSON.stringify({ kind: 'gym-app-programs', version: 1, templates: [{ id: 'x', name: 'Made up', days: [{ name: 'A', items: [{ name: 'Row', picks: ['db-row'], sets: 3, min: 8, max: 12 }] }] }] }));
    execFileSync('node', ['tools/lock.mjs', plain, locked], { env: { ...process.env, FAMILY_CODE: '0123-4567-89AB-CDEF-GHJK' } });
    const file = new Uint8Array(readFileSync(locked));
    expect(Buffer.from(file).includes('Made up')).toBe(false);
    expect((await unlock(file, 'o123 4567 89ab cdef ghjk'))?.map((t) => t.name)).toEqual(['Made up']);
    expect(await unlock(file, '0123-4567-89AB-CDEF-GHJM')).toBeNull();
  });
});
