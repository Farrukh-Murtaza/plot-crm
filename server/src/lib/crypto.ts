import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/* ------------------------------- passwords -------------------------------- */

// scrypt (built into Node): memory-hard, no native dependency.
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keyLen: 64, maxmem: 64 * 1024 * 1024 };

function scryptAsync(password: string, salt: Buffer, keyLen: number, opts: ScryptOptions): Promise<Buffer> {
    return new Promise((resolve, reject) =>
        scrypt(password, salt, keyLen, opts, (err, key) => (err ? reject(err) : resolve(key))),
    );
}

/** Returns "scrypt$N$r$p$saltB64$hashB64". */
export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16);
    const { N, r, p, keyLen, maxmem } = SCRYPT;
    const key = await scryptAsync(password, salt, keyLen, { N, r, p, maxmem });
    return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
    const [algo, n, r, p, saltB64, hashB64] = stored.split('$');
    if (algo !== 'scrypt' || !n || !r || !p || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, 'base64');
    const key = await scryptAsync(password, Buffer.from(saltB64, 'base64'), expected.length, {
        N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem,
    });
    return timingSafeEqual(key, expected);
}

/** A real hash of a random password: used to spend the same time when a user doesn't exist. */
export const DUMMY_PASSWORD_HASH = await hashPassword(randomBytes(16).toString('hex'));

/* --------------------------------- tokens --------------------------------- */

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

/** For refresh tokens / OTPs / reset tokens: they're random, so a fast hash is enough. */
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const randomOtp = (digits = 6) => String(randomInt(0, 10 ** digits)).padStart(digits, '0');

export function safeEqualHex(a: string, b: string): boolean {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    return ba.length === bb.length && timingSafeEqual(ba, bb);
}
