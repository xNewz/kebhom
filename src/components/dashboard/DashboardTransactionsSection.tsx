"use client";

import type { Account, Transaction } from "@/types";
import { EXTENDED_BANK_LISTS, isLendingTransaction } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowRight,
  Edit2,
  FileSpreadsheet,
  Hash,
  HeartHandshake,
  MoreVertical,
  Search,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import { format } from "date-fns";
import { formatThaiDate } from "@/lib/utils";
import { TransactionIcon } from "@/components/TransactionIcon";
import { TransactionAmount } from "@/components/TransactionAmount";
import { TransactionImage } from "@/components/TransactionImage";
import { formatBaht } from "./formatters";

interface DashboardTransactionsSectionProps {
  loadingTxs: boolean;
  hideBalance: boolean;
  transactions: Transaction[];
  filteredTransactionsCount: number;
  transactionsForTable: Transaction[];
  paginatedTransactions: Transaction[];
  accounts: Account[];
  cycleStartDate: Date;
  daysInMonth: number;
  availableCategories: string[];
  availableTags: Array<{ tag: string; count: number }>;
  tableSearch: string;
  onTableSearchChange: (val: string) => void;
  tableTypeFilter: "all" | "expense" | "income" | "transfer";
  onTableTypeFilterChange: (val: "all" | "expense" | "income" | "transfer") => void;
  tableCategoryFilter: string;
  onTableCategoryFilterChange: (val: string) => void;
  tableAccountFilter: string;
  onTableAccountFilterChange: (val: string) => void;
  tableDateFilter: string;
  onTableDateFilterChange: (val: string) => void;
  tableTagFilter: string;
  onTableTagFilterChange: (val: string) => void;
  hasActiveTableFilters: boolean;
  filteredTableTotals: { income: number; expense: number };
  onResetTableFilters: () => void;
  onExport: () => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onViewTx: (tx: Transaction) => void;
  onEditTx: (tx: Transaction) => void;
  onDeleteTx: (id: string) => void;
  onToggleForgiveDebt: (tx: Transaction) => void;
}

export function DashboardTransactionsSection({
  loadingTxs,
  hideBalance,
  transactions,
  filteredTransactionsCount,
  transactionsForTable,
  paginatedTransactions,
  accounts,
  cycleStartDate,
  daysInMonth,
  availableCategories,
  availableTags,
  tableSearch,
  onTableSearchChange,
  tableTypeFilter,
  onTableTypeFilterChange,
  tableCategoryFilter,
  onTableCategoryFilterChange,
  tableAccountFilter,
  onTableAccountFilterChange,
  tableDateFilter,
  onTableDateFilterChange,
  tableTagFilter,
  onTableTagFilterChange,
  hasActiveTableFilters,
  filteredTableTotals,
  onResetTableFilters,
  onExport,
  currentPage,
  totalPages,
  onPageChange,
  onViewTx,
  onEditTx,
  onDeleteTx,
  onToggleForgiveDebt,
}: DashboardTransactionsSectionProps) {
  return (
    <section id="transactions-section" data-tour="transactions-section">
      <Card className="shadow-none overflow-hidden">
        <CardHeader className="border-b border-border py-3.5 px-4 sm:px-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm sm:text-base font-semibold">ธุรกรรมล่าสุด</CardTitle>
              {!loadingTxs && (
                <Badge variant="secondary" className="text-[11px] font-medium tabular-nums">
                  {transactionsForTable.length} รายการ
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="relative flex-1 sm:flex-initial min-w-[160px] sm:w-[200px]">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={tableSearch}
                  onChange={(e) => onTableSearchChange(e.target.value)}
                  placeholder="ค้นหาบันทึก, หมวด, #แท็ก..."
                  className="h-8 pl-8 pr-7 text-xs bg-background"
                />
                {tableSearch && (
                  <button
                    type="button"
                    onClick={() => onTableSearchChange("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="ล้างคำค้นหา"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <Select
                value={tableTypeFilter}
                onValueChange={(val) =>
                  onTableTypeFilterChange(val as "all" | "expense" | "income" | "transfer")
                }
              >
                <SelectTrigger className="w-[100px] sm:w-[110px] h-8 text-xs bg-background">
                  <SelectValue placeholder="ประเภท" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">ทุกประเภท</SelectItem>
                  <SelectItem value="expense" className="text-xs">รายจ่าย</SelectItem>
                  <SelectItem value="income" className="text-xs">รายรับ</SelectItem>
                  <SelectItem value="transfer" className="text-xs">โอนเงิน</SelectItem>
                </SelectContent>
              </Select>

              <Select value={tableCategoryFilter} onValueChange={onTableCategoryFilterChange}>
                <SelectTrigger className="w-[115px] sm:w-[130px] h-8 text-xs bg-background">
                  <SelectValue placeholder="หมวดหมู่" />
                </SelectTrigger>
                <SelectContent className="max-h-[250px]">
                  <SelectItem value="all" className="text-xs">ทุกหมวดหมู่</SelectItem>
                  {availableCategories.map((cat) => (
                    <SelectItem key={cat} value={cat} className="text-xs">
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={tableAccountFilter} onValueChange={onTableAccountFilterChange}>
                <SelectTrigger className="w-[110px] sm:w-[130px] h-8 text-xs bg-background">
                  <SelectValue placeholder="บัญชี" />
                </SelectTrigger>
                <SelectContent className="max-h-[250px]">
                  <SelectItem value="all" className="text-xs">
                    ทุกบัญชี
                  </SelectItem>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id} className="text-xs">
                      <div className="flex items-center gap-1.5">
                        {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                          <img
                            src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon}
                            alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name}
                            className="w-3.5 h-3.5 rounded-sm"
                          />
                        ) : (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: acc.color }}
                          />
                        )}
                        <span className="truncate max-w-[90px]">{acc.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={tableDateFilter} onValueChange={onTableDateFilterChange}>
                <SelectTrigger className="w-[110px] sm:w-[122px] h-8 text-xs bg-background">
                  <SelectValue placeholder="วันที่" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  <SelectItem value="all" className="text-xs">
                    ทั้งหมด (รอบนี้)
                  </SelectItem>
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const d = new Date(cycleStartDate);
                    d.setDate(d.getDate() + i);
                    return (
                      <SelectItem key={i} value={format(d, "yyyy-MM-dd")} className="text-xs">
                        {formatThaiDate(d, "d MMM")}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                onClick={onExport}
                disabled={filteredTransactionsCount === 0}
                className="h-8 px-2.5 text-xs gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Excel</span>
              </Button>
              <TransactionImage
                transactions={transactions}
                filtered={transactionsForTable}
                accounts={accounts}
                hidden={hideBalance}
              />
            </div>
          </div>

          {/* Clickable #tag filter strip */}
          {availableTags.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scroller">
              <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <button
                type="button"
                onClick={() => onTableTagFilterChange("all")}
                className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                  tableTagFilter === "all"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                ทุกแท็ก
              </button>
              {availableTags.map(({ tag, count }) => {
                const active = tableTagFilter === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTableTagFilterChange(active ? "all" : tag)}
                    className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border transition-colors tabular-nums ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    #{tag} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Filtered summary bar */}
          {hasActiveTableFilters && (
            <div className="flex items-center justify-between gap-2 flex-wrap rounded-lg border border-border/70 bg-muted/25 px-3 py-1.5 text-xs">
              <div className="flex items-center gap-3 flex-wrap tabular-nums">
                <span className="text-muted-foreground">สรุปที่กรอง:</span>
                {filteredTableTotals.income > 0 && (
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    รับ {hideBalance ? "฿***" : formatBaht(filteredTableTotals.income, true)}
                  </span>
                )}
                {filteredTableTotals.expense > 0 && (
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    จ่าย -{hideBalance ? "฿***" : formatBaht(filteredTableTotals.expense)}
                  </span>
                )}
                {filteredTableTotals.income === 0 && filteredTableTotals.expense === 0 && (
                  <span className="text-muted-foreground">฿0</span>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onResetTableFilters}
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1"
              >
                <X className="w-3 h-3" />
                ล้างตัวกรอง
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {loadingTxs ? (
            <div className="p-4 sm:p-5 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : transactionsForTable.length > 0 ? (
            <div className="divide-y divide-border/70">
              {paginatedTransactions.map((tx, idx) => {
                const acc = accounts.find((a) => a.id === tx.accountId);
                const toAcc = accounts.find((a) => a.id === tx.toAccountId);
                const isTransfer = tx.type === "transfer";

                return (
                  <div
                    key={tx.id}
                    onClick={() => onViewTx(tx)}
                    className={`group flex justify-between items-center p-3 sm:px-5 sm:py-3.5 hover:bg-accent/40 active:bg-accent/60 transition-colors duration-150 relative gap-2.5 sm:gap-4 cursor-pointer${
                      idx >= 8 ? " deferred-row" : ""
                    }`}
                  >
                    {acc && (
                      <div
                        className="absolute top-0 left-0 w-1 h-full"
                        style={{ backgroundColor: isTransfer ? "#3b82f6" : acc.color }}
                      />
                    )}

                    <div className="flex items-center gap-3 flex-1 min-w-0 pl-1">
                      <TransactionIcon
                        transaction={tx}
                        className="w-9 h-9 sm:w-10 sm:h-10 text-xs sm:text-sm shrink-0"
                        iconClassName="w-4 h-4"
                      />

                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="font-medium text-foreground truncate text-sm">
                          {isTransfer
                            ? "โอนเงิน"
                            : (tx.category === "ให้ยืม" || tx.category === "ได้รับคืน") && tx.note
                              ? `${tx.category}: ${tx.note}`
                              : tx.category}
                        </span>

                        {/* Mobile subtitle */}
                        <div className="flex items-center gap-1.5 mt-0.5 min-w-0 sm:hidden">
                          <span className="text-[11px] text-muted-foreground truncate">
                            {formatThaiDate(tx.date, "d MMM HH:mm")}
                          </span>
                          {isTransfer ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium truncate max-w-[90px]">
                              {acc?.name}→{toAcc?.name}
                            </span>
                          ) : acc ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground truncate max-w-[72px]">
                              {acc.name}
                            </span>
                          ) : null}
                          {tx.category === "ให้ยืม" && tx.isForgiven && (
                            <HeartHandshake className="w-3 h-3 text-rose-500 shrink-0" />
                          )}
                        </div>

                        {/* Desktop subtitle */}
                        <div className="hidden sm:flex items-center gap-2 mt-0.5 flex-wrap min-w-0">
                          {isTransfer ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 font-medium inline-flex items-center gap-1 truncate max-w-[200px]">
                              <span className="truncate">{acc?.name}</span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                              <span className="truncate">{toAcc?.name}</span>
                            </span>
                          ) : acc ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-medium truncate max-w-[120px]">
                              {acc.name}
                            </span>
                          ) : null}
                          {tx.category === "ให้ยืม" && tx.isForgiven ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-400 font-medium inline-flex items-center gap-1">
                              <HeartHandshake className="w-3 h-3" />
                              ยกหนี้แล้ว
                            </span>
                          ) : isLendingTransaction(tx) ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 font-medium">
                              ไม่นับในงบ
                            </span>
                          ) : null}
                          <span className="text-xs text-muted-foreground truncate flex-1 min-w-0">
                            {formatThaiDate(tx.date, "d MMM yyyy HH:mm")}
                            {tx.note && ` · ${tx.note}`}
                          </span>
                        </div>

                        {tx.tags && tx.tags.length > 0 && (
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {tx.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onTableTagFilterChange(tableTagFilter === tag ? "all" : tag);
                                }}
                                className={`text-[10px] px-1.5 py-0.5 rounded font-medium transition-colors ${
                                  tableTagFilter === tag
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-primary/10 text-primary hover:bg-primary/20"
                                }`}
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                      <div className="flex flex-col items-end tabular-nums">
                        <TransactionAmount
                          transaction={tx}
                          className="text-xs sm:text-sm font-semibold tabular-nums"
                          minimumFractionDigits={2}
                          maximumFractionDigits={2}
                        />
                        {isLendingTransaction(tx) && (
                          <span className="text-[10px] text-muted-foreground">
                            {tx.category === "ให้ยืม" ? "ให้ยืม" : "รับคืน"}
                          </span>
                        )}
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {tx.category === "ให้ยืม" && (
                            <>
                              <DropdownMenuItem
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleForgiveDebt(tx);
                                }}
                                className="cursor-pointer text-amber-600 dark:text-amber-400 focus:text-amber-600"
                              >
                                <HeartHandshake className="h-4 w-4 mr-2" />
                                {tx.isForgiven ? "ยกเลิกการยกหนี้" : "ยกหนี้ให้ (คิดเป็นรายจ่าย)"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          )}
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditTx(tx);
                            }}
                            className="cursor-pointer"
                          >
                            <Edit2 className="h-4 w-4 mr-2" /> แก้ไขรายการ
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteTx(tx.id);
                            }}
                            className="text-destructive focus:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4 mr-2" /> ลบรายการ
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}

              {totalPages > 1 && (
                <div className="flex justify-between items-center px-4 sm:px-5 py-3 bg-muted/15 text-xs">
                  <span className="text-muted-foreground tabular-nums">
                    หน้า {currentPage} จาก {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                      disabled={currentPage === 1}
                      className="h-7 text-xs px-3"
                    >
                      ก่อนหน้า
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                      disabled={currentPage === totalPages}
                      className="h-7 text-xs px-3"
                    >
                      ถัดไป
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground flex flex-col items-center px-4">
              <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-3">
                <TrendingDown className="w-6 h-6 opacity-40" />
              </div>
              <p className="mb-1 font-medium text-foreground text-sm">
                {hasActiveTableFilters ? "ไม่พบรายการที่ตรงกับเงื่อนไขที่กรอง" : "ยังไม่มีรายการในรอบนี้"}
              </p>
              {hasActiveTableFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onResetTableFilters}
                  className="mt-2 h-8 text-xs gap-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  ล้างตัวกรองทั้งหมด
                </Button>
              ) : (
                <p className="text-xs">เพิ่มรายการแรกเพื่อเริ่มติดตามรายรับ–รายจ่ายของคุณ</p>
              )}
              {accounts.length === 0 && (
                <p className="text-xs text-destructive mt-2">
                  กรุณาสร้างบัญชีก่อนเพิ่มรายการธุรกรรม
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
