import { InjectionToken } from '@angular/core';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => {
    if (typeof window !== 'undefined') {
      const configured = (window as { __API_URL__?: string }).__API_URL__;
      if (configured) return configured.replace(/\/+$/, '');
      if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        return 'http://localhost:3000';
      }
    }
    return '';
  },
});
