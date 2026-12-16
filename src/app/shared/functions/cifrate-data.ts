function pemToArrayBuffer(publicKeyPem: string): ArrayBuffer {
  const cleaned = publicKeyPem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');

  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function generateNonce(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  let hex = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Cifra un payload según el contrato FR-20 usando WebCrypto:
 * - Incluye ts (Date.now()) y nonce aleatorio (32 hex) contra repetición
 * - AES-256-GCM con IV aleatorio de 12 bytes
 * - Clave AES de 32 bytes cifrada con RSA-OAEP SHA-256
 * - Salida en base64 estándar: clave.iv.datos+tag
 */
export async function cifrateData<T>(
  publicKeyPem: string,
  body: T
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto API no disponible en este entorno');
  }

  const spkiBuffer = pemToArrayBuffer(publicKeyPem);
  const rsaPublicKey = await subtle.importKey(
    'spki',
    spkiBuffer,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );

  const rawAesKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));

  const aesKey = await subtle.importKey(
    'raw',
    rawAesKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const payloadWithReplayProtection = {
    ...(body as Record<string, unknown>),
    ts: Date.now(),
    nonce: generateNonce(),
  };

  const plaintext = new TextEncoder().encode(
    JSON.stringify(payloadWithReplayProtection)
  );
  const encryptedDataWithTag = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    plaintext
  );

  const encryptedAesKey = await subtle.encrypt(
    { name: 'RSA-OAEP' },
    rsaPublicKey,
    rawAesKey
  );

  return [
    arrayBufferToBase64(encryptedAesKey),
    arrayBufferToBase64(iv),
    arrayBufferToBase64(encryptedDataWithTag),
  ].join('.');
}
