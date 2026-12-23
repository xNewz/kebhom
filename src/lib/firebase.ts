import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from "firebase/auth";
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

export function mapAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  switch (code) {
    case "auth/invalid-email":
      return "รูปแบบอีเมลไม่ถูกต้อง";
    case "auth/user-disabled":
      return "บัญชีนี้ถูกระงับการใช้งาน";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
    case "auth/email-already-in-use":
      return "อีเมลนี้ถูกสมัครใช้งานแล้ว";
    case "auth/weak-password":
      return "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร";
    case "auth/too-many-requests":
      return "พยายามบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
    case "auth/popup-closed-by-user":
      return "ปิดหน้าต่างเข้าสู่ระบบก่อนดำเนินการเสร็จสิ้น";
    case "auth/network-request-failed":
      return "เชื่อมต่อเครือข่ายไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
    default:
      return (error as { message?: string })?.message || "ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง";
  }
}

// Google Sign-In (open to all accounts; access requires admin approval)
export const signInWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Error signing in with Google", error);
    throw error;
  }
};

export const signInWithEmail = async (email: string, password: string) => {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
};

export const signUpWithEmail = async (email: string, password: string, displayName: string) => {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim();
  if (cleanName) {
    await updateProfile(result.user, { displayName: cleanName });
  }
  return result.user;
};

export const resetPasswordByEmail = async (email: string) => {
  await sendPasswordResetEmail(auth, email.trim());
};

export const logOut = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out", error);
    throw error;
  }
};
