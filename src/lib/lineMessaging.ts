export interface LineAlertItem {
  level: "danger" | "warning" | "info";
  title: string;
  detail: string;
}

export interface DailySummaryFlexPayload {
  dateLabel: string;
  cycleLabel: string;
  overallBalance: number;
  budget: number;
  totalIncome: number;
  totalExpense: number;
  spentToday: number;
  averageBudgetPerDay: number;
  remainingDailyBudget: number;
  remainingMonthlyBudget: number;
  alerts: LineAlertItem[];
  budgetQuotaMode?: "reserved" | "budget";
  chartImageUrl?: string;
  appUrl?: string;
}

function fmtBaht(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value)).toLocaleString("th-TH");
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

export function buildDailySummaryFlexMessage(data: DailySummaryFlexPayload) {
  const percentUsed = data.budget > 0 ? Math.round((data.totalExpense / data.budget) * 100) : 0;
  const isOverBudget = data.budget > 0 && data.totalExpense > data.budget;
  const headerBg = isOverBudget
    ? "#dc2626"
    : percentUsed >= 80
      ? "#d97706"
      : "#059669";

  const bodyContents: Record<string, unknown>[] = [
    // Hero metric: Spent Today & Daily Quota
    {
      type: "box",
      layout: "horizontal",
      contents: [
        {
          type: "box",
          layout: "vertical",
          flex: 1,
          contents: [
            { type: "text", text: "ใช้ไปวันนี้", size: "xs", color: "#64748b" },
            {
              type: "text",
              text: fmtBaht(data.spentToday),
              size: "xl",
              weight: "bold",
              color: data.spentToday > 0 ? "#e11d48" : "#0f172a",
              margin: "xs",
            },
          ],
        },
        {
          type: "box",
          layout: "vertical",
          flex: 1,
          contents: [
            {
              type: "text",
              text: data.remainingDailyBudget >= 0 ? "วันนี้เหลือใช้" : "วันนี้เกินโควตา",
              size: "xs",
              color: "#64748b",
              align: "end",
            },
            {
              type: "text",
              text:
                data.budget > 0
                  ? fmtBaht(Math.abs(data.remainingDailyBudget))
                  : "ไม่ได้ตั้งงบ",
              size: "xl",
              weight: "bold",
              align: "end",
              color:
                data.budget <= 0
                  ? "#64748b"
                  : data.remainingDailyBudget >= 0
                    ? "#059669"
                    : "#dc2626",
              margin: "xs",
            },
          ],
        },
      ],
    },
    { type: "separator", margin: "md", color: "#e2e8f0" },
    // Key stats list
    {
      type: "box",
      layout: "vertical",
      margin: "md",
      spacing: "sm",
      contents: [
        {
          type: "box",
          layout: "horizontal",
          contents: [
            { type: "text", text: "เงินคงเหลือรวม", size: "sm", color: "#475569", flex: 1 },
            {
              type: "text",
              text: fmtBaht(data.overallBalance, data.overallBalance < 0),
              size: "sm",
              weight: "bold",
              color: "#0f172a",
              align: "end",
            },
          ],
        },
        {
          type: "box",
          layout: "horizontal",
          contents: [
            { type: "text", text: "รายรับรอบนี้", size: "sm", color: "#475569", flex: 1 },
            {
              type: "text",
              text: fmtBaht(data.totalIncome, data.totalIncome > 0),
              size: "sm",
              weight: "bold",
              color: "#059669",
              align: "end",
            },
          ],
        },
        {
          type: "box",
          layout: "horizontal",
          contents: [
            { type: "text", text: "รายจ่ายรอบนี้", size: "sm", color: "#475569", flex: 1 },
            {
              type: "text",
              text: data.totalExpense > 0 ? `-${fmtBaht(data.totalExpense)}` : "฿0",
              size: "sm",
              weight: "bold",
              color: "#e11d48",
              align: "end",
            },
          ],
        },
        ...(data.budget > 0
          ? [
              {
                type: "box",
                layout: "horizontal",
                contents: [
                  {
                    type: "text",
                    text: `งบรอบนี้ (${percentUsed}%)`,
                    size: "sm",
                    color: "#475569",
                    flex: 1,
                  },
                  {
                    type: "text",
                    text:
                      data.remainingMonthlyBudget >= 0
                        ? `เหลือ ${fmtBaht(data.remainingMonthlyBudget)}`
                        : `เกิน ${fmtBaht(Math.abs(data.remainingMonthlyBudget))}`,
                    size: "sm",
                    weight: "bold",
                    color: data.remainingMonthlyBudget >= 0 ? "#0f172a" : "#dc2626",
                    align: "end",
                  },
                ],
              },
            ]
          : []),
      ],
    },
  ];

  // Alerts section
  if (data.alerts.length > 0) {
    bodyContents.push(
      { type: "separator", margin: "md", color: "#e2e8f0" },
      {
        type: "box",
        layout: "vertical",
        margin: "md",
        spacing: "xs",
        contents: [
          {
            type: "text",
            text: `แจ้งเตือนสำคัญ (${data.alerts.length})`,
            size: "xs",
            weight: "bold",
            color: "#334155",
          },
          ...data.alerts.slice(0, 6).map((a) => ({
            type: "box",
            layout: "vertical",
            margin: "xs",
            paddingAll: "sm",
            cornerRadius: "md",
            backgroundColor:
              a.level === "danger"
                ? "#fef2f2"
                : a.level === "warning"
                  ? "#fffbeb"
                  : "#f8fafc",
            contents: [
              {
                type: "text",
                text: a.title,
                size: "xs",
                weight: "bold",
                color:
                  a.level === "danger"
                    ? "#b91c1c"
                    : a.level === "warning"
                      ? "#b45309"
                      : "#0f172a",
                wrap: true,
              },
              {
                type: "text",
                text: a.detail,
                size: "xxs",
                color: "#475569",
                wrap: true,
                margin: "xs",
              },
            ],
          })),
        ],
      }
    );
  }

  const bubble: Record<string, unknown> = {
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: headerBg,
      paddingAll: "lg",
      contents: [
        {
          type: "text",
          text: "Kebhom · สรุปการเงินประจำวัน",
          color: "#ffffff",
          size: "sm",
          weight: "bold",
        },
        {
          type: "text",
          text: `${data.dateLabel} · รอบบิล ${data.cycleLabel}${
            data.budgetQuotaMode
              ? ` · ${data.budgetQuotaMode === "budget" ? "ไม่หักกันเงิน" : "หักกันเงิน"}`
              : ""
          }`,
          color: "#ecfdf5",
          size: "xs",
          margin: "xs",
          wrap: true,
        },
      ],
    },
    ...(data.chartImageUrl
      ? {
          hero: {
            type: "image",
            url: data.chartImageUrl,
            size: "full",
            aspectRatio: "2:1",
            aspectMode: "cover",
          },
        }
      : {}),
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "lg",
      contents: bodyContents,
    },
    ...(data.appUrl
      ? {
          footer: {
            type: "box",
            layout: "vertical",
            paddingAll: "md",
            contents: [
              {
                type: "button",
                style: "primary",
                color: "#059669",
                height: "sm",
                action: {
                  type: "uri",
                  label: "เปิดดูรายละเอียดใน Kebhom",
                  uri: data.appUrl,
                },
              },
            ],
          },
        }
      : {}),
  };

  return {
    type: "flex",
    altText: `Kebhom สรุปการเงิน ${data.dateLabel}: ใช้ไปวันนี้ ${fmtBaht(data.spentToday)} | คงเหลือรวม ${fmtBaht(data.overallBalance)}`,
    contents: bubble,
  };
}

export interface SmartAlertFlexPayload {
  heading: string;
  subtitle: string;
  alerts: LineAlertItem[];
  appUrl?: string;
}

export function buildSmartAlertFlexMessage(data: SmartAlertFlexPayload) {
  const hasDanger = data.alerts.some((a) => a.level === "danger");
  const headerBg = hasDanger ? "#dc2626" : "#d97706";

  const bubble: Record<string, unknown> = {
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: headerBg,
      paddingAll: "lg",
      contents: [
        {
          type: "text",
          text: data.heading,
          color: "#ffffff",
          size: "sm",
          weight: "bold",
        },
        {
          type: "text",
          text: data.subtitle,
          color: "#fef3c7",
          size: "xs",
          margin: "xs",
          wrap: true,
        },
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "lg",
      spacing: "sm",
      contents: data.alerts.slice(0, 8).map((a) => ({
        type: "box",
        layout: "vertical",
        paddingAll: "sm",
        cornerRadius: "md",
        backgroundColor:
          a.level === "danger"
            ? "#fef2f2"
            : a.level === "warning"
              ? "#fffbeb"
              : "#f8fafc",
        contents: [
          {
            type: "text",
            text: a.title,
            size: "xs",
            weight: "bold",
            color:
              a.level === "danger"
                ? "#b91c1c"
                : a.level === "warning"
                  ? "#b45309"
                  : "#0f172a",
            wrap: true,
          },
          {
            type: "text",
            text: a.detail,
            size: "xxs",
            color: "#475569",
            wrap: true,
            margin: "xs",
          },
        ],
      })),
    },
    ...(data.appUrl
      ? {
          footer: {
            type: "box",
            layout: "vertical",
            paddingAll: "md",
            contents: [
              {
                type: "button",
                style: "primary",
                color: headerBg,
                height: "sm",
                action: {
                  type: "uri",
                  label: "เปิดดูรายละเอียดใน Kebhom",
                  uri: data.appUrl,
                },
              },
            ],
          },
        }
      : {}),
  };

  return {
    type: "flex",
    altText: `${data.heading}: ${data.alerts[0]?.title || "มีรายการแจ้งเตือนใหม่"}`,
    contents: bubble,
  };
}

export async function pushLineMessages(
  channelAccessToken: string,
  to: string,
  messages: Record<string, unknown>[]
) {
  const response = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${channelAccessToken}`,
    },
    body: JSON.stringify({ to, messages }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LINE Messaging API error (${response.status}): ${errorText}`);
  }

  return response.json().catch(() => ({}));
}
