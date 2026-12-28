import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { apiRequest, getMemorySessionToken, setMemorySessionToken } from '../lib/api.ts';
import { auth, firebaseLogOut, signInWithGoogle } from '../lib/firebase.ts';
import type { Profile } from '../types/equipHub.ts';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  loginWithEmail: (email: string, password: string) => Promise<Profile>;
  registerUser: (input: {
    fullName: string;
    email: string;
    password: string;
    registrationNo: string;
    department: string;
    phone: string;
    role: 'student' | 'lecturer';
  }) => Promise<Profile>;
  loginWithGoogle: () => Promise<Profile>;
  refreshProfile: () => Promise<Profile | null>;
  updateLocalProfile: (updated: Profile) => void;
  logout: () => Promise<void>;
}

function profileFromResponse(data: unknown, fallbackFullName?: string): Profile {
  const profile =
    typeof data === 'object' && data !== null && 'profile' in data
      ? (data as { profile?: unknown }).profile
      : undefined;

  if (typeof profile !== 'object' || profile === null) {
    throw new Error('Your account profile could not be loaded. Please sign in again.');
  }

  const candidate = profile as Partial<Profile>;
  const fullName =
    typeof candidate.fullName === 'string' && candidate.fullName.trim()
      ? candidate.fullName.trim()
      : fallbackFullName?.trim();

  if (!fullName) {
    throw new Error('Your account profile is missing a name. Please update your profile or contact the lab administrator.');
  }

  return { ...candidate, fullName } as Profile;
}

function nameFromEmail(email: string): string {
  return email.trim().split('@')[0] ?? '';
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    try {
      const data = await apiRequest<unknown>('/api/auth/me');
      const firebaseUser = auth.currentUser;
      const fallbackName = firebaseUser?.displayName?.trim() ||
        (firebaseUser?.email ? nameFromEmail(firebaseUser.email) : undefined);
      const loadedProfile = profileFromResponse(data, fallbackName);
      setProfile(loadedProfile);
      return loadedProfile;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (getMemorySessionToken()) {
        await refreshProfile();
      } else if (firebaseUser) {
        setMemorySessionToken(null);
        await refreshProfile();
      } else {
        setProfile((prev) => (prev && !prev.firebaseUid ? prev : null));
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [refreshProfile]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    if (auth.currentUser) {
      await firebaseLogOut();
    }
    const data = await apiRequest<unknown>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    );
    const response = data as { token?: unknown };
    if (typeof response?.token !== 'string' || !response.token) {
      throw new Error('Sign-in response did not include a valid session. Please try again.');
    }
    const loadedProfile = profileFromResponse(data, nameFromEmail(email));
    setMemorySessionToken(response.token);
    setProfile(loadedProfile);
    return loadedProfile;
  }, []);

  const registerUser = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      registrationNo: string;
      department: string;
      phone: string;
      role: 'student' | 'lecturer';
    }) => {
      if (auth.currentUser) {
        await firebaseLogOut();
      }
      const data = await apiRequest<unknown>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
        false,
      );
      const response = data as { token?: unknown };
      if (typeof response?.token !== 'string' || !response.token) {
        throw new Error('Registration response did not include a valid session. Please try again.');
      }
      const loadedProfile = profileFromResponse(data, input.fullName);
      setMemorySessionToken(response.token);
      setProfile(loadedProfile);
      return loadedProfile;
    },
    [],
  );

  const loginWithGoogle = useCallback(async () => {
    setMemorySessionToken(null);
    const desktop = (window as Window & { equipHubDesktop?: { googleSignIn: () => Promise<{ token: string }> } }).equipHubDesktop;
    if (desktop) {
      const { token } = await desktop.googleSignIn();
      setMemorySessionToken(token);
    } else {
      await signInWithGoogle();
    }
    const data = await apiRequest<unknown>('/api/auth/me');
    const firebaseUser = auth.currentUser;
    const fallbackName = firebaseUser?.displayName?.trim() ||
      (firebaseUser?.email ? nameFromEmail(firebaseUser.email) : undefined);
    const loadedProfile = profileFromResponse(data, fallbackName);
    setProfile(loadedProfile);
    return loadedProfile;
  }, []);

  const updateLocalProfile = useCallback((updated: Profile) => {
    const loadedProfile = profileFromResponse({ profile: updated }, auth.currentUser?.displayName ?? undefined);
    setProfile(loadedProfile);
  }, []);

  const logout = useCallback(async () => {
    setMemorySessionToken(null);
    setProfile(null);
    if (auth.currentUser) {
      await firebaseLogOut();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        loginWithEmail,
        registerUser,
        loginWithGoogle,
        refreshProfile,
        updateLocalProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
