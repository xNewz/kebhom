"use client";

import { useEffect, useState } from "react";
import { ImageDown, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { parseBangkokDate } from "@/lib/bangkokDate";
import type { Account, Transaction } from "@/types";

const pageSize = 16;
const zone = "Asia/Bangkok";
const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: zone });
const date = new Intl.DateTimeFormat("th-TH", {
  timeZone: zone,
  day: "numeric",
  month: "short",
  year: "numeric",
});
const time = new Intl.DateTimeFormat("th-TH", {
  timeZone: zone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const money = new Intl.NumberFormat("th-TH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function draw(
  rows: Transaction[],
  accounts: Account[],
  page: number,
  hidden: boolean,
  today: boolean,
  logo: HTMLImageElement,
) {
  const canvas = document.createElement("canvas");
  const visible = rows.slice(page * pageSize, (page + 1) * pageSize);
  canvas.width = 1080;
  canvas.height = 828 + visible.length * 138;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const font = getComputedStyle(document.body).fontFamily;
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const text = (
    label: string,
    x: number,
    y: number,
    size: number,
    color: string,
    width: number,
    right = false,
  ) => {
    ctx.fillStyle = color;
    ctx.font = (size >= 36 ? "600 " : "400 ") + size + "px " + font;
    ctx.textAlign = right ? "right" : "left";
    if (!right && ctx.measureText(label).width > width) {
      const chars = Array.from(label.slice(0, 150));
      while (
        chars.length &&
        ctx.measureText(chars.join("") + "…").width > width
      )
        chars.pop();
      label = chars.join("") + "…";
    }
    ctx.fillText(label, x, y, width);
  };
  const ink = "#153833",
    muted = "#546d67",
    green = "#00795d",
    red = "#bf423c";
  const bottom = canvas.height - 54;
  const bg = ctx.createLinearGradient(0, 0, 1080, bottom);
  bg.addColorStop(0, "#145b50");
  bg.addColorStop(1, "#062e2a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, canvas.height);
  ctx.save();
  ctx.shadowColor = "#001c1980";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = "#fffef9";
  ctx.beginPath();
  ctx.moveTo(54, 54);
  for (let x = 54; x < 1026; x += 36) {
    ctx.lineTo(x + 18, 70);
    ctx.lineTo(x + 36, 54);
  }
  ctx.lineTo(1026, bottom);
  for (let x = 1026; x > 54; x -= 36) {
    ctx.lineTo(x - 18, bottom - 16);
    ctx.lineTo(x - 36, bottom);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const rule = (y: number, dashed = false) => {
    ctx.save();
    ctx.strokeStyle = dashed ? "#96afa6" : "#e0e7e1";
    ctx.lineWidth = 2;
    if (dashed) ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(106, y);
    ctx.lineTo(974, y);
    ctx.stroke();
    ctx.restore();
  };
  const center = (label: string, y: number, size: number, color: string) => {
    ctx.font = "400 " + size + "px " + font;
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.fillText(label, 540, y, 868);
  };
  ctx.drawImage(logo, 378, 107, 84, 84);
  text("Kebhom", 478, 169, 56, ink, 255);
  center(today ? "สรุปธุรกรรมวันนี้" : "สรุปรายการธุรกรรม", 248, 42, ink);
  const dates = visible
    .map((t) => parseBangkokDate(t.date).getTime())
    .filter(Number.isFinite);
  const first = dates.reduce((a, b) => Math.min(a, b), Infinity);
  const last = dates.reduce((a, b) => Math.max(a, b), -Infinity);
  const range = dates.length
    ? date.format(first) +
      (date.format(first) === date.format(last)
        ? ""
        : " – " + date.format(last))
    : "ไม่ระบุวันที่";
  center(range, 300, 30, muted);
  rule(340, true);
  text("รายการ (" + visible.length + ")", 106, 398, 31, muted, 400);
  text("จำนวนเงิน (บาท)", 974, 398, 31, muted, 400, true);
  visible.forEach((t, i) => {
    const y = 424 + i * 138;
    const [sign, color] =
      t.type === "income"
        ? ["+", green]
        : t.type === "expense"
          ? ["−", red]
          : ["↔ ", "#316591"];
    rule(y);
    const stamp = parseBangkokDate(t.date);
    const when = Number.isFinite(+stamp)
      ? (today ? "" : date.format(stamp) + "  ") +
        (t.date.length === 10 ? "" : time.format(stamp))
      : "ไม่ระบุวันที่";
    const account = [
      names.get(t.accountId || ""),
      names.get(t.toAccountId || ""),
    ]
      .filter(Boolean)
      .join(" → ");
    text(
      [t.category, t.note].filter(Boolean).join(" · "),
      106,
      y + 58,
      37,
      ink,
      500,
    );
    text(
      sign + "฿" + (hidden ? "***" : money.format(t.amount)),
      974,
      y + 58,
      38,
      color,
      348,
      true,
    );
    text(
      [when, account].filter(Boolean).join("  ·  "),
      106,
      y + 108,
      29,
      muted,
      868,
    );
  });
  // Per-image totals in satang. Transfers between accounts have no cash flow.
  const sum = (kind: Transaction["type"]) =>
    visible.reduce(
      (n, t) => n + (t.type === kind ? Math.round(t.amount * 100) : 0),
      0,
    );
  const income = sum("income"),
    expense = sum("expense"),
    net = income - expense;
  const amount = (n: number) =>
    hidden
      ? "฿***"
      : (n < 0 ? "−" : "") + "฿" + money.format(Math.abs(n) / 100);
  const y = 424 + visible.length * 138;
  rule(y, true);
  text("รายรับ", 106, y + 59, 33, ink, 400);
  text(amount(income), 974, y + 59, 35, green, 480, true);
  text("รายจ่าย", 106, y + 112, 33, ink, 400);
  text(amount(expense), 974, y + 112, 35, red, 480, true);
  ctx.fillStyle = "#def3e9";
  ctx.beginPath();
  ctx.roundRect(94, y + 141, 892, 100, 18);
  ctx.fill();
  text(
    rows.length > pageSize ? "สุทธิหน้านี้" : "ยอดสุทธิ",
    122,
    y + 207,
    40,
    ink,
    350,
  );
  text(amount(net), 958, y + 207, 46, ink, 472, true);
  text("money.pargorn.com", 106, y + 296, 27, muted, 480);
  if (rows.length > pageSize) {
    text(
      "หน้า " + (page + 1) + " / " + Math.ceil(rows.length / pageSize),
      974,
      y + 296,
      27,
      muted,
      300,
      true,
    );
  }
  return canvas;
}

type Props = {
  transactions: Transaction[];
  filtered: Transaction[];
  accounts: Account[];
  hidden: boolean;
};

export function TransactionImage({
  transactions,
  filtered,
  accounts,
  hidden,
}: Props) {
  const [snapshot, setSnapshot] = useState<{
    today: Transaction[];
    table: Transaction[];
    key: string;
  } | null>(null);
  const [today, setToday] = useState(true);
  const [page, setPage] = useState(0);
  const [image, setImage] = useState<{
    url: string;
    file: File;
    share: boolean;
    hidden: boolean;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const rows = today ? snapshot?.today : snapshot?.table;
  const pages = Math.ceil((rows?.length || 0) / pageSize);

  useEffect(() => {
    if (!snapshot || !rows?.length) return;
    let active = true;
    let url = "";
    const logo = new Image();
    logo.src = "/icon.svg";
    Promise.all([document.fonts.ready, logo.decode()])
      .then(() => {
        if (!active) return;
        draw(rows, accounts, page, hidden, today, logo).toBlob((blob) => {
          if (!active) return;
          if (!blob) return setFailed(true);
          const name =
            "kebhom-" +
            (today ? snapshot.key : "filtered") +
            "-" +
            (page + 1) +
            ".png";
          const file = new File([blob], name, { type: "image/png" });
          url = URL.createObjectURL(blob);
          setImage({
            url,
            file,
            hidden,
            share: !!navigator.canShare?.({ files: [file] }),
          });
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [snapshot, rows, accounts, page, hidden, today]);

  function select(mode: boolean, index = 0) {
    setImage(null);
    setFailed(false);
    setToday(mode);
    setPage(index);
  }

  return (
    <Dialog
      open={!!snapshot}
      onOpenChange={(open) => {
        select(true);
        if (!open) return setSnapshot(null);
        const key = dayKey.format(new Date());
        setSnapshot({
          key,
          table: filtered,
          today: transactions.filter((t) => {
            const d = parseBangkokDate(t.date);
            return Number.isFinite(+d) && dayKey.format(d) === key;
          }),
        });
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-2.5 text-xs gap-1.5"
          aria-label="ส่งออกเป็นรูป PNG"
          disabled={!transactions.length}
        >
          <ImageDown /> PNG
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto gap-3">
        <DialogHeader>
          <DialogTitle>ส่งออกธุรกรรมเป็นรูป</DialogTitle>
          <DialogDescription>
            วันนี้รวมทุกบัญชีตามเวลาไทย ส่วนตามตัวกรองรวมทุกหน้าของตาราง
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant={today ? "default" : "outline"}
            aria-pressed={today}
            onClick={() => !today && select(true)}
          >
            วันนี้ ({snapshot?.today.length})
          </Button>
          <Button
            size="sm"
            variant={!today ? "default" : "outline"}
            aria-pressed={!today}
            onClick={() => today && select(false)}
          >
            ตามตัวกรอง ({snapshot?.table.length})
          </Button>
        </div>
        {!pages ? (
          <p className="py-6 text-center">ไม่มีธุรกรรมในช่วงนี้</p>
        ) : failed ? (
          <p role="alert">สร้างรูปไม่ได้ กรุณาลองอีกครั้ง</p>
        ) : image && image.hidden === hidden ? (
          <>
            <div className="max-h-[48dvh] overflow-auto rounded-xl">
              <img src={image.url} alt="ตัวอย่างรูปธุรกรรม" className="w-full" />
            </div>
            <p className="text-xs text-muted-foreground">
              รูปมีชื่อบัญชีและบันทึก{hidden && " · ซ่อนยอดเงินแล้ว"} กรุณาตรวจสอบก่อนแชร์
            </p>
            {pages > 1 && (
              <div className="flex items-center justify-between text-sm">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!page}
                  onClick={() => select(today, page - 1)}
                >
                  ก่อนหน้า
                </Button>
                รูปที่ {page + 1} / {pages}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= pages}
                  onClick={() => select(today, page + 1)}
                >
                  ถัดไป
                </Button>
              </div>
            )}
            <div className="flex gap-2">
              <Button asChild className="flex-1">
                <a href={image.url} download={image.file.name}>
                  บันทึกรูปนี้ (PNG)
                </a>
              </Button>
              {image.share && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.share({ files: [image.file] });
                    } catch (error) {
                      if ((error as Error).name !== "AbortError")
                        toast.error("แชร์ไม่ได้ กรุณาบันทึกรูปแทน");
                    }
                  }}
                >
                  <Share2 /> แชร์
                </Button>
              )}
            </div>
          </>
        ) : (
          <p role="status">กำลังสร้างรูป…</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
