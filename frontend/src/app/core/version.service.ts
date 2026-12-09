import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { API_BASE_URL } from './api.config';

export interface AppVersionInfo {
  version: string;
  commit: string;
}

@Injectable({ providedIn: 'root' })
export class VersionService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  readonly info = signal<AppVersionInfo | null>(null);

  constructor() {
    this.http
      .get<AppVersionInfo>(`${this.apiBaseUrl}/version`)
      .pipe(catchError(() => of(null)))
      .subscribe((info) => this.info.set(info));
  }
}
