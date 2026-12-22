import { OWNER_UID } from "@/lib/owner";
import { dailyLimit } from "@/lib/money";
import { getCurrentCycleRange } from "@/lib/cycle";
import { reportAccess } from "@/lib/reportAuth";
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { isLendingExpense, isLendingIncome } from '@/types';
import { getLendingIncomeExcessMap } from '@/lib/lendingIncome';
import { getBangkokDateParts } from '@/lib/bangkokDate';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const denied = reportAccess(request);
    if (denied) return denied;
    const { userId } = await params;
    if (userId !== OWNER_UID) return NextResponse.json({success:false,error:"Forbidden"},{status:403});
    const adminDb = getAdminDb();

    // Fetch accounts
    const accountsSnap = await adminDb.collection('accounts').where('userId', '==', userId).get();
    const accounts = accountsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    // Fetch settings
    const settingsSnap = await adminDb.collection('settings').doc(userId).get();
    const settings = settingsSnap.exists ? settingsSnap.data() : { monthlyBudget: 0 };

    // Fetch transactions
    const txsSnap = await adminDb.collection('transactions').where('userId', '==', userId).get();
    const transactions = txsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    // Calculate totals for overall balance
    const totalInitial = accounts.reduce((sum: number, acc: any) => sum + (acc.initialBalance || 0), 0);
    const allTimeIncome = transactions.filter((t: any) => t.type === 'income').reduce((sum, t: any) => sum + t.amount, 0);
    const allTimeExpense = transactions.filter((t: any) => t.type === 'expense').reduce((sum, t: any) => sum + t.amount, 0);
    const overallBalance = totalInitial + allTimeIncome - allTimeExpense;

    // Cycle and budget calculations (anchored to Asia/Bangkok)
    const paydayDate = settings?.paydayDate || 1;
    const nowBkk = getBangkokDateParts(new Date());
    const now = new Date(nowBkk.year, nowBkk.month, nowBkk.day);
    const { start: cycleStartDate, end: cycleEndDate } =
      getCurrentCycleRange(nowBkk.year, nowBkk.month, nowBkk.day, paydayDate);

    const currentCycleTxs = transactions.filter((t: any) => {
      const p = getBangkokDateParts(t.date);
      if (Number.isNaN(p.year)) return false;
      const d = new Date(p.year, p.month, p.day);
      return d >= cycleStartDate && d <= cycleEndDate;
    });

    const lendingExcessMap = getLendingIncomeExcessMap(transactions as any);

    const totalIncome = currentCycleTxs.reduce((sum: number, t: any) => {
      if (t.type !== 'income') return sum;
      if (!isLendingIncome(t)) return sum + t.amount;
      const excess = lendingExcessMap.get(t.id) || 0;
      return sum + excess;
    }, 0);
    const totalExpense = currentCycleTxs.filter((t: any) => t.type === 'expense' && !isLendingExpense(t)).reduce((sum: number, t: any) => sum + t.amount, 0);

    const budget = settings?.monthlyBudget || 0;
    const daysInMonth = Math.round((cycleEndDate.getTime() - cycleStartDate.getTime()) / (1000 * 60 * 60 * 24));
    
    const isCurrentMonth = now >= cycleStartDate && now <= cycleEndDate;
    
    const spentToday = isCurrentMonth 
      ? currentCycleTxs
          .filter((t: any) => {
            if (t.type !== 'expense' || isLendingExpense(t)) return false;
            const p = getBangkokDateParts(t.date);
            return p.year === nowBkk.year && p.month === nowBkk.month && p.day === nowBkk.day;
          })
          .reduce((acc, t: any) => acc + t.amount, 0)
      : 0;

    let daysLeftIncludingToday = daysInMonth;
    if (isCurrentMonth) {
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      daysLeftIncludingToday = Math.round((cycleEndDate.getTime() - todayStart.getTime()) / 86400000);
    }

    const { limit:averageBudgetPerDay, remaining:remainingDailyBudget } =
      dailyLimit(budget,totalExpense,spentToday,daysLeftIncludingToday);
    const remainingMonthlyBudget = budget - totalExpense;

    return NextResponse.json({
      success: true,
      data: {
        userId,
        overallBalance,
        budget,
        totalIncome,
        totalExpense,
        spentToday,
        averageBudgetPerDay,
        remainingDailyBudget,
        remainingMonthlyBudget,
        cycleStartDate: cycleStartDate.toISOString(),
        cycleEndDate: cycleEndDate.toISOString(),
        accountsCount: accounts.length,
        transactionsCount: transactions.length,
        recentTransactions: transactions
          .sort((a: any, b: any) => b.createdAt - a.createdAt)
          .slice(0, 5)
      }
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error: any) {
    console.error("API Error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch data" }, { status: 500 });
  }
}
