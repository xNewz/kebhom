"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import {
  auth,
  db,
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  resetPasswordByEmail,
  logOut,
} from "@/lib/firebase";
import { isAdminUid } from "@/lib/owner";

export type UserApprovalStatus = "pending" | "approved" | "rejected";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  approvalStatus: UserApprovalStatus | null;
  isAdmin: boolean;
  isApproved: boolean;
  login: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [approvalStatus, setApprovalStatus] = useState<UserApprovalStatus | null>(null);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubscribe = auth.onAuthStateChanged((currentUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      setUser(currentUser);
      if (!currentUser) {
        setApprovalStatus(null);
        setLoading(false);
        return;
      }

      if (isAdminUid(currentUser.uid)) {
        setApprovalStatus("approved");
        setLoading(false);
        // Ensure admin profile document exists for listing/auditing
        void setDoc(
          doc(db, "users", currentUser.uid),
          {
            uid: currentUser.uid,
            email: currentUser.email || "",
            displayName: currentUser.displayName || "Admin",
            photoURL: currentUser.photoURL || "",
            status: "approved",
            role: "admin",
            updatedAt: Date.now(),
          },
          { merge: true }
        ).catch(() => {});
        return;
      }

      setLoading(true);
      const userRef = doc(db, "users", currentUser.uid);
      unsubProfile = onSnapshot(
        userRef,
        async (snap) => {
          if (!snap.exists()) {
            const now = Date.now();
            try {
              await setDoc(userRef, {
                uid: currentUser.uid,
                email: currentUser.email || "",
                displayName: currentUser.displayName || currentUser.email?.split("@")[0] || "ผู้ใช้ใหม่",
                photoURL: currentUser.photoURL || "",
                status: "pending",
                role: "user",
                createdAt: now,
                updatedAt: now,
              });
              setApprovalStatus("pending");
            } catch (err) {
              console.error("Failed to create pending user profile:", err);
              setApprovalStatus("pending");
            } finally {
              setLoading(false);
            }
            return;
          }

          const rawStatus = snap.data()?.status;
          const nextStatus: UserApprovalStatus =
            rawStatus === "approved" || rawStatus === "rejected" ? rawStatus : "pending";
          setApprovalStatus(nextStatus);
          setLoading(false);
        },
        (error) => {
          console.error("User approval status listener error:", error);
          setApprovalStatus("pending");
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribe();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const login = async () => {
    await signInWithGoogle();
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmail(email, password);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const newUser = await signUpWithEmail(email, password, displayName);
    const now = Date.now();
    await setDoc(
      doc(db, "users", newUser.uid),
      {
        uid: newUser.uid,
        email: newUser.email || email.trim(),
        displayName: displayName.trim() || newUser.email?.split("@")[0] || "ผู้ใช้ใหม่",
        photoURL: newUser.photoURL || "",
        status: "pending",
        role: "user",
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
  };

  const sendResetEmail = async (email: string) => {
    await resetPasswordByEmail(email);
  };

  const logout = async () => {
    await logOut();
  };

  const isAdmin = isAdminUid(user?.uid);
  const isApproved = isAdmin || approvalStatus === "approved";

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        approvalStatus,
        isAdmin,
        isApproved,
        login,
        loginWithEmail,
        registerWithEmail,
        sendResetEmail,
        logout,
      }}
    >
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
