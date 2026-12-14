import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { apiRequest, setMemorySessionToken } from '../lib/api.ts';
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

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    try {
      const data = await apiRequest<{ profile: Profile }>('/api/auth/me');
      setProfile(data.profile);
      return data.profile;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (firebaseUser) {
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
    const data = await apiRequest<{ token: string; profile: Profile }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    );
    setMemorySessionToken(data.token);
    setProfile(data.profile);
    return data.profile;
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
      const data = await apiRequest<{ token: string; profile: Profile }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
        false,
      );
      setMemorySessionToken(data.token);
      setProfile(data.profile);
      return data.profile;
    },
    [],
  );

  const loginWithGoogle = useCallback(async () => {
    setMemorySessionToken(null);
    await signInWithGoogle();
    const data = await apiRequest<{ profile: Profile }>('/api/auth/me');
    setProfile(data.profile);
    return data.profile;
  }, []);

  const updateLocalProfile = useCallback((updated: Profile) => {
    setProfile(updated);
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
