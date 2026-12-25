import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { auth, googleProvider } from "../firebase";
import { ensureUserProfile } from "../utils/cloudSync";

interface FirebaseContextValue {
  authReady: boolean;
  profileReady: boolean;
  user: User | null;
  isBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function formatAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Login Google dibatalkan.";
  }
  if (code === "auth/popup-blocked") {
    return "Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.";
  }
  if (code === "auth/unauthorized-domain") {
    return "Domain situs ini belum terdaftar di Firebase Authentication > Authorized domains.";
  }
  if (code === "auth/network-request-failed") {
    return "Koneksi internet bermasalah. Penyimpanan lokal browser tetap aktif.";
  }
  return "Gagal masuk dengan Google. Coba beberapa saat lagi.";
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const activeUidRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      const nextUid = nextUser?.uid ?? null;
      activeUidRef.current = nextUid;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUid) {
        setProfileReady(false);
        return;
      }

      setProfileReady(false);
      void ensureUserProfile(nextUser)
        .then(() => {
          if (activeUidRef.current === nextUid) {
            setProfileReady(true);
          }
        })
        .catch(() => {
          // Non-blocking: local studio workflow stays usable even if offline
          if (activeUidRef.current === nextUid) {
            setProfileReady(false);
          }
        });
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setIsBusy(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      activeUidRef.current = cred.user.uid;
      await ensureUserProfile(cred.user);
      if (activeUidRef.current === cred.user.uid) {
        setProfileReady(true);
      }
      return cred.user;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return null;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async (): Promise<void> => {
    setIsBusy(true);
    setAuthError(null);
    try {
      activeUidRef.current = null;
      setProfileReady(false);
      await signOut(auth);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setIsBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      profileReady,
      user,
      isBusy,
      authError,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [authReady, profileReady, user, isBusy, authError, signInWithGoogle, signOutUser, clearAuthError],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error("useFirebaseAuth harus digunakan di dalam FirebaseProvider.");
  }
  return ctx;
}
