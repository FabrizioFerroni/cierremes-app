import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  catchError,
  firstValueFrom,
  map,
  Observable,
  shareReplay,
  throwError,
} from 'rxjs';
import { environment } from '@env/environment';

export type PublicKeyApiResponse =
  | string
  | {
      clavePublica?: string;
      publicKey?: string;
      data?: string | { clavePublica?: string; publicKey?: string };
    };

function extractPublicKey(response: PublicKeyApiResponse): string {
  if (typeof response === 'string') {
    return response;
  }
  if (typeof response.clavePublica === 'string') {
    return response.clavePublica;
  }
  if (typeof response.publicKey === 'string') {
    return response.publicKey;
  }
  if (typeof response.data === 'string') {
    return response.data;
  }
  if (response.data && typeof response.data.clavePublica === 'string') {
    return response.data.clavePublica;
  }
  if (response.data && typeof response.data.publicKey === 'string') {
    return response.data.publicKey;
  }
  throw new Error('No se pudo obtener la clave pública del servidor');
}

@Injectable({
  providedIn: 'root',
})
export class PublicKeyService {
  private readonly http = inject(HttpClient);
  private readonly authUrl = environment.auth;
  private publicKey$?: Observable<string>;

  getPublicKey(forceRefresh = false): Observable<string> {
    if (forceRefresh || !this.publicKey$) {
      this.publicKey$ = this.http
        .get<PublicKeyApiResponse>(`${this.authUrl}/clave-publica`)
        .pipe(
          map(extractPublicKey),
          shareReplay(1),
          catchError((err) => {
            this.publicKey$ = undefined;
            return throwError(() => err);
          })
        );
    }
    return this.publicKey$;
  }

  async preload(): Promise<void> {
    try {
      await firstValueFrom(this.getPublicKey());
    } catch {
      // No bloquear el arranque si el backend no responde todavía; se pedirá en el primer uso.
    }
  }
}
