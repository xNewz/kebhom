"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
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

export default function Login() {
  const { login, user } = useAuth();
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [returnLink, setReturnLink] = useState<string>("");
  const router = useRouter();
  const redirectedRef = useRef(false);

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
    } catch (err: any) {
      redirectedRef.current = false;
      setBusy(false);
      setError(err?.message || "เชื่อมต่อกับแอปไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  };

  useEffect(() => {
    window.__kebhomCompleteAuth = async (customToken: string) => {
      try {
        setBusy(true);
        setError("");
        await signInWithCustomToken(auth, customToken);
        router.replace("/");
      } catch (err: any) {
        setError(err?.message || "การเข้าสู่ระบบล้มเหลว");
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

  const handleLogin = async () => {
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
    } catch (err: any) {
      setError(err.message || "การเข้าสู่ระบบล้มเหลว");
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-4">
      <Card className="w-full max-w-md shadow-none">
        <CardHeader className="space-y-2 items-center text-center">
          <img src="/icon.svg" alt="Kebhom" className="w-14 h-14 mb-1" />
          <CardTitle className="text-2xl font-semibold tracking-tight">Kebhom</CardTitle>
          <CardDescription>
            {isNativeCallback()
              ? "เข้าสู่ระบบด้วย Google เพื่อกลับไปยังแอป Kebhom"
              : "เข้าสู่ระบบเพื่อเริ่มต้นจัดการรายรับ-รายจ่ายของคุณ"}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {returnLink ? (
            <Button asChild className="w-full h-11 text-sm font-medium">
              <a href={returnLink}>เปิดแอป Kebhom</a>
            </Button>
          ) : (
            <Button onClick={handleLogin} disabled={busy} className="w-full h-11 text-sm font-medium">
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
              {busy ? "กำลังเชื่อมต่อ..." : "เข้าสู่ระบบด้วย Google"}
            </Button>
          )}
          {error && <p className="text-sm text-destructive text-center mt-2">{error}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
