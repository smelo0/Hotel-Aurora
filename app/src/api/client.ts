import type { ApiResponse } from './types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://192.168.1.3/Hotel-Aurora/api/mobile';

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('aurora_token');
  const headers = new Headers(options.headers || {});
  
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // Si endpoint no empieza con /, agregarlo
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  // Incluir token como fallback en query param por si Apache en el servidor filtra headers
  const separator = cleanEndpoint.includes('?') ? '&' : '?';
  const urlWithToken = token ? `${API_BASE}${cleanEndpoint}${separator}token=${encodeURIComponent(token)}` : `${API_BASE}${cleanEndpoint}`;

  const response = await fetch(urlWithToken, {
    ...options,
    headers
  });

  const json: ApiResponse<T> = await response.json();

  if (!response.ok || !json.ok) {
    throw new Error(json.mensaje || 'Error en la comunicación con el servidor.');
  }

  return json.data;
}
