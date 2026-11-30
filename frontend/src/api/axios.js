import axios from 'axios';

/** Return a displayable, user-facing message from an Axios/API error. */
export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const payload = error?.response?.data;
  const value = payload && typeof payload === 'object'
    ? (payload.error ?? payload.message)
    : undefined;

  if (typeof value === 'string' && value.trim()) return value.trim();
  if (value && typeof value === 'object'
      && typeof value.message === 'string' && value.message.trim()) {
    return value.message.trim();
  }

  if (!error?.response) return 'Unable to reach the server. Check your connection and try again.';
  if (error.response.status === 404) return 'The authentication service could not be found. Please contact support.';
  return fallback;
}

/**
 * Single API client for the whole app.
 *
 * `VITE_API_BASE_URL` controls where requests go:
 *   - development: "/api" (default) -> Vite dev proxy forwards to the backend
 *     (see vite.config.js / VITE_PROXY_TARGET).
 *   - production:  "/api" when a reverse proxy serves the API on the same
 *     origin, or an absolute URL when it does not.
 * The Vite dev proxy is never used by a production build.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
});

api.interceptors.request.use((config) => {
  // Public pages (e.g. the token-based survey) carry their own credential.
  // Sending a stale staff/customer JWT there would trigger the 401 redirect
  // below and break an otherwise valid survey link.
  const isPublic = Boolean(config.public);
  if (!isPublic) {
    const token = localStorage.getItem('hd_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && !err.config?.public) {
      localStorage.removeItem('hd_token');
      const path = window.location.pathname;
      // A public survey link must work even if this browser still holds a
      // stale staff JWT: AuthContext's /auth/me probe may return 401 here.
      const publicPage = path === '/survey' || path.startsWith('/survey/')
        || path === '/login' || path === '/signup';
      if (!publicPage) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;
