import { createHash } from 'crypto';

export const SALT = 'vt6Lw25';

/** Same algorithm as the seller-side keygen: first 20 hex of SHA256(salt|email), grouped 5-5-5-5. */
export function computeKey(email: string, salt: string = SALT): string {
  const h = createHash('sha256').update(salt + '|' + email.trim().toLowerCase(), 'utf8').digest('hex').toUpperCase().slice(0, 20);
  return [0, 5, 10, 15].map((i) => h.slice(i, i + 5)).join('-');
}

export function normalizeKey(key: string): string {
  return key.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidKey(email: string, key: string, salt: string = SALT): boolean {
  if (!email || !key || email.trim() === '') return false;
  return normalizeKey(key) === computeKey(email, salt);
}
