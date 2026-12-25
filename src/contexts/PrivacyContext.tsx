"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  type AppLockConfig,
  LOCKOUT_SECONDS,
  MAX_PIN_ATTEMPTS,
  appLockStorageKey,
  createPinLockFields,
  isPlatformBiometricsAvailable,
  parseAppLockConfig,
  registerPlatformBiometricCredential,
  shouldAutoLock,
  verifyPinAgainstConfig,
  verifyPlatformBiometricCredential,
} from "@/lib/appLock";

interface PrivacyContextValue {
  hideBalance: boolean;
  setHideBalance: (value: boolean) => void;
  toggleHideBalance: () => void;
  lockConfig: AppLockConfig | null;
  isLockEnabled: boolean;
  isLocked: boolean;
  biometricsAvailable: boolean;
  failedAttempts: number;
  lockoutRemainingSec: number;
  lockNow: () => void;
  setupPin: (pin: string) => Promise<void>;
  disableLock: () => void;
  verifyPin: (pin: string) => Promise<boolean>;
  enableBiometrics: () => Promise<void>;
  disableBiometrics: () => void;
  unlockWithBiometrics: () => Promise<boolean>;
  setAutoLockMinutes: (minutes: number) => void;
}

const sessionUnlockKey = (uid: string) => `kebhom:unlocked:${uid}`;

const markSessionUnlocked = (uid: string | undefined, unlocked: boolean) => {
  if (!uid || typeof window === "undefined") return;
  try {
    if (unlocked) {
      window.sessionStorage.setItem(sessionUnlockKey(uid), "1");
    } else {
      window.sessionStorage.removeItem(sessionUnlockKey(uid));
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
};

const isSessionUnlocked = (uid: string): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(sessionUnlockKey(uid)) === "1";
  } catch {
    return false;
  }
};

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [hideBalance, setHideBalanceState] = useState(false);
  const [lockConfig, setLockConfig] = useState<AppLockConfig | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [lockoutRemainingSec, setLockoutRemainingSec] = useState(0);
  const hiddenAtRef = useRef<number | null>(null);

  // Sync hideBalance from localStorage and apply root data attribute
  useEffect(() => {
    const saved = localStorage.getItem("hideBalance");
    if (saved === "true") {
      setHideBalanceState(true);
    }
  }, []);

  useEffect(() => {
    if (hideBalance) {
      document.documentElement.setAttribute("data-privacy", "masked");
    } else {
      document.documentElement.removeAttribute("data-privacy");
    }
  }, [hideBalance]);

  const setHideBalance = useCallback((value: boolean) => {
    setHideBalanceState(value);
    localStorage.setItem("hideBalance", value ? "true" : "false");
  }, []);

  const toggleHideBalance = useCallback(() => {
    setHideBalanceState((prev) => {
      const next = !prev;
      localStorage.setItem("hideBalance", next ? "true" : "false");
      return next;
    });
  }, []);

  // Check WebAuthn platform biometrics capability once
  useEffect(() => {
    let active = true;
    isPlatformBiometricsAvailable().then((ok) => {
      if (active) setBiometricsAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load lock config per user and lock on fresh load when enabled
  useEffect(() => {
    if (!user?.uid) {
      setLockConfig(null);
      setIsLocked(false);
      setFailedAttempts(0);
      setLockoutUntil(null);
      return;
    }
    const parsed = parseAppLockConfig(localStorage.getItem(appLockStorageKey(user.uid)));
    setLockConfig(parsed);
    setIsLocked(Boolean(parsed?.pinEnabled && !isSessionUnlocked(user.uid)));
    setFailedAttempts(0);
    setLockoutUntil(null);
  }, [user?.uid]);

  // Auto-lock when tab/app returns from background
  useEffect(() => {
    if (!lockConfig?.pinEnabled) return;

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === "visible") {
        if (shouldAutoLock(hiddenAtRef.current, Date.now(), lockConfig.autoLockMinutes)) {
          markSessionUnlocked(user?.uid, false);
          setIsLocked(true);
        }
        hiddenAtRef.current = null;
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [lockConfig, user?.uid]);

  // Lockout countdown ticker
  useEffect(() => {
    if (!lockoutUntil) {
      setLockoutRemainingSec(0);
      return;
    }
    const update = () => {
      const diff = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (diff <= 0) {
        setLockoutUntil(null);
        setLockoutRemainingSec(0);
        setFailedAttempts(0);
      } else {
        setLockoutRemainingSec(diff);
      }
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [lockoutUntil]);

  const persistConfig = useCallback(
    (next: AppLockConfig | null) => {
      setLockConfig(next);
      if (!user?.uid) return;
      const key = appLockStorageKey(user.uid);
      if (next) {
        localStorage.setItem(key, JSON.stringify(next));
      } else {
        localStorage.removeItem(key);
      }
    },
    [user?.uid]
  );

  const lockNow = useCallback(() => {
    if (lockConfig?.pinEnabled) {
      markSessionUnlocked(user?.uid, false);
      setIsLocked(true);
    }
  }, [lockConfig?.pinEnabled, user?.uid]);

  const setupPin = useCallback(
    async (pin: string) => {
      const fields = await createPinLockFields(pin);
      const next: AppLockConfig = {
        pinEnabled: true,
        ...fields,
        biometricsEnabled: lockConfig?.biometricsEnabled ?? false,
        webauthnCredentialId: lockConfig?.webauthnCredentialId,
        autoLockMinutes: lockConfig?.autoLockMinutes ?? 5,
        updatedAt: Date.now(),
      };
      persistConfig(next);
      markSessionUnlocked(user?.uid, true);
      setIsLocked(false);
      setFailedAttempts(0);
      setLockoutUntil(null);
    },
    [lockConfig, persistConfig, user?.uid]
  );

  const disableLock = useCallback(() => {
    persistConfig(null);
    markSessionUnlocked(user?.uid, false);
    setIsLocked(false);
    setFailedAttempts(0);
    setLockoutUntil(null);
  }, [persistConfig, user?.uid]);

  const verifyPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!lockConfig?.pinEnabled) return true;
      if (lockoutUntil && Date.now() < lockoutUntil) return false;

      const ok = await verifyPinAgainstConfig(pin, lockConfig);
      if (ok) {
        markSessionUnlocked(user?.uid, true);
        setIsLocked(false);
        setFailedAttempts(0);
        setLockoutUntil(null);
        return true;
      }

      setFailedAttempts((prev) => {
        const next = prev + 1;
        if (next >= MAX_PIN_ATTEMPTS) {
          setLockoutUntil(Date.now() + LOCKOUT_SECONDS * 1000);
        }
        return next;
      });
      return false;
    },
    [lockConfig, lockoutUntil, user?.uid]
  );

  const enableBiometrics = useCallback(async () => {
    if (!user?.uid || !lockConfig?.pinEnabled) {
      throw new Error("กรุณาตั้งรหัส PIN ก่อนเปิดใช้งาน Face ID / Touch ID");
    }
    const credentialId = await registerPlatformBiometricCredential({
      userId: user.uid,
      userName: user.email || user.uid,
      displayName: user.displayName || "ผู้ใช้ Kebhom",
    });
    persistConfig({
      ...lockConfig,
      biometricsEnabled: true,
      webauthnCredentialId: credentialId,
      updatedAt: Date.now(),
    });
  }, [user, lockConfig, persistConfig]);

  const disableBiometrics = useCallback(() => {
    if (!lockConfig) return;
    persistConfig({
      ...lockConfig,
      biometricsEnabled: false,
      webauthnCredentialId: undefined,
      updatedAt: Date.now(),
    });
  }, [lockConfig, persistConfig]);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (!lockConfig?.biometricsEnabled || !lockConfig.webauthnCredentialId) return false;
    try {
      const ok = await verifyPlatformBiometricCredential(lockConfig.webauthnCredentialId);
      if (ok) {
        markSessionUnlocked(user?.uid, true);
        setIsLocked(false);
        setFailedAttempts(0);
        setLockoutUntil(null);
      }
      return ok;
    } catch {
      return false;
    }
  }, [lockConfig, user?.uid]);

  const setAutoLockMinutes = useCallback(
    (minutes: number) => {
      if (!lockConfig) return;
      persistConfig({
        ...lockConfig,
        autoLockMinutes: minutes,
        updatedAt: Date.now(),
      });
    },
    [lockConfig, persistConfig]
  );

  const value = useMemo<PrivacyContextValue>(
    () => ({
      hideBalance,
      setHideBalance,
      toggleHideBalance,
      lockConfig,
      isLockEnabled: Boolean(lockConfig?.pinEnabled),
      isLocked,
      biometricsAvailable,
      failedAttempts,
      lockoutRemainingSec,
      lockNow,
      setupPin,
      disableLock,
      verifyPin,
      enableBiometrics,
      disableBiometrics,
      unlockWithBiometrics,
      setAutoLockMinutes,
    }),
    [
      hideBalance,
      setHideBalance,
      toggleHideBalance,
      lockConfig,
      isLocked,
      biometricsAvailable,
      failedAttempts,
      lockoutRemainingSec,
      lockNow,
      setupPin,
      disableLock,
      verifyPin,
      enableBiometrics,
      disableBiometrics,
      unlockWithBiometrics,
      setAutoLockMinutes,
    ]
  );

  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>;
}

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) {
    throw new Error("usePrivacy must be used within PrivacyProvider");
  }
  return ctx;
}
