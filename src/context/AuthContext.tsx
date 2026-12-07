"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import {
  getDemoCurrentUid,
  readDemoDb,
  setDemoCurrentUid,
  subscribeDemoDb,
  switchDemoRole,
  writeDemoDb,
} from "@/lib/demo-store";
import { resolveAuthIdentifier } from "@/lib/auth-identifier";
import { getFirebaseServices, isFirebaseConfigured } from "@/lib/firebase";
import type { AppUser, UserRole } from "@/types/pcb";

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  isDemoMode: boolean;
  demoUsers: AppUser[];
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string, phone?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  switchDemoUser: (uid: string) => void;
  switchDemoRoleQuick: (role: UserRole) => void;
  completeFirstLoginPasswordChange: (
    newPassword: string | null,
    dateOfBirth?: string
  ) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const AVATAR_COLORS = ["#0f766e", "#2563eb", "#7c3aed", "#d97706", "#059669"];

function pickColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) {
    sum += seed.charCodeAt(i);
  }
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isDemoMode = !isFirebaseConfigured();
  const [user, setUser] = useState<AppUser | null>(null);
  const [demoUsers, setDemoUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const isSigningUpRef = useRef(false);

  useEffect(() => {
    const fb = getFirebaseServices();
    if (!fb) {
      const syncDemo = () => {
        const db = readDemoDb();
        setDemoUsers(db.users);
        const activeUid = getDemoCurrentUid();
        const active = db.users.find((u) => u.uid === activeUid) || db.users[0] || null;
        setUser(active);
        setLoading(false);
      };
      syncDemo();
      return subscribeDemoDb(syncDemo);
    }

    let unsubProfile: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(fb.auth, async (fbUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const userRef = doc(fb.db, "users", fbUser.uid);
        if (!isSigningUpRef.current) {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await firebaseSignOut(fb.auth);
            setUser(null);
            setLoading(false);
            return;
          }
        }

        unsubProfile = onSnapshot(
          userRef,
          (profileSnap) => {
            if (profileSnap.exists()) {
              setUser(profileSnap.data() as AppUser);
            }
            setLoading(false);
          },
          () => {
            setLoading(false);
          }
        );
      } catch {
        setLoading(false);
      }
    });

    return () => {
      if (unsubProfile) unsubProfile();
      unsubAuth();
    };
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const { authEmail, username } = resolveAuthIdentifier(email);
    const fb = getFirebaseServices();
    if (!fb) {
      const db = readDemoDb();
      const match = db.users.find(
        (u) =>
          u.email.toLowerCase() === authEmail ||
          (username && u.username?.toLowerCase() === username)
      );
      if (!match) {
        throw new Error(
          "No demo account with that email or username. Use one of the Demo Role buttons below."
        );
      }
      setDemoCurrentUid(match.uid);
      return;
    }
    try {
      await signInWithEmailAndPassword(fb.auth, authEmail, password);
    } catch (err) {
      const code =
        typeof err === "object" && err && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (
        code === "auth/invalid-credential" ||
        code === "auth/wrong-password" ||
        code === "auth/user-not-found"
      ) {
        throw new Error(
          "Invalid email/username or password. If you created this account with Google, click 'Continue with Google' below, or use 'Forgot password?' to set/reset your password."
        );
      }
      throw err;
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string, phone?: string) => {
      const fb = getFirebaseServices();
      if (!fb) {
        const uid = `demo-client-${Date.now().toString(36)}`;
        const newUser: AppUser = {
          uid,
          name: name.trim(),
          email: email.trim(),
          role: "client",
          phone: phone?.trim() || "",
          avatarColor: pickColor(email),
          createdAt: Date.now(),
        };
        writeDemoDb((db) => ({
          ...db,
          users: [...db.users, newUser],
        }));
        setDemoCurrentUid(uid);
        return;
      }

      isSigningUpRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(fb.auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });

        const userRef = doc(fb.db, "users", cred.user.uid);
        const profile: AppUser = {
          uid: cred.user.uid,
          name: name.trim(),
          email: email.trim(),
          role: "client",
          ...(phone?.trim() ? { phone: phone.trim() } : {}),
          avatarColor: pickColor(cred.user.uid),
          createdAt: Date.now(),
        };
        await setDoc(userRef, profile);
        setUser(profile);
      } finally {
        isSigningUpRef.current = false;
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    const fb = getFirebaseServices();
    if (!fb) {
      switchDemoRole("client");
      return;
    }
    const provider = new GoogleAuthProvider();
    await signInWithPopup(fb.auth, provider);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const fb = getFirebaseServices();
    if (!fb) return;
    await sendPasswordResetEmail(fb.auth, email.trim());
  }, []);

  const signOut = useCallback(async () => {
    const fb = getFirebaseServices();
    if (!fb) {
      setDemoCurrentUid("demo-client-1");
      return;
    }
    // Clear React user first and let React run all useEffect cleanups before revoking auth token
    setUser(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await firebaseSignOut(fb.auth);
  }, []);

  const switchDemoUser = useCallback((uid: string) => {
    setDemoCurrentUid(uid);
  }, []);

  const switchDemoRoleQuick = useCallback((role: UserRole) => {
    switchDemoRole(role);
  }, []);

  const completeFirstLoginPasswordChange = useCallback(
    async (newPassword: string | null, dateOfBirth?: string) => {
      const dobValue = dateOfBirth?.trim() || undefined;
      const fb = getFirebaseServices();
      if (!fb) {
        if (user) {
          writeDemoDb((db) => ({
            ...db,
            users: db.users.map((u) =>
              u.uid === user.uid
                ? {
                    ...u,
                    mustChangePassword: false,
                    ...(dobValue ? { dateOfBirth: dobValue } : {}),
                  }
                : u
            ),
          }));
        }
        return;
      }

      const currentFbUser = fb.auth.currentUser;
      if (!currentFbUser) {
        throw new Error("Please sign in again before updating your profile.");
      }
      if (newPassword) {
        await updatePassword(currentFbUser, newPassword);
      }
      await updateDoc(doc(fb.db, "users", currentFbUser.uid), {
        mustChangePassword: false,
        ...(dobValue ? { dateOfBirth: dobValue } : {}),
        updatedAt: Date.now(),
      });
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        demoUsers,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        signOut,
        switchDemoUser,
        switchDemoRoleQuick,
        completeFirstLoginPasswordChange,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

