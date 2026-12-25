"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { addDays, format } from "date-fns";
import {
  BellRing,
  Check,
  Clock,
  Copy,
  Hash,
  ImageDown,
  Plus,
  ReceiptText,
  RotateCcw,
  Share2,
  Trash2,
  Utensils,
} from "lucide-react";
import { collection, doc, writeBatch } from "firebase/firestore";
import { toast } from "sonner";

import { db, offlineEnabled } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { EXPENSE_CATEGORY_GROUPS, EXTENDED_BANK_LISTS } from "@/types";
import {
  buildSplitSummaryText,
  computeItemizedSplit,
  splitEqually,
  validateSplitBill,
} from "@/lib/splitBill";
import { renderSplitBillReceiptBlob } from "@/lib/splitBillImage";
import { triggerInstantBudgetAlert } from "@/lib/triggerInstantAlert";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatThaiDate } from "@/lib/utils";

type SplitMode = "equal" | "custom" | "items";

interface FriendRow {
  id: string;
  name: string;
  amount: string;
}

interface MenuItemRow {
  id: string;
  name: string;
  price: string;
  consumerIds: string[];
}

const makeFriendId = () => `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const makeItemId = () => `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const fmtMoney = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SplitBillPage() {
  const { user } = useAuth();
  const { accounts, transactions } = useFinanceData();

  const [title, setTitle] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [category, setCategory] = useState("อาหาร");
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [tripTag, setTripTag] = useState("");
  const [repayDueDate, setRepayDueDate] = useState("");
  const [mode, setMode] = useState<SplitMode>("items");
  const [includeMe, setIncludeMe] = useState(true);
  const [myCustomAmount, setMyCustomAmount] = useState("");
  const [friends, setFriends] = useState<FriendRow[]>(() => {
    const firstId = makeFriendId();
    return [{ id: firstId, name: "", amount: "" }];
  });
  const [menuItems, setMenuItems] = useState<MenuItemRow[]>(() => [
    { id: makeItemId(), name: "", price: "", consumerIds: ["me"] },
  ]);
  const [serviceChargePct, setServiceChargePct] = useState("");
  const [vatPct, setVatPct] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [canShareFile, setCanShareFile] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const submitLock = useRef(false);

  // Sync default account once loaded
  useEffect(() => {
    if (accounts.length > 0 && !accounts.some((a) => a.id === accountId)) {
      setAccountId(accounts[0].id);
    }
  }, [accounts, accountId]);

  const resetForm = () => {
    const firstId = makeFriendId();
    setTitle("");
    setTotalAmount("");
    setCategory("อาหาร");
    setDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setTripTag("");
    setRepayDueDate("");
    setIncludeMe(true);
    setMyCustomAmount("");
    setFriends([{ id: firstId, name: "", amount: "" }]);
    setMenuItems([{ id: makeItemId(), name: "", price: "", consumerIds: ["me", firstId] }]);
    setServiceChargePct("");
    setVatPct("");
    setCopied(false);
  };

  const recentPeople = useMemo(() => {
    const freq: Record<string, number> = {};
    transactions.forEach((t) => {
      if (t.type === "expense" && t.category === "ให้ยืม") {
        const clean = t.note?.trim();
        if (clean && clean !== "ไม่ระบุ") {
          freq[clean] = (freq[clean] || 0) + 1;
        }
      }
    });
    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name]) => name);
  }, [transactions]);

  const recentTags = useMemo(() => {
    const freq: Record<string, number> = {};
    transactions.forEach((t) => {
      t.tags?.forEach((tg) => {
        const clean = tg.trim();
        if (clean && clean !== "หารบิล") {
          freq[clean] = (freq[clean] || 0) + 1;
        }
      });
    });
    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => tag);
  }, [transactions]);

  const recentSplitHistory = useMemo(() => {
    return transactions
      .filter((t) => t.type === "expense" && (t.tags || []).includes("หารบิล"))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 10);
  }, [transactions]);

  const participantIds = useMemo(
    () => [...(includeMe ? ["me"] : []), ...friends.map((f) => f.id)],
    [includeMe, friends]
  );

  const participantNameMap = useMemo(() => {
    const map: Record<string, string> = { me: "ฉัน" };
    friends.forEach((f, idx) => {
      map[f.id] = f.name.trim() || `เพื่อน ${idx + 1}`;
    });
    return map;
  }, [friends]);

  const scNum = parseFloat(serviceChargePct) || 0;
  const vatNum = parseFloat(vatPct) || 0;

  const itemized = useMemo(
    () =>
      computeItemizedSplit(
        menuItems.map((m) => ({
          name: m.name,
          price: parseFloat(m.price) || 0,
          consumerIds: m.consumerIds,
        })),
        participantIds,
        scNum,
        vatNum
      ),
    [menuItems, participantIds, scNum, vatNum]
  );

  const parsedTotal = mode === "items" ? itemized.grandTotal : parseFloat(totalAmount) || 0;
  const participantCount = participantIds.length;

  const equalShares = useMemo(
    () => (mode === "equal" ? splitEqually(parsedTotal, participantCount) : []),
    [mode, parsedTotal, participantCount]
  );

  const myShare = useMemo(() => {
    if (!includeMe) return 0;
    if (mode === "equal") return equalShares[0] || 0;
    if (mode === "items") return itemized.shares.me || 0;
    return parseFloat(myCustomAmount) || 0;
  }, [includeMe, mode, equalShares, itemized.shares, myCustomAmount]);

  const computedFriends = useMemo(
    () =>
      friends.map((f, idx) => ({
        ...f,
        numericAmount:
          mode === "equal"
            ? equalShares[idx + (includeMe ? 1 : 0)] || 0
            : mode === "items"
            ? itemized.shares[f.id] || 0
            : parseFloat(f.amount) || 0,
      })),
    [friends, mode, equalShares, includeMe, itemized.shares]
  );

  const friendTotal = useMemo(
    () =>
      Math.round(
        computedFriends.reduce((sum, f) => sum + Math.round(f.numericAmount * 100), 0)
      ) / 100,
    [computedFriends]
  );

  const activeFriendsToSave = useMemo(
    () => computedFriends.filter((f) => f.numericAmount > 0),
    [computedFriends]
  );

  const validation = useMemo(() => {
    if (mode === "items") {
      const pricedItems = menuItems.filter((m) => (parseFloat(m.price) || 0) > 0);
      if (pricedItems.length === 0) {
        return { ok: false, error: "กรุณาเพิ่มรายการอาหารและราคาอย่างน้อย 1 รายการ", diff: 0 };
      }
      if (itemized.unassignedCount > 0) {
        return { ok: false, error: "มีรายการที่ยังไม่ได้เลือกว่าใครกิน/จ่าย", diff: 0 };
      }
      if (pricedItems.some((m) => !m.name.trim())) {
        return { ok: false, error: "กรุณากรอกชื่อรายการอาหารให้ครบ", diff: 0 };
      }
    }
    return validateSplitBill({
      title,
      totalAmount: parsedTotal,
      myShare,
      friends: computedFriends.map((f) => ({
        name: f.name,
        amount: f.numericAmount,
      })),
    });
  }, [mode, menuItems, itemized.unassignedCount, title, parsedTotal, myShare, computedFriends]);

  const itemBreakdown = useMemo(() => {
    if (mode !== "items") return undefined;
    return menuItems
      .filter((m) => (parseFloat(m.price) || 0) > 0 && m.name.trim())
      .map((m) => ({
        name: m.name.trim(),
        price: parseFloat(m.price) || 0,
        consumers: m.consumerIds
          .filter((cid) => participantIds.includes(cid))
          .map((cid) => participantNameMap[cid] || "เพื่อน"),
      }));
  }, [mode, menuItems, participantIds, participantNameMap]);

  const summaryText = useMemo(
    () =>
      buildSplitSummaryText({
        title,
        totalAmount: parsedTotal,
        dateYmd: date.split("T")[0] || "",
        myShare,
        friends: computedFriends.map((f) => ({
          name: f.name.trim() || "เพื่อน",
          amount: f.numericAmount,
        })),
        repayDueDate: repayDueDate || undefined,
        tripTag: tripTag || undefined,
        itemBreakdown,
        serviceChargePercent: mode === "items" ? scNum : undefined,
        vatPercent: mode === "items" ? vatNum : undefined,
      }),
    [
      title,
      parsedTotal,
      date,
      myShare,
      computedFriends,
      repayDueDate,
      tripTag,
      itemBreakdown,
      mode,
      scNum,
      vatNum,
    ]
  );

  // Live debounced receipt PNG preview
  useEffect(() => {
    if (parsedTotal <= 0) {
      setReceiptUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
      });
      setReceiptFile(null);
      setCanShareFile(false);
      return;
    }

    let cancelled = false;
    let nextUrl = "";
    const timer = window.setTimeout(async () => {
      setReceiptBusy(true);
      try {
        const blob = await renderSplitBillReceiptBlob({
          title,
          dateYmd: date.split("T")[0] || "",
          tripTag: tripTag || undefined,
          repayDueDate: repayDueDate || undefined,
          totalAmount: parsedTotal,
          myShare,
          friends: computedFriends.map((f) => ({
            name: f.name.trim() || "เพื่อน",
            amount: f.numericAmount,
          })),
          itemBreakdown,
          subtotal: mode === "items" ? itemized.subtotal : undefined,
          serviceCharge: mode === "items" ? itemized.serviceCharge : undefined,
          serviceChargePercent: mode === "items" ? scNum : undefined,
          vat: mode === "items" ? itemized.vat : undefined,
          vatPercent: mode === "items" ? vatNum : undefined,
        });
        if (cancelled) return;
        const fileName = `kebhom-split-${date.split("T")[0] || "bill"}.png`;
        const file = new File([blob], fileName, { type: "image/png" });
        nextUrl = URL.createObjectURL(blob);
        setReceiptUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setReceiptFile(file);
        setCanShareFile(!!navigator.canShare?.({ files: [file] }));
      } catch {
        // Ignore transient preview errors while typing
      } finally {
        if (!cancelled) setReceiptBusy(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    title,
    date,
    tripTag,
    repayDueDate,
    parsedTotal,
    myShare,
    computedFriends,
    itemBreakdown,
    mode,
    itemized.subtotal,
    itemized.serviceCharge,
    itemized.vat,
    scNum,
    vatNum,
  ]);

  const handleCopySummary = async (textToCopy = summaryText) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success("คัดลอกข้อความสรุปหารบิลแล้ว");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("คัดลอกไม่สำเร็จ");
    }
  };

  const addFriendRow = (presetName = "") => {
    const newId = makeFriendId();
    setFriends((prev) => {
      if (presetName) {
        const emptyIdx = prev.findIndex((r) => !r.name.trim());
        if (emptyIdx !== -1) {
          return prev.map((r, i) => (i === emptyIdx ? { ...r, name: presetName } : r));
        }
      }
      return [...prev, { id: newId, name: presetName, amount: "" }];
    });
  };

  const updateFriend = (id: string, patch: Partial<FriendRow>) => {
    setFriends((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeFriend = (id: string) => {
    setFriends((prev) => (prev.length > 1 ? prev.filter((f) => f.id !== id) : prev));
    setMenuItems((prev) =>
      prev.map((m) => ({
        ...m,
        consumerIds: m.consumerIds.filter((cid) => cid !== id),
      }))
    );
  };

  const addMenuItemRow = () => {
    setMenuItems((prev) => [
      ...prev,
      { id: makeItemId(), name: "", price: "", consumerIds: [...participantIds] },
    ]);
  };

  const updateMenuItem = (id: string, patch: Partial<MenuItemRow>) => {
    setMenuItems((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const toggleItemConsumer = (itemId: string, consumerId: string) => {
    setMenuItems((prev) =>
      prev.map((m) => {
        if (m.id !== itemId) return m;
        const exists = m.consumerIds.includes(consumerId);
        return {
          ...m,
          consumerIds: exists
            ? m.consumerIds.filter((cid) => cid !== consumerId)
            : [...m.consumerIds, consumerId],
        };
      })
    );
  };

  const toggleItemAllConsumers = (itemId: string) => {
    setMenuItems((prev) =>
      prev.map((m) => {
        if (m.id !== itemId) return m;
        const allSelected = participantIds.every((id) => m.consumerIds.includes(id));
        return {
          ...m,
          consumerIds: allSelected ? [] : [...participantIds],
        };
      })
    );
  };

  const removeMenuItem = (id: string) => {
    setMenuItems((prev) => (prev.length > 1 ? prev.filter((m) => m.id !== id) : prev));
  };

  const switchMode = (nextMode: SplitMode) => {
    if (nextMode === mode) return;
    if (nextMode === "custom") {
      if (mode === "equal") {
        setMyCustomAmount(includeMe && equalShares[0] ? equalShares[0].toFixed(2) : "");
        setFriends((prev) =>
          prev.map((f, idx) => {
            const val = equalShares[idx + (includeMe ? 1 : 0)] || 0;
            return { ...f, amount: val > 0 ? val.toFixed(2) : "" };
          })
        );
      } else if (mode === "items") {
        setTotalAmount(itemized.grandTotal > 0 ? itemized.grandTotal.toFixed(2) : totalAmount);
        setMyCustomAmount(includeMe && itemized.shares.me ? itemized.shares.me.toFixed(2) : "");
        setFriends((prev) =>
          prev.map((f) => {
            const val = itemized.shares[f.id] || 0;
            return { ...f, amount: val > 0 ? val.toFixed(2) : "" };
          })
        );
      }
    } else if (nextMode === "items" && menuItems.length === 0) {
      setMenuItems([{ id: makeItemId(), name: "", price: "", consumerIds: [...participantIds] }]);
    } else if (nextMode === "equal" && mode === "items" && itemized.grandTotal > 0) {
      setTotalAmount(itemized.grandTotal.toFixed(2));
    }
    setMode(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitLock.current) return;
    if (!navigator.onLine && !offlineEnabled) {
      toast.error("ออฟไลน์อยู่ กรุณาเชื่อมต่อก่อนบันทึก");
      return;
    }
    if (accounts.length > 0 && !accountId) {
      toast.error("กรุณาเลือกบัญชีที่จ่าย");
      return;
    }
    if (!validation.ok) {
      toast.error(validation.error || "กรุณาตรวจสอบข้อมูลให้ครบถ้วน");
      return;
    }

    submitLock.current = true;
    setSaving(true);
    try {
      const cleanTripTag = tripTag.replace(/^#/, "").trim();
      const tags = Array.from(new Set(["หารบิล", ...(cleanTripTag ? [cleanTripTag] : [])]));
      const now = Date.now();
      const batch = writeBatch(db);
      const txCollection = collection(db, "transactions");

      if (includeMe && myShare > 0) {
        batch.set(doc(txCollection), {
          userId: user.uid,
          accountId: accountId || null,
          toAccountId: null,
          amount: Math.round(myShare * 100) / 100,
          type: "expense",
          category,
          date,
          note: title.trim(),
          tags,
          createdAt: now,
        });
      }

      activeFriendsToSave.forEach((f, idx) => {
        batch.set(doc(txCollection), {
          userId: user.uid,
          accountId: accountId || null,
          toAccountId: null,
          amount: Math.round(f.numericAmount * 100) / 100,
          type: "expense",
          category: "ให้ยืม",
          date,
          note: f.name.trim(),
          tags,
          repayDueDate: repayDueDate || null,
          createdAt: now + idx + 1,
        });
      });

      const commitPromise = batch.commit();
      const savedSummary = summaryText;
      if (!navigator.onLine && offlineEnabled) {
        toast.info("รอซิงก์รายการหารบิลเมื่อกลับมาออนไลน์");
        void commitPromise.catch(() => toast.error("ซิงก์รายการหารบิลไม่สำเร็จ"));
      } else {
        await commitPromise;
        toast.success(
          `บันทึกหารบิล "${title.trim()}" แล้ว (รอรับคืน ${activeFriendsToSave.length} คน)`,
          {
            action: {
              label: "คัดลอกสรุป",
              onClick: () => void handleCopySummary(savedSummary),
            },
          }
        );
        if (includeMe && myShare > 0) {
          void triggerInstantBudgetAlert(user, "expense", category);
        }
      }
      resetForm();
    } catch (error) {
      console.error("Error saving split bill:", error);
      toast.error("ไม่สามารถบันทึกรายการหารบิลได้");
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  const quickFriendOptions = recentPeople.filter(
    (name) => !friends.some((f) => f.name.trim() === name)
  );
  const datePart = date.split("T")[0] || format(new Date(), "yyyy-MM-dd");
  const timePart = date.split("T")[1]?.slice(0, 5) || "00:00";

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-4 md:p-8 pb-24">
      <AppHeader
        title="หารบิล & กองกลางทริป"
        subtitle="แยกจ่ายรายเมนูและสร้างยอดรอรับคืนให้อัตโนมัติ"
        help="กรอกบิลที่จ่ายไปก่อน แยกเป็นรายจ่ายจริงส่วนของคุณและรายการ 'ให้ยืม' ของเพื่อนแต่ละคนให้อัตโนมัติ พร้อมสร้างรูปบิล PNG และคัดลอกข้อความส่งทวงได้ทันที"
        icon={<ReceiptText />}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={resetForm} className="gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ล้างฟอร์ม</span>
          </Button>
        }
      />

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)] items-start">
        {/* Left Column: Spacious Split Bill Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Card data-tour="split-basics">
            <CardContent className="p-4 sm:p-5 space-y-4">
              {/* Hero Total */}
              <div className="rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15 transition-all">
                <Label htmlFor="split-total" className="text-xs font-medium text-muted-foreground">
                  {mode === "items"
                    ? "ยอดรวมตามรายการในบิล (คำนวณอัตโนมัติ)"
                    : "ยอดรวมที่จ่ายไปก่อน (บาท)"}
                </Label>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold select-none text-primary">฿</span>
                  {mode === "items" ? (
                    <div className="text-3xl font-bold tabular-nums tracking-tight text-primary">
                      {fmtMoney(parsedTotal)}
                    </div>
                  ) : (
                    <input
                      id="split-total"
                      type="number"
                      inputMode="decimal"
                      min="0.01"
                      step="0.01"
                      placeholder="0.00"
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      required
                      className="w-full min-w-0 bg-transparent text-3xl font-bold tabular-nums tracking-tight outline-none text-primary placeholder:text-muted-foreground/40"
                    />
                  )}
                </div>
                {mode === "items" && (itemized.serviceCharge > 0 || itemized.vat > 0) && (
                  <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                    ค่าอาหาร ฿{fmtMoney(itemized.subtotal)}
                    {itemized.serviceCharge > 0 && ` + SC ฿${fmtMoney(itemized.serviceCharge)}`}
                    {itemized.vat > 0 && ` + VAT ฿${fmtMoney(itemized.vat)}`}
                  </p>
                )}
              </div>

              {/* Title + Account + Category */}
              <div className="space-y-1.5">
                <Label htmlFor="split-title" className="text-xs font-medium text-muted-foreground">
                  ชื่อบิล / รายการ
                </Label>
                <Input
                  id="split-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น ร้านชาบู, ค่าข้าวเย็น, ค่าที่พักหัวหิน"
                  required
                  className="h-10 rounded-xl"
                />
              </div>

              <div className={`grid gap-3 ${accounts.length > 0 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
                {accounts.length > 0 && (
                  <div className="space-y-1.5 min-w-0">
                    <Label className="text-xs font-medium text-muted-foreground">จ่ายจากบัญชี</Label>
                    <Select value={accountId} onValueChange={setAccountId} required>
                      <SelectTrigger className="w-full h-10 rounded-xl">
                        <SelectValue placeholder="เลือกบัญชี" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {accounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id}>
                            <div className="flex items-center gap-2 min-w-0">
                              {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                                <img
                                  src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon}
                                  alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name}
                                  className="w-4 h-4 rounded-sm shrink-0"
                                />
                              ) : (
                                <div
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: acc.color }}
                                />
                              )}
                              <span className="truncate">{acc.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1.5 min-w-0">
                  <Label className="text-xs font-medium text-muted-foreground">
                    หมวดรายจ่ายของเรา
                  </Label>
                  <Select value={category} onValueChange={setCategory} required>
                    <SelectTrigger className="w-full h-10 rounded-xl">
                      <SelectValue placeholder="เลือกหมวดหมู่" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {Object.entries(EXPENSE_CATEGORY_GROUPS).map(([group, cats]) => {
                        const filtered = cats.filter((c) => c !== "ให้ยืม");
                        if (filtered.length === 0) return null;
                        return (
                          <SelectGroup key={group}>
                            <SelectLabel className="bg-muted/30 px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                              {group}
                            </SelectLabel>
                            {filtered.map((cat) => (
                              <SelectItem key={cat} value={cat}>
                                {cat}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Date & Time */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-muted-foreground">วันที่และเวลา</Label>
                  <button
                    type="button"
                    onClick={() => setDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"))}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <Clock className="w-3 h-3" />
                    ตอนนี้
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <DatePicker
                      value={datePart}
                      onChange={(dPart) => {
                        if (!dPart) return;
                        setDate(`${dPart}T${timePart}`);
                      }}
                      className="rounded-xl"
                    />
                  </div>
                  <Input
                    type="time"
                    aria-label="เวลา"
                    value={timePart}
                    onChange={(e) => setDate(`${datePart}T${e.target.value || "00:00"}`)}
                    required
                    className="w-28 shrink-0 h-10 rounded-xl tabular-nums"
                  />
                </div>
              </div>

              {/* Mode Switcher */}
              <div data-tour="split-mode" className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/70 border border-border/40 text-xs sm:text-sm">
                {(
                  [
                    { id: "items", label: "แยกตามเมนู" },
                    { id: "equal", label: "หารเท่ากัน" },
                    { id: "custom", label: "กำหนดเอง" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchMode(tab.id)}
                    className={`h-9 rounded-lg font-medium transition-colors ${
                      mode === tab.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Participants */}
          <Card data-tour="split-participants">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                ผู้ร่วมบิล ({participantCount} คน)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <div className="flex items-center gap-2 rounded-xl border bg-muted/20 px-3 py-2.5">
                <input
                  id="split-include-me"
                  type="checkbox"
                  checked={includeMe}
                  onChange={(e) => setIncludeMe(e.target.checked)}
                  className="w-4 h-4 accent-primary shrink-0"
                />
                <label
                  htmlFor="split-include-me"
                  className="flex-1 min-w-0 text-sm font-medium cursor-pointer"
                >
                  ส่วนของฉัน
                  <span className="block text-xs font-normal text-muted-foreground">
                    {includeMe ? `บันทึกเป็นรายจ่ายหมวด "${category}"` : "จ่ายแทนเพื่อนทั้งหมด"}
                  </span>
                </label>
                {includeMe &&
                  (mode === "custom" ? (
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={myCustomAmount}
                      onChange={(e) => setMyCustomAmount(e.target.value)}
                      className="w-28 h-9 text-right rounded-lg tabular-nums bg-background"
                    />
                  ) : (
                    <span className="text-sm font-semibold tabular-nums text-foreground shrink-0">
                      ฿{fmtMoney(myShare)}
                    </span>
                  ))}
              </div>

              <div className="space-y-2">
                {computedFriends.map((friend, idx) => (
                  <div key={friend.id} className="flex items-center gap-2">
                    <Input
                      value={friend.name}
                      onChange={(e) => updateFriend(friend.id, { name: e.target.value })}
                      placeholder={`ชื่อเพื่อนคนที่ ${idx + 1}`}
                      className="flex-1 h-10 rounded-xl bg-background"
                    />
                    {mode === "custom" ? (
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={friend.amount}
                        onChange={(e) => updateFriend(friend.id, { amount: e.target.value })}
                        className="w-28 h-10 text-right rounded-xl bg-background tabular-nums shrink-0"
                      />
                    ) : (
                      <div className="w-28 h-10 rounded-xl border bg-muted/40 px-3 flex items-center justify-end text-sm font-semibold tabular-nums shrink-0">
                        ฿{fmtMoney(friend.numericAmount)}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeFriend(friend.id)}
                      disabled={friends.length === 1}
                      aria-label="ลบเพื่อน"
                      className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addFriendRow()}
                className="w-full h-9 rounded-xl border-dashed gap-1.5 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มเพื่อน
              </Button>

              {quickFriendOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-muted-foreground">เคยยืม:</span>
                  {quickFriendOptions.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => addFriendRow(name)}
                      className="text-xs px-2.5 py-0.5 rounded-full border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                      + {name}
                    </button>
                  ))}
                </div>
              )}

              {parsedTotal > 0 && mode === "custom" && validation.diff !== 0 && (
                <p className="text-xs text-destructive font-medium">
                  {validation.diff > 0
                    ? `ยังขาดอีก ฿${fmtMoney(validation.diff)} เพื่อให้ครบยอดรวม`
                    : `ยอดเกินมา ฿${fmtMoney(Math.abs(validation.diff))} กรุณาปรับให้ตรงยอดรวม`}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Itemized Menu Editor */}
          {mode === "items" && (
            <Card data-tour="split-items" className="border-primary/25">
              <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <Utensils className="w-4 h-4 text-primary" />
                  รายการอาหารในบิล ({menuItems.length})
                </CardTitle>
                <span className="text-xs text-muted-foreground">แตะเลือกคนที่กินแต่ละเมนู</span>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                {menuItems.map((item, idx) => {
                  const activeCount = item.consumerIds.filter((id) =>
                    participantIds.includes(id)
                  ).length;
                  const priceNum = parseFloat(item.price) || 0;
                  const allSelected =
                    participantIds.length > 0 &&
                    participantIds.every((id) => item.consumerIds.includes(id));

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border bg-muted/15 p-3 space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <Input
                          value={item.name}
                          onChange={(e) => updateMenuItem(item.id, { name: e.target.value })}
                          placeholder={`เมนูที่ ${idx + 1} เช่น ข้าวผัดปู`}
                          className="flex-1 h-10 rounded-xl bg-background"
                        />
                        <Input
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.01"
                          placeholder="ราคา"
                          value={item.price}
                          onChange={(e) => updateMenuItem(item.id, { price: e.target.value })}
                          className="w-28 h-10 text-right rounded-xl bg-background tabular-nums shrink-0"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeMenuItem(item.id)}
                          disabled={menuItems.length === 1}
                          aria-label="ลบเมนู"
                          className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleItemAllConsumers(item.id)}
                          className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                            allSelected
                              ? "bg-foreground text-background border-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          ทุกคน
                        </button>
                        {participantIds.map((pid) => {
                          const selected = item.consumerIds.includes(pid);
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => toggleItemConsumer(item.id, pid)}
                              className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                                selected
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {selected ? "✓ " : ""}
                              {participantNameMap[pid]}
                            </button>
                          );
                        })}
                        {priceNum > 0 && (
                          <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                            {activeCount > 0
                              ? `คนละ ฿${fmtMoney(priceNum / activeCount)}`
                              : "ยังไม่เลือกคนกิน"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addMenuItemRow}
                  className="w-full h-10 rounded-xl border-dashed gap-1.5 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มรายการเมนู
                </Button>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="split-sc" className="text-xs text-muted-foreground">
                        Service Charge (%)
                      </Label>
                      <button
                        type="button"
                        onClick={() => setServiceChargePct(scNum === 10 ? "" : "10")}
                        className="text-xs text-primary hover:underline"
                      >
                        {scNum === 10 ? "ล้าง" : "10%"}
                      </button>
                    </div>
                    <Input
                      id="split-sc"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      step="0.5"
                      placeholder="0"
                      value={serviceChargePct}
                      onChange={(e) => setServiceChargePct(e.target.value)}
                      className="h-9 rounded-xl bg-background tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="split-vat" className="text-xs text-muted-foreground">
                        VAT (%)
                      </Label>
                      <button
                        type="button"
                        onClick={() => setVatPct(vatNum === 7 ? "" : "7")}
                        className="text-xs text-primary hover:underline"
                      >
                        {vatNum === 7 ? "ล้าง" : "7%"}
                      </button>
                    </div>
                    <Input
                      id="split-vat"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      step="0.5"
                      placeholder="0"
                      value={vatPct}
                      onChange={(e) => setVatPct(e.target.value)}
                      className="h-9 rounded-xl bg-background tabular-nums"
                    />
                  </div>
                </div>

                {itemized.unassignedCount > 0 && (
                  <p className="text-xs text-destructive font-medium">
                    มี {itemized.unassignedCount} รายการที่ยังไม่ได้เลือกว่าใครกิน/จ่าย
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Trip Tag + Due Date */}
          <Card data-tour="split-meta">
            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="split-trip"
                  className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"
                >
                  <Hash className="w-3.5 h-3.5" /> แท็กทริป / กลุ่ม (ไม่บังคับ)
                </Label>
                <Input
                  id="split-trip"
                  value={tripTag}
                  onChange={(e) => setTripTag(e.target.value)}
                  placeholder="เช่น ทริปหัวหิน, ปาร์ตี้ปีใหม่"
                  className="h-10 rounded-xl"
                />
                {recentTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {recentTags.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => setTripTag(tg)}
                        className="text-xs px-2 py-0.5 rounded-md border border-border bg-muted/30 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      >
                        #{tg}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-primary font-semibold flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5" /> วันนัดคืน (ไม่บังคับ)
                  </Label>
                  {repayDueDate && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRepayDueDate("")}
                      className="h-6 px-2 text-xs text-muted-foreground"
                    >
                      ล้าง
                    </Button>
                  )}
                </div>
                <DatePicker
                  value={repayDueDate}
                  onChange={setRepayDueDate}
                  placeholder="เลือกวันนัดคืน"
                  className="rounded-xl"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "1 สัปดาห์", days: 7 },
                    { label: "2 สัปดาห์", days: 14 },
                    { label: "1 เดือน", days: 30 },
                  ].map(({ label, days }) => (
                    <Button
                      key={days}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setRepayDueDate(
                          format(addDays(new Date(`${datePart}T12:00:00`), days), "yyyy-MM-dd")
                        )
                      }
                      className="h-7 px-2.5 rounded-full text-xs"
                    >
                      +{label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Submit */}
          <div data-tour="split-actions" className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCopySummary()}
              disabled={parsedTotal <= 0}
              className="rounded-xl h-11 px-4 gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span>คัดลอกสรุป</span>
            </Button>
            <Button
              type="submit"
              disabled={saving || !validation.ok}
              className="flex-1 rounded-xl h-11 font-semibold"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกหารบิลเข้าระบบ"}
            </Button>
          </div>
        </form>

        {/* Right Column: Live Receipt Preview & Recent History */}
        <div className="space-y-4 lg:sticky lg:top-20">
          <Card data-tour="split-preview">
            <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold">ตัวอย่างรูปสรุปบิล</CardTitle>
              {receiptBusy && (
                <span className="text-xs text-muted-foreground">กำลังอัปเดต…</span>
              )}
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {parsedTotal > 0 ? (
                <>
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">ตัดเป็นรายจ่ายจริงของเรา</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        ฿{fmtMoney(myShare)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        สร้างยอดรอรับคืน ({activeFriendsToSave.length} คน)
                      </span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        ฿{fmtMoney(friendTotal)}
                      </span>
                    </div>
                  </div>

                  {receiptUrl ? (
                    <div className="max-h-[58vh] overflow-y-auto rounded-xl border bg-muted/20">
                      <img
                        src={receiptUrl}
                        alt="ตัวอย่างรูปสรุปหารบิล"
                        className="w-full h-auto block"
                      />
                    </div>
                  ) : (
                    <div className="h-48 rounded-xl border border-dashed flex items-center justify-center text-xs text-muted-foreground">
                      กำลังสร้างรูปบิล…
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      asChild
                      disabled={!receiptUrl || !receiptFile}
                      className="flex-1 rounded-xl h-10 gap-1.5"
                    >
                      <a href={receiptUrl || "#"} download={receiptFile?.name || "kebhom-split.png"}>
                        <ImageDown className="w-4 h-4" />
                        บันทึกรูป (PNG)
                      </a>
                    </Button>
                    {canShareFile && receiptFile && (
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl h-10 gap-1.5"
                        onClick={async () => {
                          try {
                            await navigator.share({ files: [receiptFile] });
                          } catch (error) {
                            if ((error as Error).name !== "AbortError") {
                              toast.error("แชร์ไม่ได้ กรุณาบันทึกรูปแทน");
                            }
                          }
                        }}
                      >
                        <Share2 className="w-4 h-4" />
                        แชร์
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-sm text-muted-foreground border border-dashed rounded-xl px-4">
                  <ReceiptText className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  กรอกรายการและราคาเพื่อให้ระบบสร้างรูปบิลสรุปสำหรับส่งเพื่อนอัตโนมัติ
                </div>
              )}
            </CardContent>
          </Card>

          {recentSplitHistory.length > 0 && (
            <Card data-tour="split-history">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  รายการหารบิลล่าสุด ({recentSplitHistory.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 divide-y divide-border/60">
                {recentSplitHistory.map((tx) => (
                  <div
                    key={tx.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {tx.note || tx.category}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {tx.category === "ให้ยืม" ? "รอรับคืน" : tx.category} ·{" "}
                        {formatThaiDate(new Date(tx.date), "d MMM")}
                      </p>
                    </div>
                    <span
                      className={`font-semibold tabular-nums shrink-0 ${
                        tx.category === "ให้ยืม"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-foreground"
                      }`}
                    >
                      ฿{fmtMoney(tx.amount)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
