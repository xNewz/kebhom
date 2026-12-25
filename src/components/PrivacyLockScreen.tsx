"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Delete, Fingerprint, Lock, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePrivacy } from "@/contexts/PrivacyContext";
import { MAX_PIN_ATTEMPTS } from "@/lib/appLock";
import { Button } from "@/components/ui/button";

export function PrivacyLockScreen() {
  const { user, logout } = useAuth();
  const {
    lockConfig,
    isLocked,
    biometricsAvailable,
    failedAttempts,
    lockoutRemainingSec,
    verifyPin,
    unlockWithBiometrics,
  } = usePrivacy();

  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [checking, setChecking] = useState(false);

  const pinLength = lockConfig?.pinLength ?? 4;
  const canUseBiometrics = Boolean(
    lockConfig?.biometricsEnabled && lockConfig.webauthnCredentialId && biometricsAvailable
  );
  const isLockedOut = lockoutRemainingSec > 0;

  // Reset PIN input and move focus off background buttons whenever lock state changes
  useEffect(() => {
    setPin("");
    setErrorMsg("");
    setChecking(false);
    if (isLocked && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [isLocked]);

  const submitPin = useCallback(
    async (candidate: string) => {
      if (checking || isLockedOut) return;
      setChecking(true);
      setErrorMsg("");
      const ok = await verifyPin(candidate);
      setChecking(false);
      setPin("");
      if (!ok) {
        setErrorMsg("รหัส PIN ไม่ถูกต้อง");
      }
    },
    [checking, isLockedOut, verifyPin]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (checking || isLockedOut) return;
      setErrorMsg("");
      setPin((prev) => {
        if (prev.length >= pinLength) return prev;
        const next = prev + digit;
        if (next.length === pinLength) {
          void submitPin(next);
        }
        return next;
      });
    },
    [checking, isLockedOut, pinLength, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (checking || isLockedOut) return;
    setErrorMsg("");
    setPin((prev) => prev.slice(0, -1));
  }, [checking, isLockedOut]);

  // Keyboard support for desktop users
  useEffect(() => {
    if (!isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key >= "0" && e.key <= "9") {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLocked, handleDigit, handleBackspace]);

  const handleBiometricUnlock = async () => {
    setErrorMsg("");
    const ok = await unlockWithBiometrics();
    if (ok) {
      setPin("");
    } else {
      setErrorMsg("ไม่สามารถยืนยัน Face ID / Touch ID ได้ กรุณาใช้รหัส PIN");
    }
  };

  if (!isLocked || !lockConfig?.pinEnabled) return null;

  return (
    <div
      className="fixed inset-0 z-100 flex flex-col items-center justify-center bg-background/95 backdrop-blur-xl px-4 py-8"
      role="dialog"
      aria-modal="true"
      aria-label="หน้าจอล็อกแอป Kebhom"
    >
      <div className="w-full max-w-xs flex flex-col items-center text-center space-y-6">
        <div className="space-y-2.5 flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-primary/15 text-primary flex items-center justify-center border border-primary/25">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground">Kebhom ถูกล็อกอยู่</h2>
            <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[260px]">
              {user?.displayName || user?.email || "กรุณายืนยันตัวตนเพื่อเข้าใช้งาน"}
            </p>
          </div>
        </div>

        {/* PIN Dots */}
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-3.5" aria-label={`กรอกแล้ว ${pin.length} จาก ${pinLength} หลัก`}>
            {Array.from({ length: pinLength }).map((_, idx) => {
              const filled = idx < pin.length;
              return (
                <div
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                    filled
                      ? "bg-primary border-primary scale-110"
                      : "bg-transparent border-muted-foreground/40"
                  }`}
                />
              );
            })}
          </div>
          <div className="min-h-[18px] text-xs">
            {isLockedOut ? (
              <span className="text-destructive font-medium">
                ลองผิดเกินกำหนด กรุณารอ {lockoutRemainingSec} วินาที
              </span>
            ) : errorMsg ? (
              <span className="text-destructive font-medium">
                {errorMsg} ({failedAttempts}/{MAX_PIN_ATTEMPTS})
              </span>
            ) : (
              <span className="text-muted-foreground">กรอกรหัส PIN {pinLength} หลัก</span>
            )}
          </div>
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[264px]">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isLockedOut || checking}
              onClick={() => handleDigit(digit)}
              className="h-16 rounded-2xl border border-border bg-card hover:bg-muted active:scale-95 text-xl font-semibold tabular-nums text-foreground transition-all disabled:opacity-40"
            >
              {digit}
            </button>
          ))}

          {canUseBiometrics ? (
            <button
              type="button"
              onClick={() => void handleBiometricUnlock()}
              className="h-16 rounded-2xl border border-primary/30 bg-primary/10 hover:bg-primary/20 active:scale-95 text-primary flex items-center justify-center transition-all"
              title="ปลดล็อกด้วย Face ID / Touch ID"
              aria-label="ปลดล็อกด้วย Face ID / Touch ID"
            >
              <Fingerprint className="w-6 h-6" />
            </button>
          ) : (
            <div className="h-16" aria-hidden="true" />
          )}

          <button
            type="button"
            disabled={isLockedOut || checking}
            onClick={() => handleDigit("0")}
            className="h-16 rounded-2xl border border-border bg-card hover:bg-muted active:scale-95 text-xl font-semibold tabular-nums text-foreground transition-all disabled:opacity-40"
          >
            0
          </button>

          <button
            type="button"
            disabled={isLockedOut || checking || pin.length === 0}
            onClick={handleBackspace}
            className="h-16 rounded-2xl border border-border bg-card hover:bg-muted active:scale-95 text-muted-foreground hover:text-foreground flex items-center justify-center transition-all disabled:opacity-35"
            aria-label="ลบตัวเลข"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void logout()}
          className="text-xs text-muted-foreground hover:text-destructive gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          ลืมรหัส? ออกจากระบบเพื่อเข้าสู่ระบบใหม่
        </Button>
      </div>
    </div>
  );
}
