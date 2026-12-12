import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  Clock,
  IndianRupee,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  MonthlyRevenueChart,
  type MonthlyRevenueDatum,
} from '../components/dashboard/MonthlyRevenueChart';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import {
  diffCalendarDays,
  formatDateDisplay,
  formatMonthKeyShort,
  getISTDayUtcBounds,
  getLastNMonthKeysIST,
  getMembershipStatus,
  getMonthKeyIST,
  getTodayIST,
} from '../lib/dates';
import { getSupabaseClient } from '../lib/supabase';
import { formatINR } from '../lib/utils';
import type {
  AttendanceRecord,
  MemberRecord,
  MembershipRecord,
  PaymentRecord,
  PlanRecord,
} from '../types/database';

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function DashboardPage() {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [todaysAttendance, setTodaysAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const todayIST = getTodayIST();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { startUtc, endUtc } = getISTDayUtcBounds(todayIST);

      const [membersRes, membershipsRes, plansRes, paymentsRes, attendanceRes] =
        await Promise.all([
          supabase.from('members').select('*'),
          supabase.from('memberships').select('*'),
          supabase.from('plans').select('*'),
          supabase.from('payments').select('*').eq('is_voided', false),
          supabase
            .from('attendance')
            .select('*')
            .gte('check_in_time', startUtc)
            .lt('check_in_time', endUtc),
        ]);

      if (membersRes.error) throw new Error(membersRes.error.message);
      if (membershipsRes.error) throw new Error(membershipsRes.error.message);
      if (plansRes.error) throw new Error(plansRes.error.message);
      if (paymentsRes.error) throw new Error(paymentsRes.error.message);
      if (attendanceRes.error) throw new Error(attendanceRes.error.message);

      setMembers(membersRes.data ?? []);
      setMemberships(membershipsRes.data ?? []);
      setPlans(plansRes.data ?? []);
      setPayments(paymentsRes.data ?? []);
      setTodaysAttendance(attendanceRes.data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load dashboard.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [todayIST]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const memberMap = useMemo(() => {
    const map: Record<string, MemberRecord> = {};
    for (const m of members) map[m.id] = m;
    return map;
  }, [members]);

  const planMap = useMemo(() => {
    const map: Record<string, PlanRecord> = {};
    for (const p of plans) map[p.id] = p;
    return map;
  }, [plans]);

  const activeMembersCount = useMemo(
    () => members.filter((m) => m.is_active).length,
    [members],
  );

  const expiringSoonList = useMemo(() => {
    return memberships
      .filter((ms) => {
        const member = memberMap[ms.member_id];
        if (!member?.is_active) return false;
        if (getMembershipStatus(ms.end_date, todayIST) !== 'Expiring Soon') return false;
        const hasQueuedRenewal = memberships.some(
          (other) =>
            other.id !== ms.id &&
            other.member_id === ms.member_id &&
            other.start_date >= ms.end_date,
        );
        return !hasQueuedRenewal;
      })
      .map((ms) => ({
        membership: ms,
        member: memberMap[ms.member_id],
        plan: planMap[ms.plan_id],
        daysLeft: diffCalendarDays(todayIST, ms.end_date),
      }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [memberships, memberMap, planMap, todayIST]);

  const lastSixMonthKeys = useMemo(() => getLastNMonthKeysIST(6, todayIST), [todayIST]);
  const currentMonthKey = lastSixMonthKeys[lastSixMonthKeys.length - 1] ?? todayIST.slice(0, 7);

  const monthlyRevenueData = useMemo<MonthlyRevenueDatum[]>(() => {
    const totalsByMonth: Record<string, number> = {};
    for (const key of lastSixMonthKeys) {
      totalsByMonth[key] = 0;
    }
    for (const payment of payments) {
      if (payment.is_voided) continue;
      const monthKey = getMonthKeyIST(payment.paid_on);
      if (monthKey in totalsByMonth) {
        totalsByMonth[monthKey] += Number(payment.amount);
      }
    }
    return lastSixMonthKeys.map((monthKey) => ({
      monthKey,
      label: formatMonthKeyShort(monthKey),
      revenue: Number(totalsByMonth[monthKey].toFixed(2)),
    }));
  }, [payments, lastSixMonthKeys]);

  const thisMonthRevenue = useMemo(() => {
    const current = monthlyRevenueData.find((d) => d.monthKey === currentMonthKey);
    return current?.revenue ?? 0;
  }, [monthlyRevenueData, currentMonthKey]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-foreground">
            Gym Overview
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            Daily operations snapshot for {formatDateDisplay(todayIST)} (IST)
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Error State */}
      {error && (
        <Card className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Failed to load dashboard</p>
                <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadDashboard()}>
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </div>
        </Card>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="p-5 space-y-3 animate-pulse">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-28 rounded bg-secondary" />
                <div className="h-9 w-9 rounded-md bg-secondary" />
              </div>
              <div className="h-8 w-24 rounded bg-secondary" />
              <div className="h-3 w-32 rounded bg-secondary" />
            </Card>
          ))
        ) : (
          <>
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Total Active Members
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white/8 text-slate-200">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <div>
                <p className="font-display text-4xl font-bold tabular-nums tracking-tight text-foreground">
                  {activeMembersCount}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Active member profiles</p>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Expiring in 7 Days
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-amber-500/15 text-amber-400">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <div>
                <p className="font-display text-4xl font-bold tabular-nums tracking-tight text-amber-400">
                  {expiringSoonList.length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Due for renewal soon</p>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Today&apos;s Check-ins
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-orange-500/15 text-orange-400">
                  <CalendarCheck className="h-4 w-4" />
                </div>
              </div>
              <div>
                <p className="font-display text-4xl font-bold tabular-nums tracking-tight text-orange-400">
                  {todaysAttendance.length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Logged today in IST</p>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  This Month&apos;s Revenue
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-400">
                  <IndianRupee className="h-4 w-4" />
                </div>
              </div>
              <div>
                <p className="font-display text-4xl font-bold tabular-nums tracking-tight text-emerald-400">
                  {formatINR(thisMonthRevenue)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Net collected (INR)</p>
              </div>
            </Card>
          </>
        )}
      </div>

      {/* Main Content Grid: Revenue Chart & Expiring Soon List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Monthly Revenue (Last 6 Months)</CardTitle>
            <CardDescription>
              Collected INR revenue per month in Asia/Kolkata (voided payments excluded).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-60 rounded-md bg-secondary/60 animate-pulse" />
            ) : (
              <MonthlyRevenueChart data={monthlyRevenueData} />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Members Expiring Soon</CardTitle>
                <CardDescription>Memberships ending within the next 7 days.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/memberships">
                  <span>Manage</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex-1">
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-14 rounded bg-secondary animate-pulse" />
                ))}
              </div>
            ) : expiringSoonList.length === 0 ? (
              <div className="rounded-md border border-border p-8 text-center">
                <p className="text-sm font-medium text-foreground">No memberships expiring soon</p>
                <p className="text-xs text-muted-foreground mt-1">
                  All active members are covered beyond the next 7 days.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border rounded-md border border-border">
                {expiringSoonList.map(({ membership, member, plan, daysLeft }) => {
                  const fullName = member?.full_name ?? 'Unknown member';
                  return (
                    <div
                      key={membership.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-secondary/40 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-xs font-semibold text-amber-300">
                          {getInitials(fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{fullName}</p>
                          <p className="text-xs text-muted-foreground font-mono tabular-nums truncate">
                            {member?.phone ?? '-'} · {plan?.name ?? 'Plan'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-semibold text-amber-400 tabular-nums">
                          {daysLeft === 0
                            ? 'Today'
                            : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono tabular-nums">
                          {formatDateDisplay(membership.end_date)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
