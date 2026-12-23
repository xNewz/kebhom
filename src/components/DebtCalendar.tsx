"use client";
import { useState } from "react";
import { HelpTip } from "@/components/HelpTip";
import { BillPaymentButton } from "./BillPaymentButton";
import { DebtPaymentModal } from "./DebtPaymentModal";
import { Button } from "@/components/ui/button";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import type { ReservePlan } from "@/lib/reserve";
const fmt = (n: number) =>
  "฿" +
  n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const date = (key: string) =>
  new Date(key).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "2-digit",
  });

function DebtCalendarPayButton({
  id,
  due,
  dateLabel,
}: {
  id: string;
  due?: { date: string; due: number };
  dateLabel: string;
}) {
  const { debts } = useFinanceData();
  const [open, setOpen] = useState(false);
  const debt = debts.find((d) => d.id === id);
  if (!debt) return null;
  return (
    <>
      <Button
        size="sm"
        className="h-8 shrink-0"
        onClick={() => setOpen(true)}
        aria-label={"จ่าย " + debt.name + " งวด " + dateLabel}
      >
        จ่าย
      </Button>
      <DebtPaymentModal
        isOpen={open}
        onClose={() => setOpen(false)}
        debt={debt}
        next={due}
      />
    </>
  );
}

export function DebtCalendar({
  plan,
  compact = false,
}: {
  plan: ReservePlan | null;
  compact?: boolean;
}) {
  if (!plan || (!plan.events.length && !plan.reserved)) return null;
  const next = plan.events.find((e) => e.kind !== "bill");
  const following = plan.nextCycle;
  return (
    <section
      data-tour={compact ? undefined : "debts-calendar"}
      className="rounded-xl border bg-card p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="font-semibold">
          กันเงินตามรอบเงินเดือน{" "}
          <HelpTip
            title="กันเงินตามรอบเงินเดือน"
            content="นับตั้งแต่วันเงินออกถึงวันก่อนเงินเดือนครั้งถัดไป เช่น เงินออก 29 ธ.ค. จะกันเงินไว้จ่ายงวด 1 และ 5 ม.ค. ยอดรอบหน้ายังไม่ลดเงินสดรอบนี้"
          />
        </h2>
        <span className="text-xs text-muted-foreground">
          เงินออกวันที่ {plan.payday} · ไม่โอนเงินจริง
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 tabular-nums">
        {[plan, following].map((cycle, i) => (
          <div
            key={cycle.start}
            className={
              "rounded-xl border p-4 space-y-2 " +
              (i ? "border-emerald-600/30 bg-emerald-500/5" : "bg-muted/30")
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-medium text-sm">
                {i ? "เงินเดือนรอบหน้า" : "เงินเดือนรอบนี้"}
              </span>
              <span className="text-xs text-muted-foreground">
                {date(cycle.start)} – {date(cycle.end)}
              </span>
            </div>
            <p className="text-sm">
              {i ? "กันไว้วันที่ " + date(cycle.start) : "ยังต้องกันไว้"}{" "}
              <strong
                className={
                  "text-xl " +
                  (i ? "text-emerald-700 dark:text-emerald-400" : "")
                }
              >
                {fmt(cycle.reserved)}
              </strong>
            </p>
            <p className="text-sm text-muted-foreground">
              งวดหนี้ {fmt(cycle.debt)} · บิล {fmt(cycle.bills)}
            </p>
            <p className="border-t pt-2 text-xs">
              {i
                ? "ยอดนี้ยังไม่หักจากเงินรอบปัจจุบัน"
                : "เงินสดหลังกัน " + fmt(plan.available)}
            </p>
          </div>
        ))}
      </div>
      {plan.firstShort && (
        <p
          role="status"
          className="text-sm rounded-lg p-3 bg-destructive/10 text-destructive"
        >
          เงินอาจไม่พอ{plan.firstShort < plan.today ? "สำหรับยอดค้างตั้งแต่" : "ตั้งแต่"}{" "}
          {date(plan.firstShort)} · ต้องเตรียมเพิ่มสูงสุด {fmt(plan.shortage)} ในรอบนี้
        </p>
      )}
      {compact ? (
        next && (
          <a
            href="/debts"
            className="block text-sm underline underline-offset-4"
          >
            {next.days < 0 ? "ค้างชำระ" : "งวดถัดไป"} · {next.name} ·{" "}
            {date(next.date)} {next.amount ? fmt(next.amount) : ""}
          </a>
        )
      ) : (
        <>
          <h3 className="font-medium text-sm">
            ปฏิทินชำระหนี้และบิลถึง {date(following.end)}{" "}
            <HelpTip
              title="ปฏิทินชำระหนี้และบิล"
              content="ดูรายการตามเงินเดือนที่ควรใช้จ่าย งวดค้างนับรวมรอบนี้ หากไม่ทราบยอดงวด ระบบจะแสดงเฉพาะวันเตือนโดยไม่กันหนี้ทั้งก้อน"
            />
          </h3>
          <div className="divide-y max-h-80 overflow-y-auto">
            {[plan, following].map((cycle) => {
              const entries = plan.events.filter((e) =>
                cycle === plan ? e.date <= plan.end : e.date > plan.end,
              );
              if (!entries.length) return null;
              return (
                <div key={cycle.start} className="divide-y">
                  <div className="sticky top-0 bg-card py-2 text-xs font-medium text-muted-foreground">
                    ใช้เงินเดือน {date(cycle.start)}
                    {cycle === plan && entries[0].days < 0
                      ? " · รวมยอดค้าง"
                      : ""}
                  </div>
                  {entries.map((e, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{e.name}</div>
                        <span className="text-xs text-muted-foreground">
                          {date(e.date)} ·{" "}
                          {e.kind === "bill"
                            ? "บิลประจำ"
                            : e.kind === "debt"
                              ? "งวดบังคับ"
                              : "หนี้แบบเดิม"}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="tabular-nums">
                            {e.amount ? fmt(e.amount) : "ไม่ระบุยอดงวด"}
                          </div>
                          {e.shortfall !== undefined && (
                            <div
                              className={
                                e.shortfall > 0
                                  ? "text-xs text-destructive"
                                  : "text-xs text-emerald-600"
                              }
                            >
                              {e.shortfall > 0
                                ? "ขาด " + fmt(e.shortfall)
                                : "เงินพอตามแผน"}
                            </div>
                          )}
                          <span
                            className={
                              e.days <= 0
                                ? "text-xs text-destructive"
                                : "text-xs text-muted-foreground"
                            }
                          >
                            {e.days < 0
                              ? "ค้าง " + -e.days + " วัน"
                              : e.days === 0
                                ? "ครบวันนี้"
                                : "อีก " + e.days + " วัน"}
                          </span>
                        </div>
                        {e.subscriptionId && (
                          <BillPaymentButton
                            key={e.subscriptionId + e.date}
                            id={e.subscriptionId}
                            due={e.date}
                          />
                        )}
                        {e.debtId && (
                          <DebtCalendarPayButton
                            key={e.debtId + e.date}
                            id={e.debtId}
                            due={e.kind === "debt" ? { date: e.date, due: e.amount } : undefined}
                            dateLabel={date(e.date)}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        กันเฉพาะงวดที่ระบุยอดและบิลที่ยังไม่จ่าย รวมยอดค้าง เงินสดไม่รวมรายรับล่วงหน้า
        การเตือนเงินขาดนับรายรับตามวันที่บันทึก และไม่รวมค่าใช้จ่ายที่ยังไม่ได้วางแผน
      </p>
    </section>
  );
}
