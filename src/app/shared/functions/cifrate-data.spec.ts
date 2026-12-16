import { cifrateData } from './cifrate-data';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function generateRsaTestKeyPair(): Promise<{
  publicKeyPem: string;
  privateKey: CryptoKey;
}> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );

  const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const b64 = arrayBufferToBase64(spki);
  const lines = b64.match(/.{1,64}/g)?.join('\n') ?? b64;
  const publicKeyPem = `-----BEGIN PUBLIC KEY-----\n${lines}\n-----END PUBLIC KEY-----`;

  return { publicKeyPem, privateKey: keyPair.privateKey };
}

describe('cifrateData (FR-20 WebCrypto)', () => {
  it('cifra con AES-256-GCM (IV 12 bytes) + RSA-OAEP SHA-256 en formato clave.iv.datos+tag base64 estándar', async () => {
    const { publicKeyPem, privateKey } = await generateRsaTestKeyPair();
    const payload = { correo: 'fabrizio@cierremes.app', clave: 'MiClaveSegura123!' };

    const encrypted = await cifrateData(publicKeyPem, payload);
    expect(typeof encrypted).toBe('string');

    const parts = encrypted.split('.');
    expect(parts.length).toBe(3);

    const [encryptedKeyB64, ivB64, cipherWithTagB64] = parts;
    const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;
    expect(encryptedKeyB64).toMatch(base64Regex);
    expect(ivB64).toMatch(base64Regex);
    expect(cipherWithTagB64).toMatch(base64Regex);

    const encryptedKeyBytes = base64ToUint8Array(encryptedKeyB64);
    const ivBytes = base64ToUint8Array(ivB64);
    const cipherWithTagBytes = base64ToUint8Array(cipherWithTagB64);

    // IV debe ser de 12 bytes exactos
    expect(ivBytes.byteLength).toBe(12);
    // AES-GCM agrega tag de 16 bytes
    expect(cipherWithTagBytes.byteLength).toBeGreaterThan(16);

    // Descifrar clave AES con RSA-OAEP SHA-256
    const rawAesKey = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      privateKey,
      encryptedKeyBytes
    );
    expect(rawAesKey.byteLength).toBe(32);

    const aesKey = await crypto.subtle.importKey(
      'raw',
      rawAesKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      aesKey,
      cipherWithTagBytes
    );

    const decryptedText = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(decryptedText) as Record<string, unknown>;
    expect(parsed['correo']).toBe(payload.correo);
    expect(parsed['clave']).toBe(payload.clave);
    expect(typeof parsed['ts']).toBe('number');
    expect(Math.abs(Date.now() - (parsed['ts'] as number))).toBeLessThan(10_000);
    expect(typeof parsed['nonce']).toBe('string');
    expect((parsed['nonce'] as string).length).toBeGreaterThanOrEqual(16);
    expect((parsed['nonce'] as string).length).toBeLessThanOrEqual(128);
  });

  it('genera un nonce distinto en cada petición', async () => {
    const { publicKeyPem, privateKey } = await generateRsaTestKeyPair();
    const payload = { correo: 'fabrizio@cierremes.app', clave: 'MiClaveSegura123!' };

    const enc1 = await cifrateData(publicKeyPem, payload);
    const enc2 = await cifrateData(publicKeyPem, payload);

    const decrypt = async (token: string): Promise<Record<string, unknown>> => {
      const [keyB64, ivB64, dataB64] = token.split('.');
      const rawAesKey = await crypto.subtle.decrypt(
        { name: 'RSA-OAEP' },
        privateKey,
        base64ToUint8Array(keyB64)
      );
      const aesKey = await crypto.subtle.importKey(
        'raw',
        rawAesKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToUint8Array(ivB64) },
        aesKey,
        base64ToUint8Array(dataB64)
      );
      return JSON.parse(new TextDecoder().decode(decrypted)) as Record<string, unknown>;
    };

    const p1 = await decrypt(enc1);
    const p2 = await decrypt(enc2);
    expect(typeof p1['nonce']).toBe('string');
    expect(typeof p2['nonce']).toBe('string');
    expect(p1['nonce']).not.toBe(p2['nonce']);
  });
});
