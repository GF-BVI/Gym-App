import { readProgramFile } from './programs';
import type { Template } from './types';

/**
 * Programs that are private to this family travel with the app, but locked. The file holds a salt (16 bytes),
 * a nonce (12 bytes) and gzipped JSON, encrypted with AES-256-GCM. The key comes from the family code by PBKDF2.
 * tools/lock.mjs makes the file. The code itself is in neither the app nor the repository.
 */
export const ROUNDS = 600_000;
/** Letters and digits that are hard to mix up. What people type instead is put right. */
export const tidyCode = (t: string) => t.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
export const CODE_LENGTH = 20;

/** Opens the locked file. Null means that the code is wrong. */
export async function unlock(file: Uint8Array<ArrayBuffer>, code: string): Promise<Template[] | null> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(tidyCode(code)), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: file.slice(0, 16), iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain: ArrayBuffer;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.slice(16, 28) }, key, file.slice(28)); } catch { return null; }
  return readProgramFile(await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}

export async function fetchLocked(): Promise<Uint8Array<ArrayBuffer>> {
  const r = await fetch(new URL('family.bin', document.baseURI));
  if (!r.ok) throw new Error('not found');
  return new Uint8Array(await r.arrayBuffer());
}
