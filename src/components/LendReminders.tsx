"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellRing, Copy, X, AlarmClock, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";
import { formatThaiDate } from "@/lib/utils";
import { describeReminder, isActiveReminder, type LendReminder } from "@/lib/lendReminders";

const DISMISS_KEY = "lendReminderDismissed";

const statusStyles: Record<LendReminder["status"], string> = {
  overdue: "bg-destructive/10 text-destructive border-destructive/30",
  today: "bg-secondary text-secondary-foreground border-primary/20",
  upcoming: "bg-muted text-foreground border-border",
  scheduled: "bg-muted text-muted-foreground border-border",
};

const fmtMoney = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

export const copyReminderMessage = async (r: LendReminder) => {
  const msg = `สวัสดีครับ ขอทวงเงินที่ยืมไปนะครับ ยอดคงค้าง ฿${fmtMoney(r.balance)}${
    r.hasExplicitDue ? ` (นัดคืนวันที่ ${formatThaiDate(r.dueDate, "d MMM yyyy")})` : ""
  } ขอบคุณครับ`;
  try {
    await navigator.clipboard.writeText(msg);
    toast.success(`คัดลอกข้อความทวง ${r.note} แล้ว`);
  } catch {
    toast.error("คัดลอกไม่สำเร็จ");
  }
};

function ReminderRow({ r, onOpen }: { r: LendReminder; onOpen?: () => void }) {
  return (
    <div
      onClick={onOpen}
      className="group flex items-center gap-2.5 px-2 py-2 rounded-md hover:bg-muted cursor-pointer transition-colors"
    >
      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${statusStyles[r.status]}`}>
        {r.status === "overdue" ? <AlarmClock className="w-4 h-4" /> : <CalendarClock className="w-4 h-4" />}
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-sm font-medium truncate">{r.note}</span>
        <span className="text-xs text-muted-foreground truncate">
          {describeReminder(r)} • {formatThaiDate(r.dueDate, "d MMM")}
          {!r.hasExplicitDue && " (อัตโนมัติ)"}
        </span>
      </div>
      <div className="flex flex-col items-end shrink-0 gap-0.5">
        <span className="text-sm font-semibold text-foreground">฿{fmtMoney(r.balance)}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => { e.stopPropagation(); copyReminderMessage(r); }}
          className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground gap-1"
        >
          <Copy className="w-2.5 h-2.5" /> ข้อความทวง
        </Button>
      </div>
    </div>
  );
}

interface BellProps {
  reminders: LendReminder[];
  reminderDays: number;
  onChangeReminderDays: (days: number) => void;
  onOpenHistory: () => void;
}

export function LendReminderBell({ reminders, reminderDays, onChangeReminderDays, onOpenHistory }: BellProps) {
  const active = reminders.filter(isActiveReminder);
  const scheduled = reminders.filter((r) => !isActiveReminder(r));
  const urgentCount = active.filter((r) => r.status !== "upcoming").length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="h-9 w-9 relative" aria-label="แจ้งเตือนทวงเงิน">
          {urgentCount > 0 ? (
            <BellRing className="w-4 h-4 text-destructive" />
          ) : (
            <Bell className="w-4 h-4 text-muted-foreground" />
          )}
          {active.length > 0 && (
            <span
              className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold flex items-center justify-center ring-2 ring-background ${
                urgentCount > 0 ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"
              }`}
            >
              {active.length}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[320px] max-w-[calc(100vw-1.5rem)] p-1.5">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span className="font-semibold">แจ้งเตือนทวงเงิน</span>
          {active.length > 0 && <Badge variant="secondary">{active.length} รายการ</Badge>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <div className="max-h-[320px] overflow-y-auto">
          {active.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              <Bell className="w-6 h-6 mx-auto mb-2 opacity-40" />
              ยังไม่มีรายการที่ต้องทวง
            </div>
          ) : (
            active.map((r) => <ReminderRow key={r.note} r={r} onOpen={onOpenHistory} />)
          )}

          {scheduled.length > 0 && (
            <>
              <div className="px-2 pt-2 pb-1 text-[11px] font-medium text-muted-foreground">
                ยังไม่ถึงกำหนด
              </div>
              {scheduled.map((r) => <ReminderRow key={r.note} r={r} onOpen={onOpenHistory} />)}
            </>
          )}
        </div>

        <DropdownMenuSeparator />
        <div className="flex items-center justify-between gap-2 px-2 py-1.5" onKeyDown={(e) => e.stopPropagation()}>
          <span className="text-[11px] text-muted-foreground leading-tight">
            ไม่ได้ตั้งวันนัดคืน
            <br />
            ให้เตือนเมื่อค้างเกิน
          </span>
          <Select value={reminderDays.toString()} onValueChange={(v) => onChangeReminderDays(parseInt(v))}>
            <SelectTrigger className="w-[100px] h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[3, 7, 14, 30].map((d) => (
                <SelectItem key={d} value={d.toString()} className="text-xs">{d} วัน</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface BannerProps {
  reminders: LendReminder[];
  onOpenHistory: () => void;
}

/** แบนเนอร์บน Dashboard แสดงเฉพาะรายการที่เลยกำหนด/ถึงกำหนดวันนี้ ซ่อนได้ทีละคนจนถึงพรุ่งนี้ */
export function LendReminderBanner({ reminders, onOpenHistory }: BannerProps) {
  const [dismissed, setDismissed] = useState<Record<string, string>>({});
  const todayKey = format(new Date(), "yyyy-MM-dd");

  useEffect(() => {
    try {
      setDismissed(JSON.parse(localStorage.getItem(DISMISS_KEY) || "{}"));
    } catch {
      setDismissed({});
    }
  }, []);

  const dismiss = (notes: string[]) => {
    const next = { ...dismissed };
    notes.forEach((n) => (next[n] = todayKey));
    setDismissed(next);
    localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
  };

  const due = reminders.filter(
    (r) => (r.status === "overdue" || r.status === "today") && dismissed[r.note] !== todayKey
  );
  if (due.length === 0) return null;

  const total = due.reduce((s, r) => s + r.balance, 0);
  const hasOverdue = due.some((r) => r.status === "overdue");

  return (
    <Card className={hasOverdue ? "border-destructive/40" : "border-primary/30"}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              hasOverdue ? "bg-destructive/10 text-destructive" : "bg-secondary text-secondary-foreground"
            }`}
          >
            <BellRing className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">แจ้งเตือนรายการรอคืนเงิน</p>
                <p className="text-xs text-muted-foreground">
                  {due.length} คน • รวม ฿{fmtMoney(total)}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => dismiss(due.map((r) => r.note))}
                className="h-7 w-7 text-muted-foreground"
                aria-label="ซ่อนวันนี้"
                title="ซ่อนจนถึงพรุ่งนี้"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {due.slice(0, 6).map((r) => (
                <Badge
                  key={r.note}
                  variant={r.status === "overdue" ? "destructive" : "secondary"}
                  className="gap-1.5 py-1 pl-2.5 pr-1 font-normal"
                >
                  <span className="font-medium truncate max-w-[110px]">{r.note}</span>
                  <span className="font-semibold">฿{fmtMoney(r.balance)}</span>
                  <span className="text-[10px] opacity-80 hidden sm:inline">• {describeReminder(r)}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => copyReminderMessage(r)}
                    className="h-5 w-5 rounded-full hover:bg-background/20"
                    title="คัดลอกข้อความทวง"
                  >
                    <Copy className="w-3 h-3" />
                  </Button>
                </Badge>
              ))}
              {due.length > 6 && (
                <span className="text-xs text-muted-foreground self-center">+{due.length - 6} คน</span>
              )}
            </div>

            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={onOpenHistory}
              className="mt-1.5 h-auto p-0 text-xs text-primary"
            >
              ดูประวัติให้ยืม-คืนเงิน →
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
