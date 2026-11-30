import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi, profileApi } from '../api/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const avatarUrlRef = useRef(null);

  const clearAvatar = useCallback(() => {
    if (avatarUrlRef.current) {
      URL.revokeObjectURL(avatarUrlRef.current);
      avatarUrlRef.current = null;
    }
    setAvatarUrl(null);
  }, []);

  /**
   * The photo endpoint requires the bearer token, so it is fetched with axios
   * and exposed to <img> through an object URL. No token ends up in a URL.
   */
  const refreshAvatar = useCallback(async () => {
    try {
      const response = await profileApi.getPhoto();
      const nextUrl = URL.createObjectURL(response.data);
      if (avatarUrlRef.current) URL.revokeObjectURL(avatarUrlRef.current);
      avatarUrlRef.current = nextUrl;
      setAvatarUrl(nextUrl);
    } catch {
      // A missing photo (404) is the normal initial state. Never let it break
      // authentication or navigation.
      clearAvatar();
    }
  }, [clearAvatar]);

  const refreshUser = useCallback(async () => {
    const response = await authApi.me();
    setUser(response.data);
    return response.data;
  }, []);

  const applyToken = useCallback((token) => {
    if (token) localStorage.setItem('hd_token', token);
  }, []);

  const updateUser = useCallback((patch) => {
    setUser((current) => {
      if (!current) return current;
      const next = typeof patch === 'function' ? patch(current) : patch;
      return { ...current, ...next };
    });
  }, []);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('hd_token');
    if (!token) {
      setLoading(false);
      return () => { active = false; };
    }

    (async () => {
      try {
        const response = await authApi.me();
        if (!active) return;
        setUser(response.data);
        await refreshAvatar();
      } catch {
        localStorage.removeItem('hd_token');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [refreshAvatar]);

  // Release the object URL when the provider unmounts.
  useEffect(() => () => {
    if (avatarUrlRef.current) URL.revokeObjectURL(avatarUrlRef.current);
  }, []);

  async function login(email, password) {
    const response = await authApi.login({ email, password });
    applyToken(response.data.token);
    setUser(response.data.user);
    try {
      await refreshUser();
      await refreshAvatar();
    } catch {
      // The login itself succeeded; richer profile data can load later.
    }
    return response.data.user;
  }

  async function signup(full_name, email, password) {
    const response = await authApi.signup({ full_name, email, password });
    applyToken(response.data.token);
    setUser(response.data.user);
    try {
      await refreshUser();
      await refreshAvatar();
    } catch {
      // Same as login: keep the session even if the follow-up call fails.
    }
    return response.data.user;
  }

  function logout() {
    clearAvatar();
    localStorage.removeItem('hd_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      avatarUrl,
      login,
      signup,
      logout,
      refreshUser,
      refreshAvatar,
      updateUser,
      applyToken,
    }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
