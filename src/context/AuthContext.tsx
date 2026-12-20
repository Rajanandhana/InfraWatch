import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, logOut } from '../lib/firebase.ts';
import { apiFetch, setApiPreviewRole } from '../utils/api.ts';
import type { Department, UserProfile, UserRole } from '../types/infrawatch.ts';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  actualRole: UserRole | null;
  department: Department | null;
  unreadCount: number;
  loading: boolean;
  error: string | null;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  refreshProfile: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [actualRole, setActualRole] = useState<UserRole | null>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewRole, setPreviewRoleState] = useState<UserRole | null>(null);

  const loadBackendProfile = useCallback(async () => {
    try {
      setError(null);
      const data = await apiFetch<{
        user: UserProfile;
        actualRole: UserRole;
        department: Department | null;
        unreadCount: number;
      }>('/api/auth/me');
      setProfile(data.user);
      setActualRole(data.actualRole);
      setDepartment(data.department);
      setUnreadCount(data.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile');
      setProfile(null);
    }
  }, []);

  const setPreviewRole = useCallback(
    (role: UserRole | null) => {
      setApiPreviewRole(role);
      setPreviewRoleState(role);
      if (auth.currentUser) {
        loadBackendProfile();
      }
    },
    [loadBackendProfile],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setProfile(null);
        setActualRole(null);
        setDepartment(null);
        setUnreadCount(0);
        setPreviewRoleState(null);
        setApiPreviewRole(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      await loadBackendProfile();
      setLoading(false);
    });
    return () => unsub();
  }, [loadBackendProfile]);

  const signOutUser = useCallback(async () => {
    setApiPreviewRole(null);
    setPreviewRoleState(null);
    await logOut();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        actualRole,
        department,
        unreadCount,
        loading,
        error,
        previewRole,
        setPreviewRole,
        refreshProfile: loadBackendProfile,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
