import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from '../crypto';

const KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
const OTHER_KEY = Buffer.from('fedcba9876543210fedcba9876543210').toString('base64');

describe('encryptSecret / decryptSecret', () => {
  it('round-trips a GitHub token with AES-GCM', async () => {
    const encrypted = await encryptSecret('gho_super_secret_token', KEY);
    expect(encrypted.startsWith('v1.')).toBe(true);
    expect(encrypted).not.toContain('gho_');
    expect(await decryptSecret(encrypted, KEY)).toBe('gho_super_secret_token');
  });

  it('uses a fresh IV for every call', async () => {
    const first = await encryptSecret('same-token', KEY);
    const second = await encryptSecret('same-token', KEY);
    expect(first).not.toBe(second);
    expect(await decryptSecret(second, KEY)).toBe('same-token');
  });

  it('fails to decrypt with a different key', async () => {
    const encrypted = await encryptSecret('gho_token', KEY);
    await expect(decryptSecret(encrypted, OTHER_KEY)).rejects.toThrow();
  });

  it('rejects malformed keys and payloads', async () => {
    await expect(encryptSecret('x', btoa('too-short'))).rejects.toThrow(/32-byte/);
    await expect(decryptSecret('not-a-valid-payload', KEY)).rejects.toThrow(/payload format/);
  });
});
