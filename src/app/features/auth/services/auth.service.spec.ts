import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { IRegister } from '../interfaces/register.interface';
import { TokenService } from '@app/shared/services/token.service';
import { firstValueFrom } from 'rxjs';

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
  return {
    publicKeyPem: `-----BEGIN PUBLIC KEY-----\n${lines}\n-----END PUBLIC KEY-----`,
    privateKey: keyPair.privateKey,
  };
}

async function decryptHeaderPayload<T>(
  headerValue: string,
  privateKey: CryptoKey
): Promise<T> {
  const [keyB64, ivB64, dataB64] = headerValue.split('.');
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
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

describe('AuthService (FR-20)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        AuthService,
        {
          provide: TokenService,
          useValue: {
            getCookieRefresh: () => 'refresh-token',
            logOutRefresh: () => undefined,
          },
        },
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('login obtiene clave pública por GET /clave-publica y envía payload FR-20 en X-Client-Data (sin basic)', async () => {
    const { publicKeyPem, privateKey } = await generateRsaTestKeyPair();
    const loginBody = {
      email: 'fabrizio@cierremes.app',
      password: 'Password123!',
    };

    const loginPromise = firstValueFrom(service.login(loginBody));

    const keyReq = httpMock.expectOne(`${service.authUrl}/clave-publica`);
    expect(keyReq.request.method).toBe('GET');
    keyReq.flush({ clavePublica: publicKeyPem });

    // Esperar a que resuelva WebCrypto
    await new Promise((resolve) => setTimeout(resolve, 20));

    const loginReq = httpMock.expectOne(`${service.authUrl}/iniciarsesion`);
    expect(loginReq.request.method).toBe('POST');
    expect(loginReq.request.headers.has('basic')).toBeFalse();
    const headerVal = loginReq.request.headers.get('X-Client-Data');
    expect(headerVal).toBeTruthy();
    expect(headerVal!.split('.').length).toBe(3);

    const decoded = await decryptHeaderPayload<
      typeof loginBody & { ts: number; nonce: string }
    >(headerVal!, privateKey);
    expect(decoded.email).toBe(loginBody.email);
    expect(decoded.password).toBe(loginBody.password);
    expect(typeof decoded.ts).toBe('number');
    expect(typeof decoded.nonce).toBe('string');
    expect(decoded.nonce.length).toBeGreaterThanOrEqual(16);
    expect(decoded.nonce.length).toBeLessThanOrEqual(128);

    loginReq.flush({ status: true, message: 'ok', data: { token: 'jwt' } });
    const res = await loginPromise;
    expect(res).toBeTruthy();
  });

  it('register reutiliza la clave pública y envía payload FR-20 en X-Client-Data (sin basic)', async () => {
    const { publicKeyPem, privateKey } = await generateRsaTestKeyPair();
    const registerBody: IRegister = {
      nombre: 'Fabrizio',
      apellido: 'Ferroni',
      email: 'fabrizio@cierremes.app',
      password: 'Password123!',
      confirm_password: 'Password123!',
    };

    const regPromise = firstValueFrom(service.register(registerBody));

    const keyReq = httpMock.expectOne(`${service.authUrl}/clave-publica`);
    expect(keyReq.request.method).toBe('GET');
    keyReq.flush({ publicKey: publicKeyPem });

    await new Promise((resolve) => setTimeout(resolve, 20));

    const regReq = httpMock.expectOne(`${service.authUrl}/registrarse`);
    expect(regReq.request.method).toBe('POST');
    expect(regReq.request.headers.has('basic')).toBeFalse();
    const headerVal = regReq.request.headers.get('X-Client-Data');
    expect(headerVal).toBeTruthy();

    const decoded = await decryptHeaderPayload<
      typeof registerBody & { ts: number; nonce: string }
    >(headerVal!, privateKey);
    expect(decoded.nombre).toBe(registerBody.nombre);
    expect(decoded.apellido).toBe(registerBody.apellido);
    expect(decoded.email).toBe(registerBody.email);
    expect(decoded.password).toBe(registerBody.password);
    expect(decoded.confirm_password).toBe(registerBody.confirm_password);
    expect(typeof decoded.ts).toBe('number');
    expect(typeof decoded.nonce).toBe('string');
    expect(decoded.nonce.length).toBeGreaterThanOrEqual(16);
    expect(decoded.nonce.length).toBeLessThanOrEqual(128);

    regReq.flush({ status: true, message: 'ok', data: 'created' });
    const res = await regPromise;
    expect(res).toBeTruthy();
  });

  it('pide GET /clave-publica una sola vez tras login, logout (nueva instancia de AuthService) y segundo login, sin usar localStorage', async () => {
    const { publicKeyPem } = await generateRsaTestKeyPair();
    const loginBody = {
      email: 'fabrizio@cierremes.app',
      password: 'Password123!',
    };
    const setItemSpy = spyOn(localStorage, 'setItem');

    // Primer login
    const firstLogin = firstValueFrom(service.login(loginBody));
    const keyReq = httpMock.expectOne(`${service.authUrl}/clave-publica`);
    keyReq.flush({ clavePublica: publicKeyPem });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const firstReq = httpMock.expectOne(`${service.authUrl}/iniciarsesion`);
    firstReq.flush({ status: true, message: 'ok', data: { token: 'jwt-1' } });
    await firstLogin;

    // Simula logout + remontar componente que crea otra instancia de AuthService
    const secondAuthInstance = TestBed.runInInjectionContext(
      () => new AuthService()
    );
    const secondLogin = firstValueFrom(secondAuthInstance.login(loginBody));
    await new Promise((resolve) => setTimeout(resolve, 20));

    // No debe pedir /clave-publica de nuevo
    httpMock.expectNone(`${service.authUrl}/clave-publica`);
    const secondReq = httpMock.expectOne(`${service.authUrl}/iniciarsesion`);
    secondReq.flush({ status: true, message: 'ok', data: { token: 'jwt-2' } });
    await secondLogin;

    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('reintenta UNA vez pidiendo clave nueva si el backend responde 400 (rotación de clave)', async () => {
    const keyPair1 = await generateRsaTestKeyPair();
    const keyPair2 = await generateRsaTestKeyPair();
    const loginBody = {
      email: 'fabrizio@cierremes.app',
      password: 'Password123!',
    };

    const loginPromise = firstValueFrom(service.login(loginBody));

    const keyReq1 = httpMock.expectOne(`${service.authUrl}/clave-publica`);
    keyReq1.flush({ clavePublica: keyPair1.publicKeyPem });
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Primer intento falla con 400 (clave rotada)
    const loginReq1 = httpMock.expectOne(`${service.authUrl}/iniciarsesion`);
    loginReq1.flush(
      { message: 'Solicitud no válida' },
      { status: 400, statusText: 'Bad Request' }
    );

    // Debe pedir la clave pública de nuevo
    const keyReq2 = httpMock.expectOne(`${service.authUrl}/clave-publica`);
    keyReq2.flush({ clavePublica: keyPair2.publicKeyPem });
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Reintento cifrado con la clave nueva
    const loginReq2 = httpMock.expectOne(`${service.authUrl}/iniciarsesion`);
    const headerVal2 = loginReq2.request.headers.get('X-Client-Data');
    expect(headerVal2).toBeTruthy();
    const decoded = await decryptHeaderPayload<
      typeof loginBody & { ts: number; nonce: string }
    >(headerVal2!, keyPair2.privateKey);
    expect(decoded.email).toBe(loginBody.email);

    loginReq2.flush({ status: true, message: 'ok', data: { token: 'jwt-ok' } });
    const res = await loginPromise;
    expect(res).toBeTruthy();
  });

  it('no entra en bucle si el reintento tras 400 vuelve a responder 400', async () => {
    const keyPair1 = await generateRsaTestKeyPair();
    const keyPair2 = await generateRsaTestKeyPair();
    const loginBody = {
      email: 'fabrizio@cierremes.app',
      password: 'Password123!',
    };

    const loginPromise = firstValueFrom(service.login(loginBody));

    httpMock
      .expectOne(`${service.authUrl}/clave-publica`)
      .flush({ clavePublica: keyPair1.publicKeyPem });
    await new Promise((resolve) => setTimeout(resolve, 20));

    httpMock
      .expectOne(`${service.authUrl}/iniciarsesion`)
      .flush({ message: 'Bad Request' }, { status: 400, statusText: 'Bad Request' });

    httpMock
      .expectOne(`${service.authUrl}/clave-publica`)
      .flush({ clavePublica: keyPair2.publicKeyPem });
    await new Promise((resolve) => setTimeout(resolve, 20));

    httpMock
      .expectOne(`${service.authUrl}/iniciarsesion`)
      .flush({ message: 'Bad Request 2' }, { status: 400, statusText: 'Bad Request' });

    let caughtStatus: number | undefined;
    try {
      await loginPromise;
    } catch (err: unknown) {
      caughtStatus = (err as { status?: number }).status;
    }

    expect(caughtStatus).toBe(400);
    httpMock.expectNone(`${service.authUrl}/clave-publica`);
    httpMock.expectNone(`${service.authUrl}/iniciarsesion`);
  });
});
