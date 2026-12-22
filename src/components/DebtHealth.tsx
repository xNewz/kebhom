"use client";
import { useMemo } from "react";
import {
  Activity,
  Trophy,
  Check,
  LockKeyhole,
  CalendarDays,
  Flame,
  Flag,
  CircleCheck,
} from "lucide-react";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { debtHealth } from "@/lib/debtHealth";
import type { ReservePlan } from "@/lib/reserve";

const money = (n: number) =>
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

export function DebtHealth({ reserve }: { reserve: ReservePlan }) {
  const { debts, transactions, subscriptions, userSettings } = useFinanceData();
  const h = useMemo(
    () =>
      debtHealth(
        debts,
        transactions,
        subscriptions,
        reserve.today,
        reserve.liquid,
        userSettings?.paydayDate || 1,
        userSettings?.payoffBaseline?.at(-1)?.month,
      ),
    [debts, transactions, subscriptions, reserve, userSettings],
  );
  const milestones = [
    { title: "ปิดหนี้ก้อนแรก", icon: CircleCheck, done: h.closed > 0 },
    ...[25, 50, 75].map((n) => ({
      title: "ลดหนี้ " + n + "%",
      icon: Flag,
      done: h.progress >= n,
    })),
    { title: "ตรงเวลา 6 เดือน", icon: Flame, done: h.best >= 6 },
    { title: "ปลดหนี้ครบ", icon: Trophy, done: h.allClear },
  ];
  const health = [
    {
      title: "ภาระหนี้รอบหน้า (DSR)",
      value: h.dsr === null ? "—" : h.dsr.toFixed(1) + "%",
      note: h.unknown
        ? "ขาดยอดขั้นต่ำ " + h.unknown + " ก้อน"
        : !h.income
          ? "ยังไม่มีรายรับ 3 รอบก่อน"
          : "ค่างวด " + money(h.nextDue) + " / รายรับเฉลี่ย " + money(h.income),
    },
    {
      title: "เงินสดสำรอง",
      value:
        h.coverage === null
          ? "—"
          : (h.coverage === 12 ? "อย่างน้อย " : "") + h.coverage + " รอบ",
      note: h.unknown ? "ระบุยอดขั้นต่ำให้ครบเพื่อคำนวณ" : "ครอบคลุมงวดและบิล เริ่มรอบนี้",
    },
    {
      title: "เทียบสิ้นเดือนก่อน",
      value:
        h.change === null
          ? "—"
          : (h.change > 0 ? "ลดลง " : h.change < 0 ? "เพิ่มขึ้น " : "") +
            money(Math.abs(h.change)),
      note: h.change === null ? "ยังไม่มียอดให้เปรียบเทียบ" : "รวมยอดหนี้ที่เพิ่มเข้ามาใหม่",
    },
    {
      title: "ดอกเบี้ยที่บันทึก",
      value: h.known ? money(h.interest) : "—",
      note: h.missing
        ? "ไม่ระบุดอกเบี้ย " + h.missing + " รายการ"
        : "จากรายการชำระ " + h.known + " ครั้ง",
    },
  ];
  return (
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="rounded-xl border bg-card p-4 space-y-4 min-w-0">
        <h2 className="flex items-center gap-2 font-semibold">
          <Activity className="size-5 text-primary" />
          สุขภาพหนี้
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {health.map((item) => (
            <div
              key={item.title}
              className="rounded-lg bg-muted/50 p-3 space-y-1 min-w-0"
            >
              <p className="text-xs text-muted-foreground">{item.title}</p>
              <p className="font-semibold text-base sm:text-lg tabular-nums break-words">
                {item.value}
              </p>
              <p className="text-xs text-muted-foreground break-words">
                {item.note}
              </p>
            </div>
          ))}
        </div>
        <div
          className={
            "rounded-lg border p-3 text-sm " +
            (h.shortage ? "border-destructive/40 bg-destructive/5" : "")
          }
        >
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CalendarDays className="size-4" />
            รอบหน้า {date(h.nextStart)} – {date(h.nextEnd)}
          </div>
          <p className="mt-1 font-medium">
            {h.shortage
              ? "เงินอาจขาดตั้งแต่ " +
                date(h.shortDate) +
                " · เตรียมเพิ่มสูงสุด " +
                money(h.shortage)
              : h.unknown
                ? "ประเมินได้เฉพาะก้อนที่ระบุยอด"
                : "ยังไม่พบเงินขาดจากรายการที่บันทึกไว้"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            นับรายรับที่ลงวันที่ไว้ รวมยอดค้าง งวดและบิลที่ต้องจ่าย ไม่รวมรายจ่ายที่ยังไม่ได้บันทึก
          </p>
        </div>
        <details className="text-xs text-muted-foreground leading-relaxed">
          <summary className="cursor-pointer">วิธีอ่านตัวเลข</summary>
          DSR ใช้ยอดที่ยังต้องจ่ายรอบหน้าหารด้วยรายรับเฉลี่ย 3 รอบเงินเดือนที่จบแล้ว
          รวมรอบที่ไม่มีรายรับเป็นศูนย์ ตัดเงินให้ยืมที่ได้รับคืนออก
          เงินสำรองใช้เงินสดปัจจุบันเทียบภาระที่ระบุไว้สูงสุด 12 รอบ โดยไม่บวกรายได้ในอนาคต
          หนี้แบบเดิมใช้ขั้นต่ำจากเงื่อนไขตัวจำลอง หากไม่ระบุวันจะใช้วันเริ่มรอบ
          ตัวเลขนี้เป็นประมาณการสำหรับวางแผนส่วนตัว
        </details>
      </div>
      <div className="rounded-xl border bg-card p-4 space-y-4 min-w-0">
        <div className="flex justify-between gap-2 items-center">
          <h2 className="flex items-center gap-2 font-semibold">
            <Trophy className="size-5 text-amber-500" />
            เส้นชัยปลดหนี้
          </h2>
          <span className="text-xs text-muted-foreground">
            {milestones.filter((m) => m.done).length} / 6 เป้าหมาย
          </span>
        </div>
        <div className="rounded-lg bg-emerald-500/10 p-4 space-y-2">
          <strong className="text-lg">
            {h.allClear
              ? "ยินดีด้วย ปลดหนี้ครบทุกก้อนแล้ว!"
              : h.goal
                ? "อีก " + money(h.untilGoal) + " ถึงเป้า " + h.goal + "%"
                : "เริ่มจากบันทึกยอดหนี้"}
          </strong>
          <div
            role="progressbar"
            aria-label="สัดส่วนหนี้ที่ลดลง"
            aria-valuenow={Math.floor(h.progress)}
            className="h-2 rounded-full overflow-hidden bg-emerald-600/15"
          >
            <div
              className="h-full bg-emerald-600 rounded-full"
              style={{ width: h.progress + "%" }}
            />
          </div>
          <div className="text-xs">
            ลดหนี้แล้ว {Math.floor(h.progress * 10) / 10}% · ปิดแล้ว {h.closed} จาก{" "}
            {debts.length} ก้อน
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {milestones.map(({ icon: Icon, title, done }) => (
            <div
              key={title}
              className={
                "relative rounded-lg border p-2 text-center text-xs " +
                (done
                  ? "border-emerald-500/40 bg-emerald-500/5"
                  : "text-muted-foreground")
              }
            >
              {done ? (
                <Check
                  aria-label="สำเร็จ"
                  className="absolute right-2 size-3 text-emerald-600"
                />
              ) : (
                <LockKeyhole
                  aria-label="ยังไม่สำเร็จ"
                  className="absolute right-2 size-3"
                />
              )}
              <Icon
                className={
                  "mx-auto mb-2 size-5 " +
                  (done ? "text-emerald-600" : "opacity-60")
                }
              />
              {title}
            </div>
          ))}
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-medium">
            ตรงเวลาต่อเนื่อง {h.streak} เดือน · ดีที่สุด {h.best} เดือน
          </p>
          <p className="text-xs text-muted-foreground">
            นับเดือนที่จ่ายครบทุกงวดทันกำหนดจากตารางรายงวด คำนวณใหม่เมื่อแก้ไขประวัติ
          </p>
        </div>
        {!h.allClear && (
          <p className="text-sm font-medium border-t pt-3">
            {h.days !== null
              ? h.days < 0
                ? "เลยกำหนดงวดสุดท้ายแล้ว"
                : h.days === 0
                  ? "งวดสุดท้ายครบกำหนดวันนี้"
                  : "อีก " + h.days + " วันถึงกำหนดงวดสุดท้าย"
              : h.monthsLeft !== null
                ? h.monthsLeft < 0
                  ? "เลยเดือนเป้าหมายแล้ว ลองทบทวนแผนปลดหนี้"
                  : h.monthsLeft === 0
                    ? "ถึงเดือนเป้าหมายตามแผนแล้ว"
                    : "อีก " + h.monthsLeft + " เดือนถึงเป้าหมายตามแผนที่บันทึก"
                : "บันทึกแผนจำลองด้านล่างเพื่อเริ่มนับถอยหลัง"}
          </p>
        )}
      </div>
    </section>
  );
}
