"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Fingerprint, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { usePrivacy } from "@/contexts/PrivacyContext";
import { isValidPinFormat } from "@/lib/appLock";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

interface SecuritySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SecuritySettingsModal({ isOpen, onClose }: SecuritySettingsModalProps) {
  const {
    hideBalance,
    setHideBalance,
    lockConfig,
    isLockEnabled,
    biometricsAvailable,
    setupPin,
    disableLock,
    enableBiometrics,
    disableBiometrics,
    lockNow,
    setAutoLockMinutes,
  } = usePrivacy();

  const [showPinForm, setShowPinForm] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPinFormat(newPin)) {
      toast.error("รหัส PIN ต้องเป็นตัวเลข 4 หรือ 6 หลัก");
      return;
    }
    if (newPin !== confirmPin) {
      toast.error("รหัส PIN ทั้งสองช่องไม่ตรงกัน");
      return;
    }
    setBusy(true);
    try {
      await setupPin(newPin);
      toast.success(isLockEnabled ? "เปลี่ยนรหัส PIN เรียบร้อยแล้ว" : "เปิดใช้งานล็อกแอปแล้ว");
      setNewPin("");
      setConfirmPin("");
      setShowPinForm(false);
    } catch (error) {
      toast.error((error as Error).message || "บันทึกรหัส PIN ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometrics = async (checked: boolean) => {
    if (!checked) {
      disableBiometrics();
      toast.success("ปิดการใช้ Face ID / Touch ID แล้ว");
      return;
    }
    setBusy(true);
    try {
      await enableBiometrics();
      toast.success("เปิดใช้ Face ID / Touch ID เรียบร้อยแล้ว");
    } catch (error) {
      if ((error as Error).name !== "NotAllowedError") {
        toast.error((error as Error).message || "เปิดใช้งาน Face ID / Touch ID ไม่สำเร็จ");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            ความเป็นส่วนตัว & ล็อกแอป
          </DialogTitle>
          <DialogDescription>
            ตั้งค่าการซ่อนยอดเงินทั้งแอปและล็อกหน้าจอบนอุปกรณ์นี้
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {/* Privacy Mask */}
          <div className="flex items-center justify-between gap-3 rounded-xl border p-3.5">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                {hideBalance ? (
                  <EyeOff className="w-4 h-4 text-foreground" />
                ) : (
                  <Eye className="w-4 h-4 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium">ซ่อนยอดเงินทั้งแอป (Privacy Mask)</div>
                <p className="text-xs text-muted-foreground">
                  ซ่อน/เบลอยอดเงินทั้งหมดเมื่อเปิดดูในที่สาธารณะ
                </p>
              </div>
            </div>
            <Switch checked={hideBalance} onCheckedChange={setHideBalance} />
          </div>

          {/* App Lock (PIN) */}
          <div className="rounded-xl border p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    ล็อกแอปด้วยรหัส PIN {isLockEnabled ? `(${lockConfig?.pinLength} หลัก)` : ""}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    จัดเก็บรหัสแบบแฮชปลอดภัยบนอุปกรณ์นี้เท่านั้น
                  </p>
                </div>
              </div>
              {isLockEnabled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    lockNow();
                  }}
                  className="shrink-0 h-8 text-xs"
                >
                  ล็อกตอนนี้
                </Button>
              )}
            </div>

            {!showPinForm ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={isLockEnabled ? "outline" : "default"}
                  size="sm"
                  onClick={() => setShowPinForm(true)}
                  className="gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {isLockEnabled ? "เปลี่ยนรหัส PIN" : "ตั้งรหัส PIN"}
                </Button>
                {isLockEnabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      disableLock();
                      toast.success("ปิดการล็อกแอปแล้ว");
                    }}
                    className="text-destructive hover:text-destructive"
                  >
                    ปิดการล็อกแอป
                  </Button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSavePin} className="space-y-3 pt-2 border-t">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="new-pin" className="text-xs">
                      รหัส PIN (4 หรือ 6 หลัก)
                    </Label>
                    <Input
                      id="new-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                      required
                      className="h-9 text-center tracking-[0.35em] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="confirm-pin" className="text-xs">
                      ยืนยันรหัส PIN
                    </Label>
                    <Input
                      id="confirm-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
                      required
                      className="h-9 text-center tracking-[0.35em] tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowPinForm(false);
                      setNewPin("");
                      setConfirmPin("");
                    }}
                  >
                    ยกเลิก
                  </Button>
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? "กำลังบันทึก..." : "บันทึกรหัส PIN"}
                  </Button>
                </div>
              </form>
            )}

            {isLockEnabled && (
              <>
                <div className="flex items-center justify-between gap-3 pt-3 border-t">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Fingerprint className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium">Face ID / Touch ID</div>
                      <p className="text-xs text-muted-foreground">
                        {biometricsAvailable
                          ? "ปลดล็อกเร็วด้วยการยืนยันตัวตนบนเครื่อง"
                          : "อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับ"}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={Boolean(lockConfig?.biometricsEnabled)}
                    disabled={!biometricsAvailable || busy}
                    onCheckedChange={(checked) => void handleToggleBiometrics(checked)}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t">
                  <div className="text-sm font-medium">ล็อกอัตโนมัติเมื่อออกจากแอป</div>
                  <Select
                    value={String(lockConfig?.autoLockMinutes ?? 5)}
                    onValueChange={(v) => setAutoLockMinutes(parseInt(v, 10))}
                  >
                    <SelectTrigger className="w-36 h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">ทันทีที่สลับหน้าจอ</SelectItem>
                      <SelectItem value="1">1 นาที</SelectItem>
                      <SelectItem value="5">5 นาที</SelectItem>
                      <SelectItem value="15">15 นาที</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>

          {/* Info note about encryption mode */}
          {/* <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
            <div className="font-medium text-foreground">
              โหมดข้อมูลปัจจุบัน: ปกติ (รองรับแจ้งเตือน LINE)
            </div>
            <p className="leading-relaxed">
              ระบบยังคงอ่านยอดที่จำเป็นฝั่งเซิร์ฟเวอร์เพื่อส่งแจ้งเตือน LINE อัตโนมัติได้ หากต้องการโหมดเข้ารหัสเต็มรูปแบบ (Zero-Knowledge) จะต้องปิดแจ้งเตือนฝั่งเซิร์ฟเวอร์เนื่องจากเซิร์ฟเวอร์จะถอดรหัสยอดเงินไม่ได้
            </p>
          </div> */}
        </div>
      </DialogContent>
    </Dialog>
  );
}
