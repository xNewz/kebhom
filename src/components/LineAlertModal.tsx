"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Send, Trash2, Loader2, Clock, CheckCircle2, XCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { HelpTip } from "@/components/HelpTip";
import type { LineSmartAlertConfig } from "@/types";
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
  hasLineChannelToken: boolean;
  hasLineUserId: boolean;
  resolvedAppUrl: string;
}

interface CronJobSummary {
  jobId: number;
  enabled: boolean;
  lastStatus?: number;
  lastExecution?: number;
  nextExecution?: number;
}

interface CronHistoryItem {
  jobLogId?: number;
  date: number;
  duration?: number;
  status: number;
  statusText?: string;
  httpStatus?: number;
}

const DEFAULT_SMART_ALERTS: LineSmartAlertConfig = {
  budgetThresholdPercent: 80,
  billAdvanceDays: 3,
  notifyCategoryBudget: true,
  notifyUpcomingBills: true,
  notifyLendReminders: true,
  instantBudgetAlert: true,
};

function formatThaiDateTime(sec?: number) {
  if (!sec) return "—";
  try {
    return new Date(sec * 1000).toLocaleString("th-TH", {
      day: "numeric",
      month: "short",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function LineAlertModal({ isOpen, onClose }: LineAlertModalProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [cronJob, setCronJob] = useState<CronJobSummary | null>(null);
  const [history, setHistory] = useState<CronHistoryItem[]>([]);

  const [lineChannelAccessToken, setLineChannelAccessToken] = useState("");
  const [lineUserId, setLineUserId] = useState("");
  const [cronJobApiKey, setCronJobApiKey] = useState("");

  const [enabled, setEnabled] = useState(true);
  const [timeValue, setTimeValue] = useState("20:00");
  const [mode, setMode] = useState<"daily" | "warnings">("daily");
  const [includeChart, setIncludeChart] = useState(true);
  const [appUrl, setAppUrl] = useState("");
  const [smartAlerts, setSmartAlerts] = useState<LineSmartAlertConfig>(DEFAULT_SMART_ALERTS);

  const fetchStatus = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/alerts/cron", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "โหลดการตั้งค่าไม่สำเร็จ");
      }

      const cfg = data.config;
      const st: ConnectionStatus = data.status;
      setStatus(st);
      setCronJob(data.cronJob || null);
      setHistory(Array.isArray(data.history) ? data.history : []);

      setEnabled(cfg.enabled ?? true);
      const hh = String(cfg.dailyHour ?? 20).padStart(2, "0");
      const mm = String(cfg.dailyMinute ?? 0).padStart(2, "0");
      setTimeValue(`${hh}:${mm}`);
      setMode(cfg.mode === "warnings" ? "warnings" : "daily");
      setIncludeChart(cfg.includeChart !== false);
      setLineUserId(cfg.lineUserId || "");
      setLineChannelAccessToken("");
      setCronJobApiKey("");
      setSmartAlerts({
        ...DEFAULT_SMART_ALERTS,
        ...(cfg.smartAlerts || {}),
      });

      const originUrl =
        typeof window !== "undefined" &&
        window.location.origin.startsWith("https://") &&
        !window.location.origin.includes("localhost")
          ? window.location.origin
          : "";
      setAppUrl(cfg.appUrl || st.resolvedAppUrl || originUrl);
    } catch (err: any) {
      toast.error(err?.message || "ไม่สามารถโหลดข้อมูลได้");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
    }
  }, [isOpen, fetchStatus]);

  const handleSave = async () => {
    if (!user) return;
    const [hStr, mStr] = timeValue.split(":");
    const dailyHour = Number(hStr);
    const dailyMinute = Number(mStr);

    if (!Number.isFinite(dailyHour) || !Number.isFinite(dailyMinute)) {
      toast.error("รูปแบบเวลาไม่ถูกต้อง");
      return;
    }

    setSaving(true);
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
          smartAlerts,
          lineChannelAccessToken: lineChannelAccessToken.trim(),
          lineUserId: lineUserId.trim(),
          cronJobApiKey: cronJobApiKey.trim(),
          appUrl: appUrl.trim(),
          cronJobId: cronJob?.jobId ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "บันทึกไม่สำเร็จ");
      }

      if (data.status) setStatus(data.status);
      if (data.cronJob) setCronJob(data.cronJob);
      setLineChannelAccessToken("");
      setCronJobApiKey("");
      toast.success("บันทึกการตั้งค่าแจ้งเตือนแล้ว");
      await fetchStatus();
    } catch (err: any) {
      toast.error(err?.message || "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!user) return;
    setTesting(true);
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
          testType: "daily",
          lineChannelAccessToken: lineChannelAccessToken.trim(),
          lineUserId: lineUserId.trim(),
          cronJobApiKey: cronJobApiKey.trim(),
          includeChart,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "ส่งข้อความทดสอบไม่สำเร็จ");
      }

      if (data.status) setStatus(data.status);
      setLineChannelAccessToken("");
      setCronJobApiKey("");
      toast.success("ส่งข้อความทดสอบเข้า LINE แล้ว");
    } catch (err: any) {
      toast.error(err?.message || "ส่งข้อความทดสอบไม่สำเร็จ");
    } finally {
      setTesting(false);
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
        throw new Error(data?.error || "ยกเลิกการตั้งเวลาไม่สำเร็จ");
      }
      setCronJob(null);
      setHistory([]);
      setEnabled(false);
      toast.success("ยกเลิกการแจ้งเตือนอัตโนมัติแล้ว");
    } catch (err: any) {
      toast.error(err?.message || "ยกเลิกไม่สำเร็จ");
    } finally {
      setDeleting(false);
    }
  };

  const needsManualAppUrl = !status?.resolvedAppUrl;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="size-4 text-primary" />
            แจ้งเตือน LINE
          </DialogTitle>
          <DialogDescription>
            ตั้งเวลาส่งสรุปและเงื่อนไขแจ้งเตือนอัตโนมัติเข้า LINE
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground gap-2">
            <Loader2 className="size-4 animate-spin" />
            กำลังโหลด...
          </div>
        ) : (
          <div className="space-y-4">
            {/* Enable + Time */}
            <div className="grid grid-cols-2 gap-3 items-end">
              <div className="flex items-center justify-between rounded-lg border border-border px-3 h-10">
                <Label htmlFor="line-alert-enabled" className="text-sm cursor-pointer">
                  เปิดแจ้งเตือน
                </Label>
                <Switch
                  id="line-alert-enabled"
                  checked={enabled}
                  onCheckedChange={setEnabled}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="line-alert-time" className="text-xs text-muted-foreground">
                  เวลาส่งประจำวัน
                </Label>
                <Input
                  id="line-alert-time"
                  type="time"
                  value={timeValue}
                  onChange={(e) => setTimeValue(e.target.value)}
                  className="tabular-nums h-10"
                />
              </div>
            </div>

            {/* Mode + Chart */}
            <div className="grid grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">รูปแบบ</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as "daily" | "warnings")}>
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">สรุปรายวัน</SelectItem>
                    <SelectItem value="warnings">เฉพาะแจ้งเตือน</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border px-3 h-10">
                <Label htmlFor="line-alert-chart" className="text-sm cursor-pointer">
                  แนบกราฟ
                </Label>
                <Switch
                  id="line-alert-chart"
                  checked={includeChart}
                  onCheckedChange={setIncludeChart}
                />
              </div>
            </div>

            {/* Smart Alert Rules */}
            <div className="rounded-lg border border-border p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-amber-500" />
                  เงื่อนไขแจ้งเตือนอัจฉริยะ
                  <HelpTip
                    title="แจ้งเตือนอัจฉริยะ (Smart Alerts)"
                    content="ระบบจะเตือนอัตโนมัติเมื่อใช้เงินเกินเกณฑ์งบหมวดหมู่/งบรวม หรือใกล้ถึงวันตัดบิลและวันครบกำหนดจ่ายหนี้ โดยไม่ส่งซ้ำให้รำคาญในรอบบิลเดียวกัน"
                    align="start"
                  />
                </span>
              </div>

              {/* Category/Overall Budget threshold */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Switch
                    id="smart-cat-budget"
                    checked={smartAlerts.notifyCategoryBudget}
                    onCheckedChange={(v) =>
                      setSmartAlerts((prev) => ({ ...prev, notifyCategoryBudget: v }))
                    }
                  />
                  <Label htmlFor="smart-cat-budget" className="text-xs cursor-pointer truncate">
                    เตือนเมื่อใช้งบถึง
                  </Label>
                </div>
                <Select
                  value={String(smartAlerts.budgetThresholdPercent)}
                  disabled={!smartAlerts.notifyCategoryBudget}
                  onValueChange={(v) =>
                    setSmartAlerts((prev) => ({ ...prev, budgetThresholdPercent: Number(v) }))
                  }
                >
                  <SelectTrigger className="h-7 w-[78px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="70">70%</SelectItem>
                    <SelectItem value="80">80%</SelectItem>
                    <SelectItem value="90">90%</SelectItem>
                    <SelectItem value="100">100%</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Upcoming Bills & Debts */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Switch
                    id="smart-bills"
                    checked={smartAlerts.notifyUpcomingBills}
                    onCheckedChange={(v) =>
                      setSmartAlerts((prev) => ({ ...prev, notifyUpcomingBills: v }))
                    }
                  />
                  <Label htmlFor="smart-bills" className="text-xs cursor-pointer truncate">
                    เตือนบิลประจำและหนี้
                  </Label>
                </div>
                <Select
                  value={String(smartAlerts.billAdvanceDays)}
                  disabled={!smartAlerts.notifyUpcomingBills}
                  onValueChange={(v) =>
                    setSmartAlerts((prev) => ({ ...prev, billAdvanceDays: Number(v) }))
                  }
                >
                  <SelectTrigger className="h-7 w-[78px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 วัน</SelectItem>
                    <SelectItem value="3">3 วัน</SelectItem>
                    <SelectItem value="5">5 วัน</SelectItem>
                    <SelectItem value="7">7 วัน</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <p className="text-xs text-muted-foreground">จำนวนวันที่เลือกใช้กับบิลประจำ ส่วนหนี้เตือนก่อน 7, 3, 1 วัน และวันครบกำหนด พร้อมแจ้งเมื่อคาดว่าเงินไม่พอในรอบนี้</p>
              {/* Instant alert on save */}
              <div className="flex items-center justify-between gap-2 text-xs pt-0.5 border-t border-border/60">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Label htmlFor="smart-instant" className="text-xs cursor-pointer truncate">
                    เตือนทันทีเมื่อบันทึกรายจ่ายเกินเกณฑ์
                  </Label>
                  <HelpTip
                    title="เตือนทันที (Real-time)"
                    content="ทันทีที่คุณบันทึกรายจ่ายแล้วทำให้งบหมวดหมู่หรืองบรวมแตะเกณฑ์ที่ตั้งไว้ (เช่น 80% หรือ 100%) ระบบจะส่งเข้า LINE ทันทีโดยไม่ต้องรอเวลารอบวัน"
                    align="end"
                  />
                </div>
                <Switch
                  id="smart-instant"
                  checked={smartAlerts.instantBudgetAlert}
                  disabled={!smartAlerts.notifyCategoryBudget}
                  onCheckedChange={(v) =>
                    setSmartAlerts((prev) => ({ ...prev, instantBudgetAlert: v }))
                  }
                />
              </div>

              {/* Lend reminders */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <Label htmlFor="smart-lend" className="text-xs cursor-pointer truncate">
                  รวมแจ้งเตือนทวงเงินคืน
                </Label>
                <Switch
                  id="smart-lend"
                  checked={smartAlerts.notifyLendReminders}
                  onCheckedChange={(v) =>
                    setSmartAlerts((prev) => ({ ...prev, notifyLendReminders: v }))
                  }
                />
              </div>
            </div>

            {/* 3 Essential Inputs */}
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="line-channel-token" className="text-xs text-muted-foreground">
                    LINE Access Token
                  </Label>
                  {status?.hasLineChannelToken && (
                    <span className="text-[11px] text-emerald-600">บันทึกแล้ว</span>
                  )}
                </div>
                <Input
                  id="line-channel-token"
                  type="password"
                  autoComplete="off"
                  placeholder={status?.hasLineChannelToken ? "••••••••••••" : "วาง Access Token"}
                  value={lineChannelAccessToken}
                  onChange={(e) => setLineChannelAccessToken(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="line-user-id" className="text-xs text-muted-foreground">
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

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cron-job-api-key" className="text-xs text-muted-foreground">
                    Cron API Key
                  </Label>
                  {status?.hasCronJobApiKey && (
                    <span className="text-[11px] text-emerald-600">บันทึกแล้ว</span>
                  )}
                </div>
                <Input
                  id="cron-job-api-key"
                  type="password"
                  autoComplete="off"
                  placeholder={status?.hasCronJobApiKey ? "••••••••••••" : "วาง API Key"}
                  value={cronJobApiKey}
                  onChange={(e) => setCronJobApiKey(e.target.value)}
                />
              </div>

              {needsManualAppUrl && (
                <div className="space-y-1">
                  <Label htmlFor="line-alert-url" className="text-xs text-muted-foreground">
                    URL เว็บ (HTTPS)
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
            </div>

            {/* Cron Job ID, Next Run & Run History */}
            {cronJob && (
              <div className="rounded-lg border border-border p-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground flex items-center gap-1.5 tabular-nums">
                    <Clock className="size-3.5 text-primary" />
                    Cron Job #{cronJob.jobId}
                  </span>
                  <span
                    className={
                      cronJob.enabled
                        ? "text-emerald-600 font-medium"
                        : "text-muted-foreground"
                    }
                  >
                    {cronJob.enabled ? "ทำงานอยู่" : "หยุดชั่วคราว"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-muted-foreground tabular-nums">
                  <div>
                    <div className="text-[11px]">รันล่าสุด</div>
                    <div className="text-foreground font-medium">
                      {formatThaiDateTime(cronJob.lastExecution)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px]">รอบถัดไป</div>
                    <div className="text-foreground font-medium">
                      {formatThaiDateTime(cronJob.nextExecution)}
                    </div>
                  </div>
                </div>

                <div className="border-t border-border pt-2 space-y-1.5">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    ประวัติการรันล่าสุด
                  </div>
                  {history.length === 0 ? (
                    <div className="text-[11px] text-muted-foreground">ยังไม่มีประวัติการรัน</div>
                  ) : (
                    <div className="space-y-1">
                      {history.map((item, idx) => {
                        const isOk = item.status === 1;
                        return (
                          <div
                            key={item.jobLogId ?? `${item.date}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                          >
                            <span className="flex items-center gap-1.5 text-foreground truncate">
                              {isOk ? (
                                <CheckCircle2 className="size-3 text-emerald-600 shrink-0" />
                              ) : (
                                <XCircle className="size-3 text-destructive shrink-0" />
                              )}
                              {formatThaiDateTime(item.date)}
                            </span>
                            <span className="text-muted-foreground shrink-0">
                              {item.httpStatus ? `${item.httpStatus} ` : ""}
                              {isOk ? "สำเร็จ" : item.statusText || "ล้มเหลว"}
                              {item.duration ? ` · ${item.duration}ms` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTest}
              disabled={loading || testing}
              className="gap-1.5"
            >
              {testing ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
              ทดสอบส่ง
            </Button>
            {cronJob && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleDelete}
                disabled={deleting}
                title="ยกเลิกการตั้งเวลา"
                className="size-8 text-muted-foreground hover:text-destructive"
              >
                {deleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              ปิด
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={loading || saving}
            >
              {saving && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              บันทึก
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
