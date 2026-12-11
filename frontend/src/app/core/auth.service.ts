import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { API_BASE_URL } from './api.config';

export type UserRole = 'HUESPED' | 'RECEPCIONISTA' | 'ADMINISTRADOR';

export interface AuthUserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUserProfile;
}

const TOKEN_STORAGE_KEY = 'hotel_bahia_token';
const USER_STORAGE_KEY = 'hotel_bahia_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  private readonly tokenSignal = signal<string | null>(this.readStoredToken());
  private readonly userSignal = signal<AuthUserProfile | null>(this.readStoredUser());

  readonly token = this.tokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal() && this.userSignal()));
  readonly canAccessReception = computed(() => {
    const role = this.userSignal()?.role;
    return role === 'RECEPCIONISTA' || role === 'ADMINISTRADOR';
  });
  readonly isAdmin = computed(() => this.userSignal()?.role === 'ADMINISTRADOR');

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${this.apiBaseUrl}/auth/login`, { email, password })
      .pipe(tap((res) => this.setSession(res.accessToken, res.user)));
  }

  register(fullName: string, email: string, password: string): Observable<AuthUserProfile> {
    return this.http.post<AuthUserProfile>(`${this.apiBaseUrl}/auth/register`, {
      fullName,
      email,
      password,
    });
  }

  logout(): void {
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
    }
  }

  private setSession(token: string, user: AuthUserProfile): void {
    this.tokenSignal.set(token);
    this.userSignal.set(user);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
  }

  private readStoredToken(): string | null {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  }

  private readStoredUser(): AuthUserProfile | null {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUserProfile;
    } catch {
      return null;
    }
  }
}
