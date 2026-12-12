import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Ban, CheckCircle2, CreditCard, RotateCcw } from 'lucide-react';
import { VoidPaymentDialog } from '../components/payments/VoidPaymentDialog';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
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
  formatDateDisplay,
  formatDateTimeIST,
  getISTDayUtcBounds,
} from '../lib/dates';
import { getSupabaseClient } from '../lib/supabase';
import { cn, formatINR, getInitials } from '../lib/utils';
import type {
  MemberRecord,
  MembershipRecord,
  PaymentMethod,
  PaymentRecord,
  PlanRecord,
} from '../types/database';

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
};

export function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMemberId, setSelectedMemberId] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const [paymentsRes, membersRes, membershipsRes, plansRes] = await Promise.all([
        supabase
          .from('payments')
          .select('*')
          .order('paid_on', { ascending: false }),
        supabase
          .from('members')
          .select('*')
          .order('full_name', { ascending: true }),
        supabase.from('memberships').select('*'),
        supabase.from('plans').select('*'),
      ]);

      if (paymentsRes.error) throw new Error(paymentsRes.error.message);
      if (membersRes.error) throw new Error(membersRes.error.message);
      if (membershipsRes.error) throw new Error(membershipsRes.error.message);
      if (plansRes.error) throw new Error(plansRes.error.message);

      setPayments(paymentsRes.data ?? []);
      setMembers(membersRes.data ?? []);
      setMemberships(membershipsRes.data ?? []);
      setPlans(plansRes.data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load payments.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const memberMap = useMemo(() => {
    const map: Record<string, MemberRecord> = {};
    for (const m of members) map[m.id] = m;
    return map;
  }, [members]);

  const membershipMap = useMemo(() => {
    const map: Record<string, MembershipRecord> = {};
    for (const ms of memberships) map[ms.id] = ms;
    return map;
  }, [memberships]);

  const planMap = useMemo(() => {
    const map: Record<string, PlanRecord> = {};
    for (const p of plans) map[p.id] = p;
    return map;
  }, [plans]);

  const filteredPayments = useMemo(() => {
    const startUtcBound = fromDate ? getISTDayUtcBounds(fromDate).startUtc : null;
    const endUtcBound = toDate ? getISTDayUtcBounds(toDate).endUtc : null;

    return payments.filter((payment) => {
      if (selectedMemberId !== 'all' && payment.member_id !== selectedMemberId) {
        return false;
      }
      const paidOnMs = new Date(payment.paid_on).getTime();
      if (startUtcBound && paidOnMs < new Date(startUtcBound).getTime()) {
        return false;
      }
      if (endUtcBound && paidOnMs >= new Date(endUtcBound).getTime()) {
        return false;
      }
      return true;
    });
  }, [payments, selectedMemberId, fromDate, toDate]);

  const totals = useMemo(() => {
    let collected = 0;
    let validCount = 0;
    let voidedCount = 0;
    for (const p of filteredPayments) {
      if (p.is_voided) {
        voidedCount += 1;
      } else {
        collected += Number(p.amount);
        validCount += 1;
      }
    }
    return { collected, validCount, voidedCount };
  }, [filteredPayments]);

  const hasActiveFilters = selectedMemberId !== 'all' || fromDate !== '' || toDate !== '';

  const resetFilters = () => {
    setSelectedMemberId('all');
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-foreground">
            Payments
          </h2>
          <p className="text-sm text-muted-foreground">
            Payment ledger linked to memberships. Payments cannot be deleted, only voided with a reason.
          </p>
        </div>
      </div>

      {/* Filters & Summary */}
      <Card className="p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="filter-member">Member</Label>
            <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
              <SelectTrigger id="filter-member">
                <SelectValue placeholder="All members" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All members</SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.full_name} ({m.phone})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filter-from">From Date (IST)</Label>
            <Input
              id="filter-from"
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filter-to">To Date (IST)</Label>
            <Input
              id="filter-to"
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                onClick={resetFilters}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Clear Filters
              </Button>
            )}
          </div>
        </div>

        {!loading && !error && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-border text-sm">
            <div>
              <span className="text-muted-foreground">Total Collected: </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {formatINR(totals.collected)}
              </span>
            </div>
            <div className="text-muted-foreground tabular-nums">
              <span>{totals.validCount} valid</span>
              <span aria-hidden="true"> · </span>
              <span>{totals.voidedCount} voided</span>
            </div>
          </div>
        )}
      </Card>

      {/* Error State */}
      {error && (
        <Card className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Failed to load payments</p>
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
                  <div className="h-4 w-40 rounded bg-secondary" />
                  <div className="h-3 w-56 rounded bg-secondary" />
                </div>
                <div className="h-6 w-20 rounded bg-secondary" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Empty State */}
      {!loading && !error && filteredPayments.length === 0 && (
        <Card className="p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-secondary text-muted-foreground mb-3">
            <CreditCard className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {payments.length === 0 ? 'No payments recorded yet' : 'No matching payments'}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
            {payments.length === 0
              ? 'Payments are automatically created when assigning or renewing a membership plan.'
              : 'Try adjusting the member filter or date range.'}
          </p>
          {hasActiveFilters && (
            <div className="mt-5">
              <Button type="button" variant="outline" onClick={resetFilters}>
                Clear Filters
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Populated Desktop Table & Mobile Cards */}
      {!loading && !error && filteredPayments.length > 0 && (
        <>
          <Card className="hidden md:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paid On (IST)</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Membership</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.map((payment) => {
                  const member = memberMap[payment.member_id];
                  const ms = membershipMap[payment.membership_id];
                  const plan = ms ? planMap[ms.plan_id] : undefined;

                  return (
                    <TableRow
                      key={payment.id}
                      className={cn(payment.is_voided && 'bg-secondary/30 text-muted-foreground')}
                    >
                      <TableCell className="text-xs font-mono tabular-nums whitespace-nowrap">
                        {formatDateTimeIST(payment.paid_on)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-slate-200">
                            {getInitials(member?.full_name ?? 'M')}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">
                              {member?.full_name ?? 'Unknown member'}
                            </div>
                            <div className="text-xs text-muted-foreground font-mono tabular-nums">
                              {member?.phone ?? '-'}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm text-foreground">
                          {plan?.name ?? 'Membership'}
                        </div>
                        <div className="text-xs text-muted-foreground font-mono tabular-nums">
                          {ms
                            ? `${formatDateDisplay(ms.start_date)} → ${formatDateDisplay(ms.end_date)}`
                            : '-'}
                        </div>
                        {payment.notes && (
                          <div className="text-xs text-muted-foreground mt-0.5 truncate max-w-xs">
                            Note: {payment.notes}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-medium whitespace-nowrap">
                        {METHOD_LABELS[payment.payment_method]}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right font-mono font-semibold tabular-nums whitespace-nowrap',
                          payment.is_voided ? 'line-through text-muted-foreground' : 'text-foreground',
                        )}
                      >
                        {formatINR(Number(payment.amount))}
                      </TableCell>
                      <TableCell>
                        {payment.is_voided ? (
                          <div>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                              <Ban className="h-3.5 w-3.5" />
                              <span>Voided</span>
                            </span>
                            <p className="text-xs text-muted-foreground max-w-[200px] truncate" title={payment.void_reason ?? ''}>
                              {payment.void_reason}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Paid</span>
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {payment.is_voided ? (
                          <span className="text-xs text-muted-foreground">Locked</span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setVoidTarget(payment)}
                            className="text-red-400 hover:text-red-300"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Void</span>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-3 md:hidden">
            {filteredPayments.map((payment) => {
              const member = memberMap[payment.member_id];
              const ms = membershipMap[payment.membership_id];
              const plan = ms ? planMap[ms.plan_id] : undefined;

              return (
                <Card key={payment.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-foreground truncate">
                        {member?.full_name ?? 'Unknown member'}
                      </h3>
                      <p className="text-xs text-muted-foreground font-mono tabular-nums">
                        {formatDateTimeIST(payment.paid_on)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={cn(
                          'font-mono text-sm font-semibold tabular-nums',
                          payment.is_voided ? 'line-through text-muted-foreground' : 'text-foreground',
                        )}
                      >
                        {formatINR(Number(payment.amount))}
                      </p>
                      <span
                        className={cn(
                          'text-xs font-medium',
                          payment.is_voided ? 'text-red-400' : 'text-emerald-400',
                        )}
                      >
                        {payment.is_voided ? 'Voided' : `${METHOD_LABELS[payment.payment_method]} · Paid`}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1">
                    <p>
                      {plan?.name ?? 'Membership'}
                      {ms
                        ? ` (${formatDateDisplay(ms.start_date)} → ${formatDateDisplay(ms.end_date)})`
                        : ''}
                    </p>
                    {payment.notes && <p>Note: {payment.notes}</p>}
                    {payment.is_voided && payment.void_reason && (
                      <p className="text-red-400">Reason: {payment.void_reason}</p>
                    )}
                  </div>

                  {!payment.is_voided && (
                    <div className="pt-2 border-t border-border">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setVoidTarget(payment)}
                        className="w-full min-h-[44px] text-red-400 hover:text-red-300"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Void Payment</span>
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      <VoidPaymentDialog
        open={voidTarget !== null}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        payment={voidTarget}
        memberName={voidTarget ? (memberMap[voidTarget.member_id]?.full_name ?? 'Member') : ''}
        onVoided={() => void loadData()}
      />
    </div>
  );
}
