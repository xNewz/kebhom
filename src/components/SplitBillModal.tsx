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
  Share2,
  Trash2,
  Users,
  Utensils,
} from "lucide-react";
import { collection, doc, writeBatch } from "firebase/firestore";
import { toast } from "sonner";

import { db, offlineEnabled } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import {
  EXPENSE_CATEGORY_GROUPS,
  EXTENDED_BANK_LISTS,
  type Account,
} from "@/types";
import {
  buildSplitSummaryText,
  computeItemizedSplit,
  splitEqually,
  validateSplitBill,
} from "@/lib/splitBill";
import { renderSplitBillReceiptBlob } from "@/lib/splitBillImage";
import { triggerInstantBudgetAlert } from "@/lib/triggerInstantAlert";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

interface Props {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
}

const makeFriendId = () => `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const makeItemId = () => `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const fmtMoney = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const SplitBillModal: React.FC<Props> = ({ isOpen, onClose, accounts }) => {
  const { user } = useAuth();
  const { transactions } = useFinanceData();

  const [title, setTitle] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [category, setCategory] = useState("อาหาร");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [tripTag, setTripTag] = useState("");
  const [repayDueDate, setRepayDueDate] = useState("");
  const [mode, setMode] = useState<SplitMode>("equal");
  const [includeMe, setIncludeMe] = useState(true);
  const [myCustomAmount, setMyCustomAmount] = useState("");
  const [friends, setFriends] = useState<FriendRow[]>([
    { id: makeFriendId(), name: "", amount: "" },
  ]);
  const [menuItems, setMenuItems] = useState<MenuItemRow[]>([]);
  const [serviceChargePct, setServiceChargePct] = useState("");
  const [vatPct, setVatPct] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generatingReceipt, setGeneratingReceipt] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<{
    url: string;
    file: File;
    share: boolean;
  } | null>(null);
  const submitLock = useRef(false);

  const closeReceiptPreview = () => {
    setReceiptPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  useEffect(() => {
    if (!isOpen) closeReceiptPreview();
    return () => {
      closeReceiptPreview();
    };
  }, [isOpen]);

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
      .slice(0, 8)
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
      .slice(0, 5)
      .map(([tag]) => tag);
  }, [transactions]);

  useEffect(() => {
    if (!isOpen) return;
    const initialFriendId = makeFriendId();
    setTitle("");
    setTotalAmount("");
    setCategory("อาหาร");
    setDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setTripTag("");
    setRepayDueDate("");
    setMode("equal");
    setIncludeMe(true);
    setMyCustomAmount("");
    setFriends([{ id: initialFriendId, name: "", amount: "" }]);
    setMenuItems([{ id: makeItemId(), name: "", price: "", consumerIds: ["me", initialFriendId] }]);
    setServiceChargePct("");
    setVatPct("");
    setCopied(false);
    setAccountId((current) =>
      accounts.some((a) => a.id === current) ? current : accounts[0]?.id || ""
    );
  }, [isOpen, accounts]);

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

  const handleOpenReceipt = async () => {
    if (parsedTotal <= 0 || generatingReceipt) return;
    setGeneratingReceipt(true);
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
      const fileName = `kebhom-split-${date.split("T")[0] || "bill"}.png`;
      const file = new File([blob], fileName, { type: "image/png" });
      const url = URL.createObjectURL(blob);
      setReceiptPreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          url,
          file,
          share: !!navigator.canShare?.({ files: [file] }),
        };
      });
    } catch (error) {
      console.error("Error generating receipt image:", error);
      toast.error("สร้างรูปบิลไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setGeneratingReceipt(false);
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

      // 1) รายจ่ายจริงส่วนของฉัน
      if (includeMe && myShare > 0) {
        const myDoc = doc(txCollection);
        batch.set(myDoc, {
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

      // 2) ยอดรอรับคืนเพื่อนแต่ละคน (category: "ให้ยืม") — ข้ามเพื่อนที่ยอดเป็น 0
      activeFriendsToSave.forEach((f, idx) => {
        const lendDoc = doc(txCollection);
        batch.set(lendDoc, {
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
              onClick: () => {
                void handleCopySummary(savedSummary);
              },
            },
          }
        );
        if (includeMe && myShare > 0) {
          void triggerInstantBudgetAlert(user, "expense", category);
        }
      }
      onClose();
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
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden rounded-2xl border bg-background shadow-2xl">
        <DialogHeader className="px-4 sm:px-5 pt-4 pb-3 border-b shrink-0 bg-background">
          <DialogTitle className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            หารบิล / กองกลางทริป
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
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
                <p className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                  ค่าอาหาร ฿{fmtMoney(itemized.subtotal)}
                  {itemized.serviceCharge > 0 && ` + SC ฿${fmtMoney(itemized.serviceCharge)}`}
                  {itemized.vat > 0 && ` + VAT ฿${fmtMoney(itemized.vat)}`}
                </p>
              )}
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <Label htmlFor="split-title" className="text-xs font-medium text-muted-foreground">
                ชื่อบิล / รายการ
              </Label>
              <Input
                id="split-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ค่าข้าวเย็น, ร้านชาบู, ค่าที่พักหัวหิน"
                required
                className="h-10 rounded-xl"
              />
            </div>

            {/* Account & Category */}
            <div className={`grid gap-3 ${accounts.length > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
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

            {/* Split Mode Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/70 border border-border/40 text-xs">
              {(
                [
                  { id: "equal", label: "หารเท่ากัน" },
                  { id: "items", label: "แยกตามเมนู" },
                  { id: "custom", label: "กำหนดเอง" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchMode(tab.id)}
                  className={`h-8 rounded-lg font-medium transition-colors ${
                    mode === tab.id
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Participants */}
            <div className="rounded-xl border bg-muted/20 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  ผู้ร่วมบิล ({participantCount} คน)
                </span>
                {mode === "items" && (
                  <span className="text-[11px] text-muted-foreground">
                    ยอดคำนวณจากเมนูด้านล่าง
                  </span>
                )}
              </div>

              {/* My share */}
              <div className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2">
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
                  <span className="block text-[11px] font-normal text-muted-foreground">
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
                      className="w-28 h-8 text-right rounded-lg tabular-nums"
                    />
                  ) : (
                    <span className="text-sm font-semibold tabular-nums text-foreground shrink-0">
                      ฿{fmtMoney(myShare)}
                    </span>
                  ))}
              </div>

              {/* Friends */}
              <div className="space-y-2">
                {computedFriends.map((friend, idx) => (
                  <div key={friend.id} className="flex items-center gap-2">
                    <Input
                      value={friend.name}
                      onChange={(e) => updateFriend(friend.id, { name: e.target.value })}
                      placeholder={`ชื่อเพื่อนคนที่ ${idx + 1}`}
                      className="flex-1 h-9 rounded-lg bg-background"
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
                        className="w-24 h-9 text-right rounded-lg bg-background tabular-nums shrink-0"
                      />
                    ) : (
                      <div className="w-24 h-9 rounded-lg border bg-muted/40 px-2 flex items-center justify-end text-sm font-semibold tabular-nums shrink-0">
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
                      className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addFriendRow()}
                  className="w-full h-9 rounded-lg border-dashed gap-1.5 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มเพื่อน
                </Button>

                {quickFriendOptions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-muted-foreground">เคยยืม:</span>
                    {quickFriendOptions.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => addFriendRow(name)}
                        className="text-xs px-2 py-0.5 rounded-full border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      >
                        + {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {parsedTotal > 0 && mode === "custom" && validation.diff !== 0 && (
                <p className="text-xs text-destructive font-medium">
                  {validation.diff > 0
                    ? `ยังขาดอีก ฿${fmtMoney(validation.diff)} เพื่อให้ครบยอดรวม`
                    : `ยอดเกินมา ฿${fmtMoney(Math.abs(validation.diff))} กรุณาปรับให้ตรงยอดรวม`}
                </p>
              )}
            </div>

            {/* Itemized Menu Editor (only in "items" mode) */}
            {mode === "items" && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-primary" />
                    รายการในบิล ({menuItems.length})
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    แตะชื่อคนที่กินเมนูนั้น
                  </span>
                </div>

                <div className="space-y-2.5">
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
                        className="rounded-xl border bg-background p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <Input
                            value={item.name}
                            onChange={(e) => updateMenuItem(item.id, { name: e.target.value })}
                            placeholder={`เมนูที่ ${idx + 1} เช่น ข้าวผัดปู`}
                            className="flex-1 h-9 rounded-lg"
                          />
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            step="0.01"
                            placeholder="ราคา"
                            value={item.price}
                            onChange={(e) => updateMenuItem(item.id, { price: e.target.value })}
                            className="w-24 h-9 text-right rounded-lg tabular-nums shrink-0"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeMenuItem(item.id)}
                            disabled={menuItems.length === 1}
                            aria-label="ลบเมนู"
                            className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleItemAllConsumers(item.id)}
                            className={`text-[11px] px-2 py-0.5 rounded-full border font-medium transition-colors ${
                              allSelected
                                ? "bg-foreground text-background border-foreground"
                                : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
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
                                className={`text-[11px] px-2.5 py-0.5 rounded-full border font-medium transition-colors ${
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
                            <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
                              {activeCount > 0
                                ? `คนละ ฿${fmtMoney(priceNum / activeCount)}`
                                : "ยังไม่เลือกคนกิน"}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addMenuItemRow}
                  className="w-full h-9 rounded-lg border-dashed bg-background gap-1.5 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มรายการเมนู
                </Button>

                {/* Optional SC / VAT */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="split-sc" className="text-[11px] text-muted-foreground">
                        Service Charge (%)
                      </Label>
                      <button
                        type="button"
                        onClick={() => setServiceChargePct(scNum === 10 ? "" : "10")}
                        className="text-[10px] text-primary hover:underline"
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
                      className="h-8 rounded-lg bg-background tabular-nums text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="split-vat" className="text-[11px] text-muted-foreground">
                        VAT (%)
                      </Label>
                      <button
                        type="button"
                        onClick={() => setVatPct(vatNum === 7 ? "" : "7")}
                        className="text-[10px] text-primary hover:underline"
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
                      className="h-8 rounded-lg bg-background tabular-nums text-xs"
                    />
                  </div>
                </div>

                {itemized.unassignedCount > 0 && (
                  <p className="text-xs text-destructive font-medium">
                    มี {itemized.unassignedCount} รายการที่ยังไม่ได้เลือกว่าใครกิน/จ่าย
                  </p>
                )}
              </div>
            )}

            {/* Optional Trip Tag */}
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
                className="h-9 rounded-xl"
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

            {/* Optional Due Date */}
            <div className="space-y-2 p-3 bg-secondary/40 border border-primary/15 rounded-xl">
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

            {/* Summary Preview */}
            {parsedTotal > 0 && (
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
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 border-t bg-background/95 backdrop-blur px-4 sm:px-5 py-3 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCopySummary()}
              disabled={parsedTotal <= 0}
              className="rounded-xl h-11 px-3 gap-1.5 shrink-0"
              aria-label="คัดลอกสรุป"
              title="คัดลอกข้อความสรุป"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span className="hidden sm:inline">คัดลอก</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleOpenReceipt()}
              disabled={parsedTotal <= 0 || generatingReceipt}
              className="rounded-xl h-11 px-3 gap-1.5 shrink-0"
              aria-label="บันทึกรูปบิล"
              title="สร้างและบันทึกรูปบิล PNG"
            >
              <ImageDown className="w-4 h-4" />
              <span className="hidden sm:inline">
                {generatingReceipt ? "กำลังสร้าง..." : "รูปบิล"}
              </span>
            </Button>
            <Button
              type="submit"
              disabled={saving || !validation.ok}
              className="flex-1 rounded-xl h-11 font-semibold"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกหารบิล"}
            </Button>
          </div>
        </form>
      </DialogContent>

      <Dialog open={!!receiptPreview} onOpenChange={(open) => !open && closeReceiptPreview()}>
        <DialogContent className="w-[94vw] sm:max-w-md max-h-[92dvh] overflow-y-auto gap-3 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">รูปสรุปหารบิล (PNG)</DialogTitle>
          </DialogHeader>
          {receiptPreview && (
            <>
              <div className="max-h-[58dvh] overflow-y-auto rounded-xl border bg-muted/20">
                <img
                  src={receiptPreview.url}
                  alt="ตัวอย่างรูปสรุปหารบิล"
                  className="w-full h-auto block"
                />
              </div>
              <div className="flex gap-2">
                <Button asChild className="flex-1 rounded-xl h-10 gap-1.5">
                  <a href={receiptPreview.url} download={receiptPreview.file.name}>
                    <ImageDown className="w-4 h-4" />
                    บันทึกรูป (PNG)
                  </a>
                </Button>
                {receiptPreview.share && (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl h-10 gap-1.5"
                    onClick={async () => {
                      try {
                        await navigator.share({ files: [receiptPreview.file] });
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
          )}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
};
