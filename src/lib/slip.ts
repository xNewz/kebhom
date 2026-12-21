const months = [
  "มค มกราคม jan january", "กพ กุมภาพันธ์ feb february", "มีค มีนาคม mar march",
  "เมย เมษายน apr april", "พค พฤษภาคม may may", "มิย มิถุนายน jun june",
  "กค กรกฎาคม jul july", "สค สิงหาคม aug august", "กย กันยายน sep sept september",
  "ตค ตุลาคม oct october", "พย พฤศจิกายน nov november", "ธค ธันวาคม dec december",
];
const monthNumbers = new Map<string, number>();
months.forEach((names, i) => names.split(" ").forEach(name => monthNumbers.set(name, i + 1)));

function calendarDate(day: number, month: number, rawYear: string) {
  let year = Number(rawYear);
  if (rawYear.length === 2) year += year >= 50 ? 2500 : 2000;
  if (year >= 2500) year -= 543;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 2000 || year > new Date().getFullYear() + 1 ||
      date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return;
  return date.toISOString().slice(0, 10);
}

function unique(values: Set<string>) {
  return values.size === 1 ? Array.from(values)[0] : undefined;
}

const excluded = /ค่าธรรมเนียม|คงเหลือ|ยอดรวม|อ้างอิง|เลขที่|บัญชี|บันทึก|ส่วนลด|fee|balance|reference|ref\b|account|total|memo|discount|charge|vat/;
const label = /(?:จำนวน(?:เงิน(?:ที่โอน|โอน)?)?|ยอดเงิน(?:ที่โอน|โอน)?|ยอดโอน|ยอดชำระ|โอนเงิน|amount(?:transferred)?|transfer|payment)(?:\(?(?:thb|บาท)\)?)?[:：]?$/;
const currency = /^(?:บาท|thb\b|฿)/;
const money = /(?:^|[^\d.,/+\-:])(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})?(?![\d.,/:-])/g;

export function parseSlip(text: string) {
  const lines = text.normalize("NFC").toLowerCase()
    // Thai OCR can confuse ต with ๓. Restrict the correction to a dotted month between day and year.
    .replace(/([0-9๐-๙]{1,2}\s+)๓\.\s*ค\.(?=\s*[0-9๐-๙]{2})/g, "$1ต.ค.")
    .replace(/(\d{1,2}\s+)ธ[รส]\.\s*ค\./g, "$1ธ.ค.")
    .replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 3664))
    .split(/\r?\n/).map(line => line.trim().replace(/\s+/g, " ")
      .replace(/([ก-๛]) +(?=[ก-๛])/g, "$1").replace(/ํา/g, "ำ")
      .replace(/(\d) *([,:.]) *(?=\d)/g, "$1$2")).filter(Boolean);
  const amounts = [new Set<string>(), new Set<string>()];
  const dates = new Set<string>();
  const times = new Set<string>();

  lines.forEach((line, i) => {
    const compact = line.replace(/ /g, "");
    const previous = (lines[i - 1] || "").replace(/ /g, "").replace(/[.]+$/, "");
    if (!excluded.test(compact) && !/usd|eur|gbp|jpy|\$/.test(compact)) {
      for (const match of Array.from(line.matchAll(money))) {
        const end = match.index + match[0].length;
        const before = line.slice(0, end - match[1].length - (match[2]?.length || 0)).replace(/ /g, "");
        const after = line.slice(end).trim();
        const prefix = before.replace(/(?:฿|thb)$/, "");
        const context = prefix || (/\d/.test(previous) ? "" : previous);
        if (excluded.test(context) || /\d$/.test(before) || /^\d/.test(after)) continue;
        const labeled = label.test(context) ||
          (!!match[2] && !prefix && /^จำนวน(?:เงิน)?[:：]?\s+\D*$/.test(lines[i - 1] || ""));
        if (!labeled && /[a-z]$/.test(prefix)) continue;
        if (!labeled && !currency.test(after) && prefix === before) continue;
        if (!match[2] && !currency.test(after) && after) continue;
        const value = Number(match[1].replace(/,/g, "") + (match[2] || ""));
        if (value > 0 && value < 1e10) amounts[Number(labeled)].add(value.toFixed(2));
      }
    }

    if (/อ้างอิง|reference|บันทึก|memo/.test(line)) return;
    const normalized = line
      .replace(/(\d{1,2}\s+)(?:ต?3|ด)ต\.ค\./g, "$1ต.ค.")
      .replace(/([ก-๛])\. */g, "$1").replace(/พศ|คศ/g, "");
    const pattern = /(?:^|[^\dก-๛]|วันที่)(?:(20\d{2}|25\d{2})-(\d{1,2})-(\d{1,2})|(\d{1,2})\s*(?:[/-]\s*(\d{1,2})\s*[/-]|([a-zก-๛]+)\.?,?)\s*(\d{4}|\d{2}))(?!\d)/g;
    for (const m of Array.from(normalized.matchAll(pattern))) {
      const value = calendarDate(Number(m[3] || m[4]), Number(m[2] || m[5] || monthNumbers.get(m[6])), m[1] || m[7]);
      if (value) dates.add(value);
    }
    for (const m of Array.from(line.matchAll(/(?:^|[^\d:])(\d{1,2}):(\d{2})(?::[0-5]\d)?(?![\d:])\s*(am|pm)?/g))) {
      let hour = Number(m[1]);
      if (hour > 23 || Number(m[2]) > 59 || (m[3] && (hour < 1 || hour > 12))) continue;
      if (m[3]) hour = hour % 12 + (m[3] === "pm" ? 12 : 0);
      times.add(String(hour).padStart(2, "0") + ":" + m[2]);
    }
  });
  return { amount: unique(amounts[1].size ? amounts[1] : amounts[0]), date: unique(dates), time: unique(times) };
}
