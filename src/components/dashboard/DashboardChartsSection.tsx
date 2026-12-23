"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HelpTip } from "@/components/HelpTip";
import { BarChart2, ChevronDown } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { type MobileChartTab, PIE_COLORS, formatAxisBaht, formatBaht } from "./formatters";

export interface PieChartItem {
  name: string;
  value: number;
  share: number;
}

export interface DailyChartPoint {
  day: number;
  displayDate: string;
  income: number;
  expense: number;
}

interface DashboardChartsSectionProps {
  isDesktop: boolean | null;
  loadingTxs: boolean;
  hideBalance: boolean;
  mobileChartsOpen: boolean;
  onToggleMobileCharts: () => void;
  mobileChartTab: MobileChartTab;
  onMobileChartTabChange: (tab: MobileChartTab) => void;
  pieChartData: PieChartItem[];
  dailyData: DailyChartPoint[];
  hasFilteredTransactions: boolean;
}

export function DashboardChartsSection({
  isDesktop,
  loadingTxs,
  hideBalance,
  mobileChartsOpen,
  onToggleMobileCharts,
  mobileChartTab,
  onMobileChartTabChange,
  pieChartData,
  dailyData,
  hasFilteredTransactions,
}: DashboardChartsSectionProps) {
  return (
    <section>
      {/* Mobile: Collapsible chart with tabs */}
      {isDesktop === false && (
        <Card className="shadow-none overflow-hidden">
          <Button
            type="button"
            variant="ghost"
            onClick={onToggleMobileCharts}
            className="w-full flex items-center justify-between p-4 h-auto rounded-none"
          >
            <span className="text-sm font-semibold flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-primary" />
              กราฟสรุปรอบนี้
            </span>
            <ChevronDown
              className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                mobileChartsOpen ? "rotate-180" : ""
              }`}
            />
          </Button>
          {mobileChartsOpen && (
            <div className="border-t p-3.5 space-y-3 ui-reveal">
              <Tabs
                value={mobileChartTab}
                onValueChange={(v) => onMobileChartTabChange(v as MobileChartTab)}
              >
                <TabsList className="grid w-full grid-cols-2 h-8">
                  <TabsTrigger value="pie" className="text-xs h-6">
                    หมวดหมู่
                  </TabsTrigger>
                  <TabsTrigger value="bar" className="text-xs h-6">
                    รายวัน
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <div>
                {mobileChartTab === "pie" ? (
                  loadingTxs ? (
                    <Skeleton className="h-[200px] w-[200px] mx-auto rounded-full" />
                  ) : pieChartData.length > 0 ? (
                    <div className="h-[230px] w-full">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                        <PieChart>
                          <Pie
                            data={pieChartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={56}
                            outerRadius={78}
                            paddingAngle={3}
                            dataKey="value"
                            stroke="none"
                          >
                            {pieChartData.map((_entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={PIE_COLORS[index % PIE_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value: any) => formatBaht(Number(value))}
                            contentStyle={{
                              backgroundColor: "hsl(var(--card))",
                              color: "hsl(var(--foreground))",
                              borderRadius: "10px",
                              border: "1px solid hsl(var(--border))",
                              fontSize: "12px",
                            }}
                          />
                          <Legend iconType="circle" wrapperStyle={{ fontSize: "11px" }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
                      ไม่มีรายจ่ายในรอบนี้
                    </div>
                  )
                ) : loadingTxs ? (
                  <Skeleton className="h-[200px] w-full" />
                ) : hasFilteredTransactions ? (
                  <div className="h-[230px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <BarChart data={dailyData} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="hsl(var(--border))"
                        />
                        <XAxis
                          dataKey="day"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                          dy={5}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={formatAxisBaht}
                        />
                        <Tooltip
                          formatter={(value: any, name: any) => [
                            formatBaht(Number(value)),
                            name === "income" ? "รายรับ" : "รายจ่าย",
                          ]}
                          labelFormatter={(label, payload) =>
                            payload && payload.length > 0
                              ? `วันที่ ${payload[0].payload.displayDate}`
                              : `วันที่ ${label}`
                          }
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            color: "hsl(var(--foreground))",
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            fontSize: "11px",
                          }}
                        />
                        <Legend
                          formatter={(value) => (value === "income" ? "รายรับ" : "รายจ่าย")}
                          iconType="circle"
                          wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                        />
                        <Bar dataKey="income" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={14} />
                        <Bar dataKey="expense" fill="#f43f5e" radius={[3, 3, 0, 0]} maxBarSize={14} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
                    ไม่มีข้อมูลในรอบนี้
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Desktop: Side-by-side charts */}
      {isDesktop === true && (
        <div className="grid grid-cols-12 gap-4">
          <Card className="shadow-none col-span-5">
            <CardHeader className="p-5 pb-2">
              <CardTitle className="text-base font-semibold">สัดส่วนรายจ่ายตามหมวดหมู่</CardTitle>
              <CardDescription className="text-xs">
                {pieChartData.length > 0
                  ? `ทั้งหมด ${pieChartData.length} หมวดหมู่`
                  : "ยังไม่มีรายจ่ายในรอบนี้"}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 pt-2">
              {loadingTxs ? (
                <Skeleton className="h-[260px] w-full" />
              ) : pieChartData.length > 0 ? (
                <div className="space-y-4">
                  <div className="h-[190px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <PieChart>
                        <Pie
                          data={pieChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={80}
                          paddingAngle={3}
                          dataKey="value"
                          stroke="none"
                        >
                          {pieChartData.map((_entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={PIE_COLORS[index % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: any) => formatBaht(Number(value))}
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            color: "hsl(var(--foreground))",
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            boxShadow: "0 8px 24px -4px rgb(0 0 0 / 0.12)",
                            fontSize: "12px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5">
                    {pieChartData.slice(0, 5).map((item, idx) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          <span className="truncate font-medium">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          <span className="text-muted-foreground">{item.share.toFixed(0)}%</span>
                          <span className="font-semibold min-w-[64px] text-right">
                            {hideBalance ? "฿***" : formatBaht(item.value)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="h-[260px] flex items-center justify-center text-muted-foreground text-xs">
                  ไม่มีรายจ่ายในรอบนี้
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none col-span-7">
            <CardHeader className="p-5 pb-2">
              <CardTitle className="text-base font-semibold inline-flex items-center gap-1.5">
                กระแสเงินสดรายวัน
                <HelpTip
                  title="กระแสเงินสดรายวัน"
                  content="กราฟแท่งเปรียบเทียบรายรับ (สีเขียว) และรายจ่าย (สีแดง) ในแต่ละวันของรอบบิลที่กำลังดูอยู่"
                  align="start"
                />
              </CardTitle>
              <CardDescription className="text-xs">
                เปรียบเทียบรายรับและรายจ่ายในแต่ละวันของรอบนี้
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 pt-2">
              {loadingTxs ? (
                <Skeleton className="h-[300px] w-full" />
              ) : hasFilteredTransactions ? (
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <BarChart data={dailyData} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="hsl(var(--border))"
                      />
                      <XAxis
                        dataKey="day"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        dy={8}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        tickFormatter={formatAxisBaht}
                      />
                      <Tooltip
                        formatter={(value: any, name: any) => [
                          formatBaht(Number(value)),
                          name === "income" ? "รายรับ" : "รายจ่าย",
                        ]}
                        labelFormatter={(label, payload) =>
                          payload && payload.length > 0
                            ? `วันที่ ${payload[0].payload.displayDate}`
                            : `วันที่ ${label}`
                        }
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          color: "hsl(var(--foreground))",
                          borderRadius: "10px",
                          border: "1px solid hsl(var(--border))",
                          boxShadow: "0 8px 24px -4px rgb(0 0 0 / 0.12)",
                          fontSize: "12px",
                        }}
                        labelStyle={{
                          color: "hsl(var(--foreground))",
                          fontWeight: 600,
                          marginBottom: 4,
                        }}
                        cursor={{ fill: "hsl(var(--muted))", opacity: 0.45 }}
                      />
                      <Legend
                        formatter={(value) => (value === "income" ? "รายรับ" : "รายจ่าย")}
                        iconType="circle"
                        wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }}
                      />
                      <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-muted-foreground text-xs">
                  ไม่มีข้อมูลในรอบนี้
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
