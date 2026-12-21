"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  AlertCircle,
  Send,
  RefreshCw,
  Trash2,
  Clock,
  Loader2,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface LineAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ConnectionStatus {
  hasCronJobApiKey: boolean;
  cronJobApiKeyMask: string | null;
  hasLineChannelToken: boolean;
  lineChannelTokenMask: string | null;
  hasLineUserId: boolean;
  hasApiSecretKey: boolean;
  resolvedAppUrl: string;
}

interface CronJobSummary {
  jobId: number;
  enabled: boolean;
  title?: string;
  url?: string;
  lastStatus?: number;
  lastExecution?: number;
  nextExecution?: number;
}

function formatUnixTime(sec?: number) {
  if (!sec) return "—";
  try {
    return new Date(sec * 1000).toLocaleString("th-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "—";
  }
}

export function LineAlertModal({ isOpen, onClose }: LineAlertModalProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState<null | "test" | "daily">(null);
  const [deleting, setDeleting] = useState(false);

  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [cronJob, setCronJob] = useState<CronJobSummary | null>(null);
  const [cronError, setCronError] = useState<string | null>(null);

  // 3 user-provided credentials
  const [lineChannelAccessToken, setLineChannelAccessToken] = useState("");
  const [lineUserId, setLineUserId] = useState("");
  const [cronJobApiKey, setCronJobApiKey] = useState("");

  // Schedule & preferences
  const [enabled, setEnabled] = useState(true);
  const [timeValue, setTimeValue] = useState("20:00");
  const [mode, setMode] = useState<"daily" | "warnings">("daily");
  const [includeChart, setIncludeChart] = useState(true);
  const [appUrl, setAppUrl] = useState("");

  const fetchStatus = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setCronError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/alerts/cron", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "โหลดสถานะไม่สำเร็จ");
      }

      const cfg = data.config;
      const st: ConnectionStatus = data.status;
      setStatus(st);
      setCronJob(data.cronJob || null);
      setCronError(data.cronError || null);

      setEnabled(cfg.enabled ?? true);
      const hh = String(cfg.dailyHour ?? 20).padStart(2, "0");
      const mm = String(cfg.dailyMinute ?? 0).padStart(2, "0");
      setTimeValue(`${hh}:${mm}`);
      setMode(cfg.mode === "warnings" ? "warnings" : "daily");
      setIncludeChart(cfg.includeChart !== false);
      setLineUserId(cfg.lineUserId || "");
      // Keep secret inputs empty; masked badges show if already saved
      setLineChannelAccessToken("");
      setCronJobApiKey("");

      const originUrl =
        typeof window !== "undefined" &&
        window.location.origin.startsWith("https://") &&
        !window.location.origin.includes("localhost")
          ? window.location.origin
          : "";
      setAppUrl(cfg.appUrl || st.resolvedAppUrl || originUrl);
    } catch (err: any) {
      toast.error(err?.message || "ไม่สามารถโหลดข้อมูลการแจ้งเตือนได้");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
    }
  }, [isOpen, fetchStatus]);

  const handleSync = async () => {
    if (!user) return;
    const [hStr, mStr] = timeValue.split(":");
    const dailyHour = Number(hStr);
    const dailyMinute = Number(mStr);

    if (!Number.isFinite(dailyHour) || !Number.isFinite(dailyMinute)) {
      toast.error("รูปแบบเวลาไม่ถูกต้อง");
      return;
    }

    setSyncing(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/alerts/cron", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "sync",
          enabled,
          dailyHour,
          dailyMinute,
          mode,
          includeChart,
          lineChannelAccessToken: lineChannelAccessToken.trim(),
          lineUserId: lineUserId.trim(),
          cronJobApiKey: cronJobApiKey.trim(),
          appUrl: appUrl.trim(),
          cronJobId: cronJob?.jobId ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "ซิงก์ cron-job.org ไม่สำเร็จ");
      }

      if (data.status) setStatus(data.status);
      setCronJob(data.cronJob || null);
      setCronError(null);
      setLineChannelAccessToken("");
      setCronJobApiKey("");
      toast.success("บันทึกและซิงก์งานไปที่ cron-job.org เรียบร้อยแล้ว");
    } catch (err: any) {
      toast.error(err?.message || "ซิงก์ไม่สำเร็จ");
    } finally {
      setSyncing(false);
    }
  };

  const handleTest = async (testType: "test" | "daily") => {
    if (!user) return;
    setTesting(testType);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/alerts/cron", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "test",
          testType,
          lineChannelAccessToken: lineChannelAccessToken.trim(),
          lineUserId: lineUserId.trim(),
          cronJobApiKey: cronJobApiKey.trim(),
          includeChart,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "ส่งข้อความทดสอบ LINE ไม่สำเร็จ");
      }

      if (data.status) setStatus(data.status);
      setLineChannelAccessToken("");
      setCronJobApiKey("");
      toast.success(
        testType === "daily"
          ? "ส่งการ์ดสรุปรายวันเข้า LINE แล้ว"
          : "ส่งข้อความทดสอบเข้า LINE แล้ว"
      );
    } catch (err: any) {
      toast.error(err?.message || "ส่งข้อความทดสอบไม่สำเร็จ");
    } finally {
      setTesting(null);
    }
  };

  const handleDelete = async () => {
    if (!user || !cronJob?.jobId) return;
    setDeleting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/alerts/cron", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "delete",
          cronJobId: cronJob.jobId,
          cronJobApiKey: cronJobApiKey.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "ลบงานบน cron-job.org ไม่สำเร็จ");
      }
      setCronJob(null);
      setEnabled(false);
      toast.success("ลบงานบน cron-job.org เรียบร้อยแล้ว");
    } catch (err: any) {
      toast.error(err?.message || "ลบงานไม่สำเร็จ");
    } finally {
      setDeleting(false);
    }
  };

  const statusPill = (ok: boolean, label: string) => (
    <Badge
      variant={ok ? "secondary" : "destructive"}
      className="gap-1 font-normal text-xs px-2 py-0.5"
    >
      {ok ? <CheckCircle2 className="size-3 text-emerald-600" /> : <AlertCircle className="size-3" />}
      {label}
    </Badge>
  );

  const needsManualAppUrl = !status?.resolvedAppUrl;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="size-4 text-primary" />
            แจ้งเตือนผ่าน LINE Messaging API
          </DialogTitle>
          {/* <DialogDescription>
            กรอก LINE Access Token, LINE User ID และ cron-job.org API Key ระบบจะดึงข้อมูลการเงินของบัญชีคุณ ({user?.email || "บัญชีปัจจุบัน"}) มาสรุปส่งให้อัตโนมัติ
          </DialogDescription> */}
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground gap-2">
            <Loader2 className="size-4 animate-spin" />
            กำลังตรวจสอบการเชื่อมต่อ...
          </div>
        ) : (
          <div className="space-y-4">
            {/* Readiness Badges */}
            {status && (
              <div className="rounded-lg border border-border p-3 space-y-2">
                <div className="text-xs font-medium text-muted-foreground">สถานะการเชื่อมต่อ</div>
                <div className="flex flex-wrap gap-1.5">
                  {statusPill(
                    status.hasLineChannelToken || Boolean(lineChannelAccessToken.trim()),
                    "LINE Access Token"
                  )}
                  {statusPill(
                    status.hasLineUserId || Boolean(lineUserId.trim()),
                    "LINE User ID"
                  )}
                  {statusPill(
                    status.hasCronJobApiKey || Boolean(cronJobApiKey.trim()),
                    "cron-job.org API Key"
                  )}
                </div>
                {cronError && <p className="text-xs text-destructive">{cronError}</p>}
              </div>
            )}

            {/* Existing Cron Job Status */}
            {cronJob && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground flex items-center gap-1.5">
                    <Clock className="size-3.5 text-primary" />
                    งานบน cron-job.org (#{cronJob.jobId})
                  </span>
                  <Badge variant={cronJob.enabled ? "default" : "outline"} className="text-[11px]">
                    {cronJob.enabled ? "ทำงานอยู่" : "หยุดชั่วคราว"}
                  </Badge>
                </div>
                <div className="text-muted-foreground grid grid-cols-2 gap-2 pt-1 tabular-nums">
                  <div>รันล่าสุด: {formatUnixTime(cronJob.lastExecution)}</div>
                  <div>รันถัดไป: {formatUnixTime(cronJob.nextExecution)}</div>
                </div>
              </div>
            )}

            {/* 3 Required User Inputs */}
            <div className="rounded-lg border border-border p-3.5 space-y-3">
              <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <KeyRound className="size-3.5 text-primary" />
                ข้อมูลเชื่อมต่อ (LINE & cron-job.org)
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="line-channel-token" className="text-xs">
                    LINE Channel Access Token
                  </Label>
                  {status?.lineChannelTokenMask && (
                    <span className="text-[11px] text-emerald-600 font-mono">
                      บันทึกแล้ว ({status.lineChannelTokenMask})
                    </span>
                  )}
                </div>
                <Input
                  id="line-channel-token"
                  type="password"
                  autoComplete="off"
                  placeholder={
                    status?.hasLineChannelToken
                      ? "เว้นว่างไว้หากใช้ค่าเดิม หรือวางค่าใหม่เพื่อเปลี่ยน"
                      : "วาง Channel Access Token (long-lived)"
                  }
                  value={lineChannelAccessToken}
                  onChange={(e) => setLineChannelAccessToken(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="line-user-id" className="text-xs">
                  LINE User ID
                </Label>
                <Input
                  id="line-user-id"
                  type="text"
                  placeholder="Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  value={lineUserId}
                  onChange={(e) => setLineUserId(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cron-job-api-key" className="text-xs">
                    cron-job.org API Key
                  </Label>
                  {status?.cronJobApiKeyMask && (
                    <span className="text-[11px] text-emerald-600 font-mono">
                      บันทึกแล้ว ({status.cronJobApiKeyMask})
                    </span>
                  )}
                </div>
                <Input
                  id="cron-job-api-key"
                  type="password"
                  autoComplete="off"
                  placeholder={
                    status?.hasCronJobApiKey
                      ? "เว้นว่างไว้หากใช้ค่าเดิม หรือวางค่าใหม่เพื่อเปลี่ยน"
                      : "วาง API Key จาก cron-job.org > Settings > API"
                  }
                  value={cronJobApiKey}
                  onChange={(e) => setCronJobApiKey(e.target.value)}
                />
              </div>
            </div>

            {/* Schedule & Preferences */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
                <div className="space-y-0.5">
                  <Label htmlFor="line-alert-enabled" className="text-sm">
                    เปิดแจ้งเตือนอัตโนมัติ
                  </Label>
                  <p className="text-xs text-muted-foreground">รันทุกวันเวลาไทย</p>
                </div>
                <Switch
                  id="line-alert-enabled"
                  checked={enabled}
                  onCheckedChange={setEnabled}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="line-alert-time" className="text-xs">
                  เวลาส่งประจำวัน (Asia/Bangkok)
                </Label>
                <Input
                  id="line-alert-time"
                  type="time"
                  value={timeValue}
                  onChange={(e) => setTimeValue(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">รูปแบบการแจ้งเตือน</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as "daily" | "warnings")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">สรุปรายวัน + เตือนงบ/บิล</SelectItem>
                    <SelectItem value="warnings">ส่งเฉพาะเมื่อมีแจ้งเตือน</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 self-end">
                <Label htmlFor="line-alert-chart" className="text-sm">
                  แนบกราฟรายเดือน
                </Label>
                <Switch
                  id="line-alert-chart"
                  checked={includeChart}
                  onCheckedChange={setIncludeChart}
                />
              </div>
            </div>

            {/* Only ask for Public HTTPS URL when running on localhost without NEXT_PUBLIC_APP_URL */}
            {needsManualAppUrl && (
              <div className="space-y-1.5">
                <Label htmlFor="line-alert-url" className="text-xs">
                  Public HTTPS URL ของเว็บ (แสดงเฉพาะตอนรันบน localhost)
                </Label>
                <Input
                  id="line-alert-url"
                  type="url"
                  placeholder="https://your-app.vercel.app"
                  value={appUrl}
                  onChange={(e) => setAppUrl(e.target.value)}
                />
              </div>
            )}

            {/* Quick Test Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleTest("test")}
                disabled={testing !== null}
                className="gap-1.5"
              >
                {testing === "test" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                ทดสอบส่งข้อความ
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleTest("daily")}
                disabled={testing !== null}
                className="gap-1.5"
              >
                {testing === "daily" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Bell className="size-3.5" />
                )}
                ทดสอบส่งการ์ดสรุปรายวัน
              </Button>
              {cronJob && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="gap-1.5 text-destructive hover:text-destructive ml-auto"
                >
                  {deleting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="size-3.5" />
                  )}
                  ลบงาน Cron
                </Button>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            ปิด
          </Button>
          <Button
            type="button"
            onClick={handleSync}
            disabled={loading || syncing}
            className="gap-1.5"
          >
            {syncing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            บันทึก & ซิงก์ cron-job.org
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
