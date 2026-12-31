/**
 * AES-GCM helpers used by Edge Functions to encrypt GitHub tokens at rest.
 * Pure Web Crypto (no Deno/DOM globals) so it can be unit-tested in Vitest.
 */

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function importKey(keyBase64: string, usage: KeyUsage): Promise<CryptoKey> {
  const keyBytes = base64ToBytes(keyBase64.trim());
  if (keyBytes.length !== 32) {
    throw new Error('GITHUB_TOKEN_ENC_KEY must be a base64-encoded 32-byte key.');
  }
  return crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [usage]);
}

/** Encrypts a secret string → `v1.<iv b64>.<cipher b64>`. */
export async function encryptSecret(plain: string, keyBase64: string): Promise<string> {
  const key = await importKey(keyBase64, 'encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plain)
  );
  return `v1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(cipher))}`;
}

export async function decryptSecret(payload: string, keyBase64: string): Promise<string> {
  const parts = payload.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted payload format.');
  }
  const key = await importKey(keyBase64, 'decrypt');
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(parts[1]) },
    key,
    base64ToBytes(parts[2])
  );
  return new TextDecoder().decode(plain);
}
