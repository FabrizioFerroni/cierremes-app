import { inject, Injectable } from '@angular/core';
import { ILogin } from '../interfaces/login.interface';
import {
  catchError,
  from,
  map,
  Observable,
  shareReplay,
  switchMap,
  throwError,
} from 'rxjs';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { BaseHttpService } from '@app/shared/services/base-http.service';
import { LoginResponse } from '../response/LoginResponse';
import { cifrateData } from '@app/shared/functions/cifrate-data';
import { IRegister } from '../interfaces/register.interface';
import { ApiResponse } from '@app/shared/response/api-response-ok';
import { IForgotPassword } from '../interfaces/olvide-clave';
import { IChangePassword } from '../interfaces/cambiar-clave';
import { RefreshResponse } from '../response/RefreshResponse';
import { TokenService } from '@app/shared/services/token.service';
import { IValidateUser } from '../interfaces/validate-user';
import { ProfileResponse } from '../response/ProfileResponse';

const CLIENT_DATA_HEADER = 'X-Client-Data';

type PublicKeyApiResponse =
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

@Injectable()
export class AuthService extends BaseHttpService {
  private readonly tokenService = inject(TokenService);
  private publicKey$?: Observable<string>;

  getPublicKey(): Observable<string> {
    if (!this.publicKey$) {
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

  private postEncrypted<TBody, TResponse>(
    url: string,
    body: TBody
  ): Observable<TResponse> {
    return this.getPublicKey().pipe(
      switchMap((publicKey) => from(cifrateData(publicKey, body))),
      switchMap((encrypted) => {
        const headers = new HttpHeaders().set(CLIENT_DATA_HEADER, encrypted);
        return this.http.post<TResponse>(url, {}, { headers });
      })
    );
  }

  login(body: ILogin): Observable<LoginResponse> {
    return this.postEncrypted<ILogin, LoginResponse>(
      `${this.authUrl}/iniciarsesion`,
      body
    );
  }

  register(body: IRegister): Observable<ApiResponse<string>> {
    return this.postEncrypted<IRegister, ApiResponse<string>>(
      `${this.authUrl}/registrarse`,
      body
    );
  }

  verify(body: IValidateUser): Observable<ApiResponse<string>> {
    return this.postEncrypted<IValidateUser, ApiResponse<string>>(
      `${this.authUrl}/verificar/${body.token}`,
      body
    );
  }

  forgot_password(body: IForgotPassword): Observable<ApiResponse<string>> {
    return this.postEncrypted<IForgotPassword, ApiResponse<string>>(
      `${this.authUrl}/olvide-clave`,
      body
    );
  }

  change_password(body: IChangePassword): Observable<ApiResponse<string>> {
    return this.postEncrypted<IChangePassword, ApiResponse<string>>(
      `${this.authUrl}/cambiar-clave/${body.token}`,
      body
    );
  }

  refreshToken(): Observable<RefreshResponse> {
    const token = this.tokenService.getCookieRefresh();
    const headers = new HttpHeaders().set(CLIENT_DATA_HEADER, token!);
    return this.http
      .post<RefreshResponse>(`${this.authUrl}/refresh`, {}, { headers })
      .pipe(
        catchError((err: HttpErrorResponse) => {
          if (err.status === 401) {
            const { pathname } = window.location;

            this.tokenService.logOutRefresh(pathname);
          }
          return throwError(() => err);
        })
      );
  }

  profile(): Observable<ProfileResponse> {
    return this.http.get<ProfileResponse>(`${this.authUrl}/profile`);
  }
}
