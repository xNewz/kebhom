"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { signInWithCustomToken } from "firebase/auth";
import { Eye, EyeOff, Loader2, LogIn, Mail, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { auth, mapAuthErrorMessage } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        kebhom?: { postMessage: (msg: Record<string, unknown>) => void };
      };
    };
    __kebhomCompleteAuth?: (customToken: string) => Promise<void>;
    __kebhomNeedsPair?: boolean;
    __kebhomOpenAction?: (action: "add" | "scan") => void;
  }
}

type AuthMode = "login" | "register";

export function AuthScreen({ defaultMode = "login" }: { defaultMode?: AuthMode }) {
  const { login, loginWithEmail, registerWithEmail, sendResetEmail, user } = useAuth();
  const [mode, setMode] = useState<AuthMode>(defaultMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [returnLink, setReturnLink] = useState<string>("");
  const router = useRouter();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const paramMode = new URLSearchParams(window.location.search).get("mode");
    if (paramMode === "register") setMode("register");
    else if (paramMode === "login") setMode("login");
  }, []);

  const isNativeCallback = () =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("native") === "1";

  const isNativeWebView = () =>
    typeof window !== "undefined" && Boolean(window.webkit?.messageHandlers?.kebhom);

  const finishNativeCallback = async () => {
    if (redirectedRef.current || !auth.currentUser) return;
    redirectedRef.current = true;
    setBusy(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch("/api/widget?action=native_auth", {
        method: "POST",
        headers: { Authorization: "Bearer " + idToken },
      });
      if (!res.ok) throw new Error("ไม่สามารถเชื่อมต่อแอป Kebhom ได้");
      const { customToken, code } = await res.json();
      const deepLink = `kebhom://auth#token=${encodeURIComponent(customToken)}&code=${encodeURIComponent(code)}`;
      setReturnLink(deepLink);
      setBusy(false);
      window.location.href = deepLink;
    } catch (err: unknown) {
      redirectedRef.current = false;
      setBusy(false);
      setError(mapAuthErrorMessage(err));
    }
  };

  useEffect(() => {
    window.__kebhomCompleteAuth = async (customToken: string) => {
      try {
        setBusy(true);
        setError("");
        await signInWithCustomToken(auth, customToken);
        router.replace("/");
      } catch (err: unknown) {
        setError(mapAuthErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };
    return () => {
      delete window.__kebhomCompleteAuth;
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    if (isNativeCallback()) {
      void finishNativeCallback();
    } else {
      router.push("/");
    }
  }, [user, router]);

  const handleGoogleLogin = async () => {
    if (isNativeWebView()) {
      setError("");
      setBusy(true);
      window.webkit?.messageHandlers?.kebhom?.postMessage({ type: "startAuth" });
      setTimeout(() => setBusy(false), 4000);
      return;
    }
    try {
      setError("");
      setBusy(true);
      await login();
      if (isNativeCallback()) {
        await finishNativeCallback();
      } else {
        router.push("/");
      }
    } catch (err: unknown) {
      setError(mapAuthErrorMessage(err));
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("กรุณากรอกอีเมล");
      return;
    }
    if (password.length < 6) {
      setError("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
      return;
    }
    if (mode === "register") {
      if (!displayName.trim()) {
        setError("กรุณากรอกชื่อที่แสดง");
        return;
      }
      if (password !== confirmPassword) {
        setError("รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "register") {
        await registerWithEmail(cleanEmail, password, displayName);
        toast.success("สมัครสมาชิกสำเร็จ กรุณารอแอดมินอนุมัติ");
      } else {
        await loginWithEmail(cleanEmail, password);
      }
      if (isNativeCallback()) {
        await finishNativeCallback();
      } else {
        router.push("/");
      }
    } catch (err: unknown) {
      setError(mapAuthErrorMessage(err));
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("กรุณากรอกอีเมลของคุณก่อนกดลืมรหัสผ่าน");
      return;
    }
    setResetBusy(true);
    try {
      await sendResetEmail(cleanEmail);
      toast.success("ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว");
    } catch (err: unknown) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setResetBusy(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError("");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-4">
      <Card className="w-full max-w-md shadow-none rounded-2xl">
        <CardHeader className="space-y-2 items-center text-center pb-4">
          <img src="/icon.svg" alt="Kebhom" className="w-14 h-14 mb-1" />
          <CardTitle className="text-2xl font-semibold tracking-tight">Kebhom</CardTitle>
          <CardDescription>
            {isNativeCallback()
              ? "เข้าสู่ระบบเพื่อกลับไปยังแอป Kebhom"
              : mode === "login"
              ? "เข้าสู่ระบบเพื่อจัดการรายรับ-รายจ่ายของคุณ"
              : "สมัครสมาชิกใหม่ (ต้องรอแอดมินอนุมัติก่อนใช้งาน)"}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {returnLink ? (
            <Button asChild className="w-full h-11 text-sm font-medium rounded-xl">
              <a href={returnLink}>เปิดแอป Kebhom</a>
            </Button>
          ) : (
            <>
              {/* Segmented Switcher: Login / Register */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted/70 border border-border/40">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-all ${
                    mode === "login"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  เข้าสู่ระบบ
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("register")}
                  className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-all ${
                    mode === "register"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  สมัครสมาชิก
                </button>
              </div>

              {/* Email / Password Form */}
              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {mode === "register" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-name" className="text-xs font-medium text-muted-foreground">
                      ชื่อที่แสดง
                    </Label>
                    <Input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      placeholder="เช่น สมชาย ใจดี"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      disabled={busy}
                      required
                      className="h-10 rounded-xl"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="auth-email" className="text-xs font-medium text-muted-foreground">
                    อีเมล
                  </Label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={busy}
                      required
                      className="h-10 pl-9 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="auth-password" className="text-xs font-medium text-muted-foreground">
                      รหัสผ่าน
                    </Label>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={resetBusy || busy}
                        className="text-xs text-primary hover:underline disabled:opacity-50"
                      >
                        {resetBusy ? "กำลังส่ง..." : "ลืมรหัสผ่าน?"}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "register" ? "new-password" : "current-password"}
                      placeholder="อย่างน้อย 6 ตัวอักษร"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                      required
                      className="h-10 pr-10 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === "register" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-confirm" className="text-xs font-medium text-muted-foreground">
                      ยืนยันรหัสผ่าน
                    </Label>
                    <Input
                      id="auth-confirm"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="พิมพ์รหัสผ่านอีกครั้ง"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={busy}
                      required
                      className="h-10 rounded-xl"
                    />
                  </div>
                )}

                {error && (
                  <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2 text-center">
                    {error}
                  </p>
                )}

                <Button type="submit" disabled={busy} className="w-full h-11 text-sm font-medium rounded-xl">
                  {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}
                </Button>
              </form>

              {/* Divider */}
              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-card px-2.5 text-muted-foreground">หรือ</span>
                </div>
              </div>

              {/* Google Sign-In */}
              <Button
                type="button"
                variant="outline"
                onClick={handleGoogleLogin}
                disabled={busy}
                className="w-full h-11 text-sm font-medium rounded-xl"
              >
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    fill="#EA4335"
                  />
                </svg>
                {busy
                  ? "กำลังเชื่อมต่อ..."
                  : mode === "login"
                  ? "เข้าสู่ระบบด้วย Google"
                  : "สมัครสมาชิกด้วย Google"}
              </Button>

              {mode === "register" && (
                <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
                  บัญชีที่สมัครใหม่จะมีสถานะ &ldquo;รออนุมัติ&rdquo; จนกว่าผู้ดูแลระบบจะอนุมัติสิทธิ์ให้เข้าใช้งาน
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
