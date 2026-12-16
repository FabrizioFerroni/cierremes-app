import { inject, Injectable } from '@angular/core';
import { ILogin } from '../interfaces/login.interface';
import {
  catchError,
  from,
  Observable,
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
import { PublicKeyService } from '@app/core/services/public-key.service';

const CLIENT_DATA_HEADER = 'X-Client-Data';

@Injectable({
  providedIn: 'root',
})
export class AuthService extends BaseHttpService {
  private readonly tokenService = inject(TokenService);
  private readonly publicKeyService = inject(PublicKeyService);

  getPublicKey(forceRefresh = false): Observable<string> {
    return this.publicKeyService.getPublicKey(forceRefresh);
  }

  private sendEncrypted<TBody, TResponse>(
    url: string,
    body: TBody,
    forceRefreshKey = false
  ): Observable<TResponse> {
    return this.getPublicKey(forceRefreshKey).pipe(
      switchMap((publicKey) => from(cifrateData(publicKey, body))),
      switchMap((encrypted) => {
        const headers = new HttpHeaders().set(CLIENT_DATA_HEADER, encrypted);
        return this.http.post<TResponse>(url, {}, { headers });
      })
    );
  }

  private postEncrypted<TBody, TResponse>(
    url: string,
    body: TBody
  ): Observable<TResponse> {
    return this.sendEncrypted<TBody, TResponse>(url, body, false).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 400) {
          return this.sendEncrypted<TBody, TResponse>(url, body, true);
        }
        return throwError(() => err);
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
