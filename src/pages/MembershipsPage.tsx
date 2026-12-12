import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Clock, Dumbbell, Plus, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { AssignMembershipDialog } from '../components/memberships/AssignMembershipDialog';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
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
  getMembershipStatus,
  getTodayIST,
  type MembershipStatus,
} from '../lib/dates';
import { getSupabaseClient } from '../lib/supabase';
import { cn, formatINR, getInitials } from '../lib/utils';
import type { MemberRecord, MembershipRecord, PlanRecord } from '../types/database';

type StatusFilter = 'all' | 'Active' | 'Expiring Soon' | 'Expired';

interface EnrichedMembership extends MembershipRecord {
  member: MemberRecord | null;
  plan: PlanRecord | null;
  status: MembershipStatus;
  daysRemaining: number;
  isQueuedFuture: boolean;
}

export function MembershipsPage() {
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [dialogOpen, setDialogOpen] = useState<boolean>(false);
  const [dialogMemberId, setDialogMemberId] = useState<string | null>(null);
  const [dialogIsRenewal, setDialogIsRenewal] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const [membershipsRes, membersRes, plansRes] = await Promise.all([
        supabase
          .from('memberships')
          .select('*')
          .order('end_date', { ascending: false }),
        supabase
          .from('members')
          .select('*')
          .order('full_name', { ascending: true }),
        supabase
          .from('plans')
          .select('*')
          .order('duration_days', { ascending: true }),
      ]);

      if (membershipsRes.error) throw new Error(membershipsRes.error.message);
      if (membersRes.error) throw new Error(membersRes.error.message);
      if (plansRes.error) throw new Error(plansRes.error.message);

      setMemberships(membershipsRes.data ?? []);
      setMembers(membersRes.data ?? []);
      setPlans(plansRes.data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load memberships.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const todayIST = getTodayIST();

  const memberMap = useMemo(() => {
    const map: Record<string, MemberRecord> = {};
    for (const m of members) {
      map[m.id] = m;
    }
    return map;
  }, [members]);

  const planMap = useMemo(() => {
    const map: Record<string, PlanRecord> = {};
    for (const p of plans) {
      map[p.id] = p;
    }
    return map;
  }, [plans]);

  const latestEndDateByMember = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ms of memberships) {
      const existing = map[ms.member_id];
      if (!existing || ms.end_date > existing) {
        map[ms.member_id] = ms.end_date;
      }
    }
    return map;
  }, [memberships]);

  const enrichedMemberships = useMemo<EnrichedMembership[]>(() => {
    return memberships.map((ms) => {
      const status = getMembershipStatus(ms.end_date, todayIST);
      const daysRemaining = diffCalendarDays(todayIST, ms.end_date);
      const isQueuedFuture = diffCalendarDays(todayIST, ms.start_date) > 0;
      return {
        ...ms,
        member: memberMap[ms.member_id] ?? null,
        plan: planMap[ms.plan_id] ?? null,
        status,
        daysRemaining,
        isQueuedFuture,
      };
    });
  }, [memberships, memberMap, planMap, todayIST]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let expiringSoon = 0;
    let expired = 0;
    for (const item of enrichedMemberships) {
      if (item.status === 'Active') active += 1;
      else if (item.status === 'Expiring Soon') expiringSoon += 1;
      else expired += 1;
    }
    return {
      all: enrichedMemberships.length,
      Active: active,
      'Expiring Soon': expiringSoon,
      Expired: expired,
    };
  }, [enrichedMemberships]);

  const filteredMemberships = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedMemberships.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const nameMatch = item.member?.full_name.toLowerCase().includes(q) ?? false;
      const phoneMatch = item.member?.phone.toLowerCase().includes(q) ?? false;
      const planMatch = item.plan?.name.toLowerCase().includes(q) ?? false;
      return nameMatch || phoneMatch || planMatch;
    });
  }, [enrichedMemberships, searchQuery, statusFilter]);

  const openAssignDialog = () => {
    setDialogMemberId(null);
    setDialogIsRenewal(false);
    setDialogOpen(true);
  };

  const openRenewDialog = (memberId: string) => {
    setDialogMemberId(memberId);
    setDialogIsRenewal(true);
    setDialogOpen(true);
  };

  const getStatusClassName = (status: MembershipStatus) => {
    if (status === 'Active') return 'text-emerald-400';
    if (status === 'Expiring Soon') return 'text-amber-400';
    return 'text-red-400';
  };

  const formatExpiryDetail = (item: EnrichedMembership) => {
    if (item.isQueuedFuture) {
      return `Starts ${formatDateDisplay(item.start_date)}`;
    }
    if (item.daysRemaining < 0) {
      const daysAgo = Math.abs(item.daysRemaining);
      return `${daysAgo} ${daysAgo === 1 ? 'day' : 'days'} ago`;
    }
    if (item.daysRemaining === 0) {
      return 'Expires today';
    }
    return `${item.daysRemaining} ${item.daysRemaining === 1 ? 'day' : 'days'} left`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-foreground">
            Memberships
          </h2>
          <p className="text-sm text-muted-foreground">
            Assign plans or renew memberships. Every assignment records a linked payment atomically.
          </p>
        </div>
        <Button type="button" onClick={openAssignDialog} className="min-h-[44px] sm:min-h-[40px]">
          <Plus className="h-4 w-4 shrink-0" />
          <span>Assign Plan</span>
        </Button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by member name, phone, or plan..."
            className="pl-9"
            aria-label="Search memberships"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-secondary p-1 self-start lg:self-auto">
          {(
            [
              { key: 'all', label: `All (${statusCounts.all})` },
              { key: 'Active', label: `Active (${statusCounts.Active})` },
              { key: 'Expiring Soon', label: `Expiring Soon (${statusCounts['Expiring Soon']})` },
              { key: 'Expired', label: `Expired (${statusCounts.Expired})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums min-h-[34px]',
                statusFilter === tab.key
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <Card className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Failed to load memberships</p>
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

      {/* Loading Skeleton */}
      {loading && !error && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-border">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between px-4 py-4 animate-pulse">
                <div className="space-y-2">
                  <div className="h-4 w-44 rounded bg-secondary" />
                  <div className="h-3 w-60 rounded bg-secondary" />
                </div>
                <div className="h-8 w-24 rounded bg-secondary" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Empty State */}
      {!loading && !error && filteredMemberships.length === 0 && (
        <Card className="p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-secondary text-muted-foreground mb-3">
            <Dumbbell className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {memberships.length === 0 ? 'No memberships assigned yet' : 'No matching memberships'}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
            {memberships.length === 0
              ? 'Assign a membership plan to a member to begin tracking expiry dates and payments.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {memberships.length === 0 ? (
              <Button type="button" onClick={openAssignDialog}>
                <Plus className="h-4 w-4" />
                <span>Assign Plan</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Desktop Table & Mobile Cards */}
      {!loading && !error && filteredMemberships.length > 0 && (
        <>
          <Card className="hidden md:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMemberships.map((item) => {
                  const canRenew = Boolean(item.member?.is_active);
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-slate-200">
                            {getInitials(item.member?.full_name ?? 'M')}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">
                              {item.member?.full_name ?? 'Unknown member'}
                            </div>
                            <div className="text-xs text-muted-foreground font-mono tabular-nums">
                              {item.member?.phone ?? '-'}
                              {!item.member?.is_active ? ' · Inactive member' : ''}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium text-foreground">
                          {item.plan?.name ?? 'Unknown plan'}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {item.plan ? `${item.plan.duration_days} days · ${formatINR(Number(item.plan.price))}` : ''}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                        {formatDateDisplay(item.start_date)}
                      </TableCell>
                      <TableCell className="text-xs text-foreground font-mono tabular-nums whitespace-nowrap">
                        {formatDateDisplay(item.end_date)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className={cn('inline-flex items-center gap-1 text-xs font-semibold', getStatusClassName(item.status))}>
                          {item.status === 'Active' && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {item.status === 'Expiring Soon' && <Clock className="h-3.5 w-3.5" />}
                          {item.status === 'Expired' && <AlertTriangle className="h-3.5 w-3.5" />}
                          <span>{item.status}</span>
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {formatExpiryDetail(item)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!canRenew}
                          onClick={() => openRenewDialog(item.member_id)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Renew</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-3 md:hidden">
            {filteredMemberships.map((item) => {
              const canRenew = Boolean(item.member?.is_active);
              return (
                <Card key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-foreground truncate">
                        {item.member?.full_name ?? 'Unknown member'}
                      </h3>
                      <p className="text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                        {item.member?.phone ?? '-'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={cn('text-xs font-semibold', getStatusClassName(item.status))}>
                        {item.status}
                      </span>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatExpiryDetail(item)}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1">
                    <p className="text-foreground font-medium">
                      {item.plan?.name ?? 'Unknown plan'}
                      {item.plan ? ` · ${formatINR(Number(item.plan.price))}` : ''}
                    </p>
                    <p className="font-mono tabular-nums">
                      {formatDateDisplay(item.start_date)} → {formatDateDisplay(item.end_date)}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canRenew}
                      onClick={() => openRenewDialog(item.member_id)}
                      className="w-full min-h-[44px]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{canRenew ? 'Renew Membership' : 'Member Inactive'}</span>
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <AssignMembershipDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        members={members}
        plans={plans}
        latestEndDateByMember={latestEndDateByMember}
        initialMemberId={dialogMemberId}
        isRenewalMode={dialogIsRenewal}
        onSuccess={() => void loadData()}
      />
    </div>
  );
}
