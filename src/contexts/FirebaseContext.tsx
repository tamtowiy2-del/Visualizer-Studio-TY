import {
  browserPopupRedirectResolver,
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
import { formatCloudProfileError, parseGoogleAuthError } from "../utils/firebaseErrors";

interface FirebaseContextValue {
  authReady: boolean;
  profileReady: boolean;
  user: User | null;
  isBusy: boolean;
  authError: string | null;
  profileError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  retryProfileSync: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function getCurrentHostname(): string {
  return typeof window !== "undefined" ? window.location.hostname : "";
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const activeUidRef = useRef<string | null>(null);
  const readyUidRef = useRef<string | null>(null);

  const syncUserProfile = useCallback(async (targetUser: User): Promise<boolean> => {
    const uid = targetUser.uid;
    activeUidRef.current = uid;
    setProfileError(null);
    try {
      await ensureUserProfile(targetUser);
      if (activeUidRef.current === uid) {
        readyUidRef.current = uid;
        setProfileReady(true);
        setProfileError(null);
      }
      return true;
    } catch (err) {
      console.error("[FirebaseProfile]", err);
      if (activeUidRef.current === uid) {
        readyUidRef.current = null;
        setProfileReady(false);
        setProfileError(formatCloudProfileError(err));
      }
      return false;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      const nextUid = nextUser?.uid ?? null;
      activeUidRef.current = nextUid;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUid) {
        readyUidRef.current = null;
        setProfileReady(false);
        setProfileError(null);
        return;
      }

      // Skip re-sync if the same UID is already marked ready
      if (readyUidRef.current === nextUid) {
        setProfileReady(true);
        return;
      }

      setProfileReady(false);
      void syncUserProfile(nextUser);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setIsBusy(true);
    setAuthError(null);
    setProfileError(null);

    let signedInUser: User;
    try {
      const cred = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      signedInUser = cred.user;
    } catch (err) {
      const parsed = parseGoogleAuthError(err, getCurrentHostname());
      console.error("[FirebaseAuth]", parsed.code, parsed.message, err);
      setAuthError(parsed.friendlyMessage);
      setIsBusy(false);
      return null;
    }

    // Google Sign-In succeeded — keep the user signed in even if Firestore profile sync fails
    activeUidRef.current = signedInUser.uid;
    setUser(signedInUser);
    setAuthReady(true);
    setAuthError(null);

    try {
      await syncUserProfile(signedInUser);
      return signedInUser;
    } finally {
      setIsBusy(false);
    }
  }, [syncUserProfile]);

  const retryProfileSync = useCallback(async (): Promise<void> => {
    const current = auth.currentUser ?? user;
    if (!current) return;
    setIsBusy(true);
    try {
      await syncUserProfile(current);
    } finally {
      setIsBusy(false);
    }
  }, [syncUserProfile, user]);

  const signOutUser = useCallback(async (): Promise<void> => {
    setIsBusy(true);
    setAuthError(null);
    setProfileError(null);
    try {
      activeUidRef.current = null;
      readyUidRef.current = null;
      setProfileReady(false);
      await signOut(auth);
    } catch (err) {
      const parsed = parseGoogleAuthError(err, getCurrentHostname());
      console.error("[FirebaseAuth:signOut]", parsed.code, parsed.message, err);
      setAuthError(parsed.friendlyMessage);
    } finally {
      setIsBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setProfileError(null);
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      profileReady,
      user,
      isBusy,
      authError,
      profileError,
      signInWithGoogle,
      signOutUser,
      retryProfileSync,
      clearAuthError,
    }),
    [
      authReady,
      profileReady,
      user,
      isBusy,
      authError,
      profileError,
      signInWithGoogle,
      signOutUser,
      retryProfileSync,
      clearAuthError,
    ],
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
