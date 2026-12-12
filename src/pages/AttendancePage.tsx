import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  History,
  RotateCcw,
  Search,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  diffCalendarDays,
  formatDateDisplay,
  formatDateTimeIST,
  formatTimeIST,
  getISTDayUtcBounds,
  getMembershipStatus,
  getTodayIST,
} from '../lib/dates';
import { getSupabaseClient } from '../lib/supabase';
import { cn, getInitials } from '../lib/utils';
import type {
  AttendanceRecord,
  MemberRecord,
  MembershipRecord,
  PlanRecord,
} from '../types/database';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function AttendancePage() {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [checkingInMemberId, setCheckingInMemberId] = useState<string | null>(null);
  const [checkInFeedback, setCheckInFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  const [historyMemberId, setHistoryMemberId] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const [membersRes, membershipsRes, plansRes, attendanceRes] = await Promise.all([
        supabase.from('members').select('*').order('full_name', { ascending: true }),
        supabase.from('memberships').select('*').order('end_date', { ascending: false }),
        supabase.from('plans').select('*'),
        supabase
          .from('attendance')
          .select('*')
          .order('check_in_time', { ascending: false })
          .limit(500),
      ]);

      if (membersRes.error) throw new Error(membersRes.error.message);
      if (membershipsRes.error) throw new Error(membershipsRes.error.message);
      if (plansRes.error) throw new Error(plansRes.error.message);
      if (attendanceRes.error) throw new Error(attendanceRes.error.message);

      setMembers(membersRes.data ?? []);
      setMemberships(membershipsRes.data ?? []);
      setPlans(plansRes.data ?? []);
      setAttendance(attendanceRes.data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load attendance data.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const todayIST = getTodayIST();
  const { startUtc: todayStartUtc, endUtc: todayEndUtc } = useMemo(
    () => getISTDayUtcBounds(todayIST),
    [todayIST],
  );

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

  // Active membership for today per member, plus latest membership fallback for display
  const membershipInfoByMember = useMemo(() => {
    const map: Record<
      string,
      { active: MembershipRecord | null; latest: MembershipRecord | null }
    > = {};

    for (const ms of memberships) {
      const entry = map[ms.member_id] ?? { active: null, latest: null };
      if (!entry.latest || ms.end_date > entry.latest.end_date) {
        entry.latest = ms;
      }
      if (
        !entry.active &&
        diffCalendarDays(todayIST, ms.start_date) <= 0 &&
        diffCalendarDays(todayIST, ms.end_date) >= 0
      ) {
        entry.active = ms;
      }
      map[ms.member_id] = entry;
    }

    return map;
  }, [memberships, todayIST]);

  const latestAttendanceByMember = useMemo(() => {
    const map: Record<string, AttendanceRecord> = {};
    for (const record of attendance) {
      const existing = map[record.member_id];
      if (!existing || record.check_in_time > existing.check_in_time) {
        map[record.member_id] = record;
      }
    }
    return map;
  }, [attendance]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members.slice(0, 8);
    return members.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q),
    );
  }, [members, searchQuery]);

  const todaysCheckIns = useMemo(() => {
    const startMs = new Date(todayStartUtc).getTime();
    const endMs = new Date(todayEndUtc).getTime();
    return attendance.filter((record) => {
      const ms = new Date(record.check_in_time).getTime();
      return ms >= startMs && ms < endMs;
    });
  }, [attendance, todayStartUtc, todayEndUtc]);

  const memberHistory = useMemo(() => {
    if (!historyMemberId) return [];
    return attendance.filter((record) => record.member_id === historyMemberId);
  }, [attendance, historyMemberId]);

  const handleCheckIn = async (member: MemberRecord) => {
    if (checkingInMemberId) return;
    setCheckInFeedback(null);

    if (!member.is_active) {
      const msg = `Check-in blocked: ${member.full_name} is inactive. Reactivate the member before check-in.`;
      setCheckInFeedback({ type: 'error', message: msg });
      toast.error(msg);
      return;
    }

    const msInfo = membershipInfoByMember[member.id];
    if (!msInfo?.active) {
      const expiredText = msInfo?.latest
        ? `expired on ${formatDateDisplay(msInfo.latest.end_date)}`
        : 'no membership plan assigned';
      const msg = `Check-in blocked: ${member.full_name} does not have an active membership (${expiredText}).`;
      setCheckInFeedback({ type: 'error', message: msg });
      toast.error(msg);
      return;
    }

    const recent = latestAttendanceByMember[member.id];
    if (recent) {
      const elapsedMs = Date.now() - new Date(recent.check_in_time).getTime();
      if (elapsedMs >= 0 && elapsedMs < TWO_HOURS_MS) {
        const msg = `Duplicate check-in blocked: ${member.full_name} already checked in at ${formatTimeIST(recent.check_in_time)} (within 2 hours).`;
        setCheckInFeedback({ type: 'error', message: msg });
        toast.error(msg);
        return;
      }
    }

    setCheckingInMemberId(member.id);
    try {
      const supabase = getSupabaseClient();
      const { error: rpcError } = await supabase.rpc('check_in_member', {
        p_member_id: member.id,
      });

      if (rpcError) {
        throw new Error(rpcError.message);
      }

      const msg = `Checked in ${member.full_name}`;
      setCheckInFeedback({ type: 'success', message: msg });
      setHistoryMemberId(member.id);
      toast.success(msg);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Check-in failed.';
      setCheckInFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setCheckingInMemberId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-foreground">
          Attendance Check-in
        </h2>
        <p className="text-sm text-muted-foreground">
          Search a member by name or phone to check them in. Expired memberships and check-ins within 2 hours are blocked.
        </p>
      </div>

      {/* Error State */}
      {error && (
        <Card className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Failed to load attendance</p>
                <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Quick Check-in Panel */}
      <Card>
        <CardHeader>
          <CardTitle>Member Check-in</CardTitle>
          <CardDescription>
            Find a member below and click Check In. Click any member name to inspect their attendance history.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search member by name or phone..."
              className="pl-9"
              aria-label="Search member for check-in"
            />
          </div>

          {checkInFeedback && (
            <div
              role="alert"
              className={cn(
                'flex items-start gap-2.5 rounded-md border p-3 text-sm',
                checkInFeedback.type === 'error'
                  ? 'border-red-500/40 bg-red-950/70 text-red-200'
                  : 'border-emerald-500/40 bg-emerald-950/70 text-emerald-200',
              )}
            >
              {checkInFeedback.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{checkInFeedback.message}</span>
            </div>
          )}

          {loading ? (
            <div className="divide-y divide-border rounded-md border border-border">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                  <div className="space-y-2">
                    <div className="h-4 w-36 rounded bg-secondary" />
                    <div className="h-3 w-52 rounded bg-secondary" />
                  </div>
                  <div className="h-9 w-24 rounded bg-secondary" />
                </div>
              ))}
            </div>
          ) : searchResults.length === 0 ? (
            <div className="rounded-md border border-border p-8 text-center">
              <p className="text-sm font-medium text-foreground">No matching members found</p>
              <p className="text-xs text-muted-foreground mt-1">
                Check the spelling or phone digits, or add the member in the Members page.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {searchResults.map((member) => {
                const msInfo = membershipInfoByMember[member.id];
                const activeMs = msInfo?.active ?? null;
                const latestMs = msInfo?.latest ?? null;
                const activePlan = activeMs ? planMap[activeMs.plan_id] : null;
                const recent = latestAttendanceByMember[member.id];
                const isSubmittingThis = checkingInMemberId === member.id;

                let membershipSummary = 'No membership';
                let summaryTone = 'text-red-400';
                if (!member.is_active) {
                  membershipSummary = 'Member inactive';
                } else if (activeMs) {
                  const status = getMembershipStatus(activeMs.end_date, todayIST);
                  membershipSummary = `${activePlan?.name ?? 'Active'} · ends ${formatDateDisplay(activeMs.end_date)}`;
                  summaryTone = status === 'Expiring Soon' ? 'text-amber-400' : 'text-emerald-400';
                } else if (latestMs) {
                  membershipSummary = `Expired ${formatDateDisplay(latestMs.end_date)}`;
                }

                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-slate-200">
                        {getInitials(member.full_name)}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <button
                            type="button"
                            onClick={() => setHistoryMemberId(member.id)}
                            className="text-sm font-semibold text-foreground hover:underline text-left"
                          >
                            {member.full_name}
                          </button>
                          <span className="text-xs font-mono text-muted-foreground tabular-nums">
                            {member.phone}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span className={cn('font-medium tabular-nums', summaryTone)}>
                            {membershipSummary}
                          </span>
                          {recent && (
                            <span className="text-muted-foreground tabular-nums">
                              · Last check-in: {formatDateTimeIST(recent.check_in_time)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setHistoryMemberId(member.id)}
                        className="min-h-[40px]"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>History</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={checkingInMemberId !== null}
                        onClick={() => void handleCheckIn(member)}
                        className="min-h-[44px] sm:min-h-[38px]"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>{isSubmittingThis ? 'Checking in...' : 'Check In'}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Today's Check-ins & Per-Member Attendance History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Check-ins */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Today&apos;s Check-ins</CardTitle>
                <CardDescription className="tabular-nums">
                  {formatDateDisplay(todayIST)} (IST) · {todaysCheckIns.length}{' '}
                  {todaysCheckIns.length === 1 ? 'visit' : 'visits'}
                </CardDescription>
              </div>
              <CalendarCheck className="h-5 w-5 text-muted-foreground shrink-0" />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-10 rounded bg-secondary animate-pulse" />
                ))}
              </div>
            ) : todaysCheckIns.length === 0 ? (
              <div className="rounded-md border border-border p-8 text-center">
                <p className="text-sm font-medium text-foreground">No check-ins yet today</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Search for a member above and click Check In to log today&apos;s first visit.
                </p>
              </div>
            ) : (
              <div className="rounded-md border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead className="text-right">Time (IST)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {todaysCheckIns.map((record) => {
                      const member = memberMap[record.member_id];
                      return (
                        <TableRow key={record.id}>
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => setHistoryMemberId(record.member_id)}
                              className="font-medium text-foreground hover:underline text-left"
                            >
                              {member?.full_name ?? 'Unknown member'}
                            </button>
                            <div className="text-xs text-muted-foreground font-mono tabular-nums">
                              {member?.phone ?? '-'}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                            {formatTimeIST(record.check_in_time)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Per-Member Attendance History */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Member Attendance History</CardTitle>
                <CardDescription>
                  Select a member to view all recorded check-in timestamps.
                </CardDescription>
              </div>
              <History className="h-5 w-5 text-muted-foreground shrink-0" />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="history-member-select">Member</Label>
              <Select value={historyMemberId} onValueChange={setHistoryMemberId}>
                <SelectTrigger id="history-member-select">
                  <SelectValue placeholder="Choose a member..." />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.full_name} ({m.phone})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!historyMemberId ? (
              <div className="rounded-md border border-border p-8 text-center">
                <p className="text-sm font-medium text-foreground">No member selected</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Pick a member from the dropdown or click History next to any member above.
                </p>
              </div>
            ) : memberHistory.length === 0 ? (
              <div className="rounded-md border border-border p-8 text-center">
                <p className="text-sm font-medium text-foreground">No attendance history</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {memberMap[historyMemberId]?.full_name ?? 'This member'} has not checked in yet.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {memberHistory.length} total {memberHistory.length === 1 ? 'check-in' : 'check-ins'} for{' '}
                  <span className="font-medium text-foreground">
                    {memberMap[historyMemberId]?.full_name}
                  </span>
                </p>
                <div className="rounded-md border border-border overflow-hidden max-h-80 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Check-in Date & Time (IST)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {memberHistory.map((record) => (
                        <TableRow key={record.id}>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatDateTimeIST(record.check_in_time)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
