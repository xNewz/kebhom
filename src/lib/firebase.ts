import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

// TODO: Replace with your actual Firebase config
// You can get this from the Firebase Console -> Project Settings -> General -> Your apps
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "YOUR_API_KEY",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "YOUR_AUTH_DOMAIN",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "YOUR_PROJECT_ID",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "YOUR_STORAGE_BUCKET",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "YOUR_MESSAGING_SENDER_ID",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "YOUR_APP_ID"
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export let offlineEnabled = false;
function database() {
  if (typeof window !== "undefined") {
    const wantsOffline = (() => {
      try {
        return localStorage.getItem("offlineCache") === "enabled";
      } catch {
        return false;
      }
    })();

    try {
      const instance = initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
        ...(wantsOffline
          ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }
          : {}),
      });
      if (wantsOffline) offlineEnabled = true;
      return instance;
    } catch {
      try {
        return initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
      } catch {
        return getFirestore(app);
      }
    }
  }
  return getFirestore(app);
}
export const db = database();
export const googleProvider = new GoogleAuthProvider();

// Allowed Email (Restrict to only one user)
export const ALLOWED_EMAIL = process.env.NEXT_PUBLIC_ALLOWED_EMAIL || "YOUR_EMAIL@gmail.com";

export const signInWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    if (result.user.email !== ALLOWED_EMAIL) {
      await signOut(auth);
      throw new Error("Unauthorized Email Address.");
    }
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google", error);
    throw error;
  }
};

export const logOut = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out", error);
    throw error;
  }
};
