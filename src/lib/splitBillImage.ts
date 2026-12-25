import { format } from "date-fns";
import { th } from "date-fns/locale";

export interface SplitBillImageInput {
  title: string;
  dateYmd: string; // YYYY-MM-DD
  tripTag?: string;
  repayDueDate?: string;
  totalAmount: number;
  myShare: number;
  friends: { name: string; amount: number }[];
  itemBreakdown?: { name: string; price: number; consumers: string[] }[];
  subtotal?: number;
  serviceCharge?: number;
  serviceChargePercent?: number;
  vat?: number;
  vatPercent?: number;
}

const fmtMoney = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatThaiYmd = (ymd: string): string => {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const dateObj = new Date(y, m - 1, d);
  return `${format(dateObj, "d MMM", { locale: th })} ${dateObj.getFullYear() + 543}`;
};

function drawReceipt(
  input: SplitBillImageInput,
  logo: HTMLImageElement
): HTMLCanvasElement {
  const items = input.itemBreakdown || [];
  const activeFriends = input.friends.filter((f) => f.amount > 0);
  const participantCount = activeFriends.length + (input.myShare > 0 ? 1 : 0);
  const hasItems = items.length > 0;
  const hasSC = (input.serviceCharge || 0) > 0;
  const hasVAT = (input.vat || 0) > 0;
  const hasSubHeaderFees = hasItems && (hasSC || hasVAT);
  const hasTripTag = !!input.tripTag?.trim();
  const hasDueDate = !!input.repayDueDate;

  // Dynamic height calculation so nothing clips and bottom stays crisp
  let h = 365; // Top padding + logo + title + date + dashed rule
  if (hasTripTag) h += 46;
  if (hasItems) {
    h += 64; // Section header
    h += items.length * 116; // Each menu item row
    if (hasSubHeaderFees) {
      h += 48; // Subtotal row
      if (hasSC) h += 48;
      if (hasVAT) h += 48;
      h += 18;
    }
    h += 44; // Dashed rule separator
  }
  h += 64; // People section header
  h += participantCount * 112; // Participant rows
  h += 32; // Dashed rule
  h += 124; // Mint total box
  if (hasDueDate) h += 52;
  h += 116; // Footer + bottom sawtooth padding

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const font = getComputedStyle(document.body).fontFamily;
  const ink = "#153833";
  const muted = "#546d67";
  const green = "#00795d";

  const drawText = (
    label: string,
    x: number,
    y: number,
    size: number,
    color: string,
    maxWidth: number,
    right = false,
    weight: "400" | "600" | "700" = size >= 36 ? "600" : "400"
  ) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = right ? "right" : "left";
    let output = label;
    if (!right && ctx.measureText(output).width > maxWidth) {
      const chars = Array.from(output.slice(0, 140));
      while (chars.length && ctx.measureText(chars.join("") + "…").width > maxWidth) {
        chars.pop();
      }
      output = chars.join("") + "…";
    }
    ctx.fillText(output, x, y, maxWidth);
  };

  const drawCenter = (
    label: string,
    y: number,
    size: number,
    color: string,
    weight: "400" | "600" | "700" = "400"
  ) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.fillText(label, 540, y, 868);
  };

  const drawRule = (y: number, dashed = false) => {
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

  // Outer emerald gradient frame
  const bottom = canvas.height - 54;
  const bg = ctx.createLinearGradient(0, 0, 1080, canvas.height);
  bg.addColorStop(0, "#145b50");
  bg.addColorStop(1, "#062e2a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, canvas.height);

  // Sawtooth receipt paper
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

  // Header: Logo + Brand + Title
  ctx.drawImage(logo, 378, 106, 84, 84);
  drawText("Kebhom", 478, 168, 56, ink, 260, false, "700");

  const billTitle = input.title.trim() || "สรุปหารบิล";
  drawCenter(billTitle, 246, 42, ink, "600");

  let cursorY = 296;
  const dateLabel = input.dateYmd ? formatThaiYmd(input.dateYmd) : "ไม่ระบุวันที่";
  drawCenter(dateLabel, cursorY, 30, muted);
  if (hasTripTag) {
    cursorY += 44;
    const cleanTag = input.tripTag!.trim().replace(/^#/, "");
    drawCenter(`#${cleanTag}`, cursorY, 27, green, "600");
  }

  cursorY += 40;
  drawRule(cursorY, true);

  // Optional itemized menu section
  if (hasItems) {
    cursorY += 54;
    drawText(`รายการอาหาร (${items.length})`, 106, cursorY, 30, muted, 480);
    drawText("ราคา (บาท)", 974, cursorY, 30, muted, 320, true);
    cursorY += 20;

    items.forEach((item) => {
      drawRule(cursorY);
      drawText(item.name, 106, cursorY + 48, 34, ink, 560, false, "600");
      drawText(`฿${fmtMoney(item.price)}`, 974, cursorY + 48, 34, ink, 280, true, "600");
      drawText(item.consumers.join(", "), 106, cursorY + 90, 26, muted, 868);
      cursorY += 116;
    });

    if (hasSubHeaderFees) {
      drawRule(cursorY);
      cursorY += 44;
      drawText("รวมค่าอาหาร", 106, cursorY, 28, muted, 480);
      drawText(`฿${fmtMoney(input.subtotal || 0)}`, 974, cursorY, 28, muted, 320, true);
      if (hasSC) {
        cursorY += 48;
        drawText(
          `Service Charge${input.serviceChargePercent ? ` (${input.serviceChargePercent}%)` : ""}`,
          106,
          cursorY,
          28,
          muted,
          560
        );
        drawText(`฿${fmtMoney(input.serviceCharge || 0)}`, 974, cursorY, 28, muted, 320, true);
      }
      if (hasVAT) {
        cursorY += 48;
        drawText(
          `VAT${input.vatPercent ? ` (${input.vatPercent}%)` : ""}`,
          106,
          cursorY,
          28,
          muted,
          560
        );
        drawText(`฿${fmtMoney(input.vat || 0)}`, 974, cursorY, 28, muted, 320, true);
      }
      cursorY += 18;
    }

    cursorY += 26;
    drawRule(cursorY, true);
  }

  // Per-person shares section
  cursorY += 54;
  drawText(`ยอดที่ต้องจ่าย (${participantCount} คน)`, 106, cursorY, 30, muted, 500);
  drawText("จำนวนเงิน (บาท)", 974, cursorY, 30, muted, 340, true);
  cursorY += 20;

  if (input.myShare > 0) {
    drawRule(cursorY);
    drawText("ส่วนของฉัน", 106, cursorY + 48, 36, ink, 520, false, "600");
    drawText(`฿${fmtMoney(input.myShare)}`, 974, cursorY + 48, 36, ink, 340, true, "600");
    drawText("จ่ายแล้ว", 106, cursorY + 90, 26, muted, 480);
    cursorY += 112;
  }

  activeFriends.forEach((f) => {
    drawRule(cursorY);
    drawText(f.name.trim() || "เพื่อน", 106, cursorY + 48, 36, ink, 520, false, "600");
    drawText(`฿${fmtMoney(f.amount)}`, 974, cursorY + 48, 38, green, 340, true, "700");
    drawText("รอโอนคืน", 106, cursorY + 90, 26, green, 480);
    cursorY += 112;
  });

  cursorY += 14;
  drawRule(cursorY, true);

  // Highlighted total box
  cursorY += 28;
  ctx.fillStyle = "#def3e9";
  ctx.beginPath();
  ctx.roundRect(94, cursorY, 892, 100, 18);
  ctx.fill();
  drawText("ยอดรวมทั้งหมด", 122, cursorY + 64, 38, ink, 380, false, "600");
  drawText(`฿${fmtMoney(input.totalAmount)}`, 958, cursorY + 65, 44, ink, 460, true, "700");
  cursorY += 126;

  if (hasDueDate) {
    drawText(
      `นัดคืนภายในวันที่ ${formatThaiYmd(input.repayDueDate!)}`,
      106,
      cursorY + 26,
      28,
      muted,
      868
    );
    cursorY += 48;
  }

  // Footer
  drawText("money.pargorn.com", 106, canvas.height - 92, 27, muted, 480);
  drawText("สรุปหารบิล", 974, canvas.height - 92, 27, muted, 300, true);

  return canvas;
}

export async function renderSplitBillReceiptBlob(
  input: SplitBillImageInput
): Promise<Blob> {
  const logo = new Image();
  logo.src = "/icon.svg";
  await Promise.all([document.fonts.ready, logo.decode()]);
  const canvas = drawReceipt(input, logo);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("ไม่สามารถสร้างรูปบิลได้"));
    }, "image/png");
  });
}
