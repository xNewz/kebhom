"use client";

import type { Account } from "@/types";
import { EXTENDED_BANK_LISTS } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Clock,
  CreditCard,
  Edit2,
  HeartHandshake,
  History,
  MoreVertical,
  Plus,
  Scale,
  Trash2,
  Users,
} from "lucide-react";
import { formatThaiDate } from "@/lib/utils";
import { computeLendReminders, describeReminder } from "@/lib/lendReminders";
import { formatBaht } from "./formatters";

export interface OutstandingLendItem {
  note: string;
  totalLent: number;
  totalReceived: number;
  totalForgiven: number;
  balance: number;
  latestDate: string;
}

type LendReminderItem = ReturnType<typeof computeLendReminders>[number];

interface DashboardAccountsSectionProps {
  loadingAccs: boolean;
  accounts: Account[];
  hideBalance: boolean;
  getAccountBalance: (accountId: string) => number;
  onAddAccount: () => void;
  onEditAccount: (acc: Account) => void;
  onReconcileAccount?: (acc: Account) => void;
  onDeleteAccount: (id: string) => void;
  outstandingLends: OutstandingLendItem[];
  totalOutstandingLend: number;
  reminderByNote: Record<string, LendReminderItem>;
  onOpenLendingHistory: () => void;
  onForgivePerson: (personName: string, remainingBalance: number) => void;
}

export function DashboardAccountsSection({
  loadingAccs,
  accounts,
  hideBalance,
  getAccountBalance,
  onAddAccount,
  onEditAccount,
  onReconcileAccount,
  onDeleteAccount,
  outstandingLends,
  totalOutstandingLend,
  reminderByNote,
  onOpenLendingHistory,
  onForgivePerson,
}: DashboardAccountsSectionProps) {
  return (
    <>
      {/* My Accounts */}
      <section data-tour="accounts-section" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold tracking-tight">บัญชีของฉัน</h2>
            {!loadingAccs && (
              <Badge variant="secondary" className="text-[11px] font-medium tabular-nums">
                {accounts.length}
              </Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onAddAccount}
            className="text-xs text-muted-foreground hover:text-foreground h-8 px-2 gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            เพิ่มบัญชี
          </Button>
        </div>

        {loadingAccs ? (
          <div className="flex gap-3 overflow-x-auto pb-2 scroller">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-52 sm:w-60 shrink-0 rounded-xl" />
            ))}
          </div>
        ) : accounts.length > 0 ? (
          <div className="flex gap-3 overflow-x-auto pb-2 pt-0.5 snap-x snap-mandatory scroller">
            {accounts.map((acc) => {
              const bal = getAccountBalance(acc.id);
              return (
                <Card
                  key={acc.id}
                  className="w-48 sm:w-60 shrink-0 snap-start shadow-none interactive-card hover:border-primary/60 relative overflow-hidden group cursor-pointer"
                  onClick={() => onEditAccount(acc)}
                >
                  <div
                    className="absolute top-0 left-0 w-1 h-full transition-all duration-150 group-hover:w-1.5"
                    style={{ backgroundColor: acc.color }}
                  />
                  <CardHeader className="py-3 px-4 flex flex-row items-center justify-between space-y-0 pb-1.5">
                    <CardTitle className="text-xs sm:text-sm font-medium truncate flex items-center gap-2 text-muted-foreground">
                      {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                        <img
                          src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon}
                          alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name}
                          className="w-4 h-4 rounded-sm shrink-0"
                        />
                      ) : (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: acc.color }}
                        />
                      )}
                      <span className="truncate">{acc.name}</span>
                    </CardTitle>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 -mr-1 card-actions"
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`จัดการบัญชี ${acc.name}`}
                        >
                          <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {onReconcileAccount && (
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              onReconcileAccount(acc);
                            }}
                            className="cursor-pointer"
                          >
                            <Scale className="h-4 w-4 mr-2" /> เช็กยอดจริง
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditAccount(acc);
                          }}
                          className="cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4 mr-2" /> แก้ไขบัญชี
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAccount(acc.id);
                          }}
                          className="text-destructive focus:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> ลบบัญชี
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardHeader>
                  <CardContent className="px-4 pb-3.5 pt-0">
                    <div
                      className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums ${
                        bal >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {hideBalance
                        ? "฿***"
                        : `฿${bal.toLocaleString("th-TH", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed shadow-none bg-transparent">
            <CardContent className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <div className="w-11 h-11 rounded-full bg-muted flex items-center justify-center mb-2">
                <CreditCard className="w-5 h-5 opacity-50" />
              </div>
              <p className="font-medium text-sm text-foreground">ยังไม่มีบัญชี</p>
              <Button variant="link" onClick={onAddAccount} className="mt-0.5 text-xs">
                สร้างบัญชีแรกของคุณ
              </Button>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Outstanding Lends */}
      {outstandingLends.length > 0 && (
        <section>
          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-3 flex flex-row items-center justify-between space-y-0 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-violet-500 shrink-0" />
                <div className="min-w-0">
                  <CardTitle className="text-sm sm:text-base font-semibold truncate">
                    ให้ยืมที่ยังไม่ได้คืน
                  </CardTitle>
                  <CardDescription className="text-xs">
                    รวมค้างรับ {hideBalance ? "฿***" : formatBaht(totalOutstandingLend)} ({outstandingLends.length} รายการ)
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={onOpenLendingHistory}
                className="text-xs gap-1.5 h-8 px-2.5 shrink-0"
              >
                <History className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ประวัติทั้งหมด</span>
              </Button>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {outstandingLends.map((lend) => (
                  <div
                    key={lend.note}
                    className="flex justify-between items-center rounded-lg border border-border/70 bg-muted/20 p-3 gap-2.5"
                  >
                    <div className="flex flex-col min-w-0 flex-1 space-y-0.5">
                      <span className="font-semibold text-sm truncate">{lend.note}</span>
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1 flex-wrap">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{formatThaiDate(lend.latestDate, "d MMM yy")}</span>
                        {reminderByNote[lend.note] && (() => {
                          const r = reminderByNote[lend.note];
                          const variant =
                            r.status === "overdue"
                              ? "destructive"
                              : r.status === "today"
                                ? "secondary"
                                : "outline";
                          return (
                            <Badge
                              variant={variant}
                              className="px-1.5 py-0 text-[10px] font-medium whitespace-nowrap"
                            >
                              {r.status === "scheduled"
                                ? `นัด ${formatThaiDate(r.dueDate, "d MMM")}`
                                : describeReminder(r)}
                            </Badge>
                          );
                        })()}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-sm sm:text-base tabular-nums text-violet-600 dark:text-violet-400">
                        {hideBalance ? "฿***" : formatBaht(lend.balance)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onForgivePerson(lend.note, lend.balance)}
                        className="text-xs h-7 px-2 gap-1 shrink-0"
                        title="ยกหนี้ให้ทั้งหมด (คิดเป็นรายจ่าย)"
                      >
                        <HeartHandshake className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">ยกหนี้</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      )}
    </>
  );
}
