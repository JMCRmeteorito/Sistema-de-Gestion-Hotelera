import { InjectionToken } from '@angular/core';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => {
    if (typeof window !== 'undefined') {
      const configured = (window as { __API_URL__?: string }).__API_URL__;
      if (configured) return configured.replace(/\/+$/, '');
    }
    // Rutas relativas: nginx (Docker) y el proxy de `ng serve` reenvían /api/* al backend.
    return '/api';
  },
});
