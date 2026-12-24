import axios, { AxiosError } from 'axios';

/** Normalized error surfaced to the UI (never a raw axios error). */
export interface ApiErrorShape {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true, // send the auth cookie
  headers: { 'Content-Type': 'application/json' },
});

// Fired when a protected request returns 401 mid-session so the app can log out cleanly.
export const AUTH_EXPIRED_EVENT = 'auth:expired';

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: { code: string; message: string; details?: unknown } }>) => {
    const status = error.response?.status ?? 0;
    const body = error.response?.data?.error;
    const normalized: ApiErrorShape = {
      status,
      code: body?.code ?? 'NETWORK_ERROR',
      message: body?.message ?? (status === 0 ? 'Cannot reach the server.' : 'Something went wrong.'),
      details: body?.details,
    };

    const url = error.config?.url ?? '';
    if (status === 401 && !url.includes('/auth/')) {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(normalized);
  },
);

/** Unwrap the standard { success, data } envelope. */
export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await api.get(url, { params });
  return res.data.data as T;
}
export async function apiSend<T>(
  method: 'post' | 'put' | 'delete',
  url: string,
  body?: unknown,
): Promise<T> {
  const res = await api.request({ method, url, data: body });
  return res.data.data as T;
}

/** Access pagination meta when present. */
export async function apiGetWithMeta<T>(
  url: string,
  params?: Record<string, unknown>,
): Promise<{ data: T; meta?: { page: number; limit: number; total: number; pages: number } }> {
  const res = await api.get(url, { params });
  return { data: res.data.data as T, meta: res.data.meta };
}
