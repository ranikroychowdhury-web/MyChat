import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  fetchOrCreateProfileAndSettings,
  updateProfileInDb,
  updateSettingsInDb,
} from '../services/profileService';
import { hydratePreferencesFromUserMetadata } from '../utils/userPreferences';
import type { UserProfile, UserSettings } from '../types';

interface AuthContextValue {
  isConfigured: boolean;
  loading: boolean;
  session: Session | null;
  authUser: User | null;
  profile: UserProfile | null;
  settings: UserSettings | null;
  isRecoveryMode: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  completePasswordRecovery: (newPassword: string) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserRecords = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setSettings(null);
      return;
    }
    try {
      setAuthError(null);
      hydratePreferencesFromUserMetadata(user.user_metadata);
      const data = await fetchOrCreateProfileAndSettings(user);
      setProfile(data.profile);
      setSettings(data.settings);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Failed to load your profile from Supabase. Make sure Stage 2 SQL migration ran.'
      );
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setAuthError(error.message);
        }
        setSession(data.session);
        await loadUserRecords(data.session?.user ?? null);
        if (mounted) setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setAuthError(err instanceof Error ? err.message : 'Unable to reach Supabase.');
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setIsRecoveryMode(false);
      }
      setSession(nextSession);
      await loadUserRecords(nextSession?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserRecords]);

  const signIn = async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase environment variables are not configured.');
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  };

  const signUp = async ({
    email,
    password,
    username,
    displayName,
  }: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }) => {
    if (!supabase) throw new Error('Supabase environment variables are not configured.');
    setAuthError(null);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          username: username.trim().toLowerCase(),
          display_name: displayName.trim(),
        },
      },
    });
    if (error) throw new Error(error.message);
    return { needsEmailConfirmation: !data.session };
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setSession(null);
    setProfile(null);
    setSettings(null);
  };

  const sendPasswordReset = async (email: string) => {
    if (!supabase) throw new Error('Supabase environment variables are not configured.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) throw new Error(error.message);
  };

  const completePasswordRecovery = async (newPassword: string) => {
    if (!supabase) throw new Error('Supabase environment variables are not configured.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    setIsRecoveryMode(false);
  };

  const updateProfile = async (patch: Partial<UserProfile>) => {
    if (!session?.user || !profile) return;
    const previous = profile;
    const optimistic: UserProfile = {
      ...profile,
      ...patch,
      avatarInitials:
        patch.displayName !== undefined
          ? patch.displayName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2) || 'MC'
          : profile.avatarInitials,
    };
    setProfile(optimistic);
    try {
      await updateProfileInDb(session.user.id, patch);
    } catch (err) {
      setProfile(previous);
      throw err;
    }
  };

  const updateSettings = async (patch: Partial<UserSettings>) => {
    if (!session?.user || !settings) return;
    const previous = settings;
    setSettings({ ...settings, ...patch });
    try {
      await updateSettingsInDb(session.user.id, patch);
    } catch (err) {
      setSettings(previous);
      throw err;
    }
  };

  const refreshProfile = async () => {
    await loadUserRecords(session?.user ?? null);
  };

  return (
    <AuthContext.Provider
      value={{
        isConfigured: isSupabaseConfigured,
        loading,
        session,
        authUser: session?.user ?? null,
        profile,
        settings,
        isRecoveryMode,
        authError,
        signIn,
        signUp,
        signOut,
        sendPasswordReset,
        completePasswordRecovery,
        updateProfile,
        updateSettings,
        refreshProfile,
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
