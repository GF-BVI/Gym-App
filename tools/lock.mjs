// Locks a program file for the family: FAMILY_CODE=... node tools/lock.mjs programs.json public/family.bin
// Never commit the program file or the code. See src/logic/family.ts for the format.
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const code = (process.env.FAMILY_CODE ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
if (!/^[0-9A-HJKMNP-TV-Z]{20}$/.test(code)) throw new Error('FAMILY_CODE needs 20 letters and digits, without I, L, O and U');
const [salt, nonce] = [randomBytes(16), randomBytes(12)];
const cipher = createCipheriv('aes-256-gcm', pbkdf2Sync(code, salt, 600_000, 32, 'sha256'), nonce);
const body = Buffer.concat([cipher.update(gzipSync(readFileSync(process.argv[2]), { level: 9 })), cipher.final(), cipher.getAuthTag()]);
writeFileSync(process.argv[3], Buffer.concat([salt, nonce, body]));
