import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  computeMembershipEndDate,
  computeRenewalDates,
  diffCalendarDays,
  formatDateDisplay,
  getTodayIST,
} from '../../lib/dates';
import { getSupabaseClient } from '../../lib/supabase';
import { formatINR } from '../../lib/utils';
import type { MemberRecord, PaymentMethod, PlanRecord } from '../../types/database';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import { Textarea } from '../ui/textarea';

const assignSchema = z.object({
  member_id: z.string().min(1, 'Please select a member'),
  plan_id: z.string().min(1, 'Please select a plan'),
  start_date: z.string().min(1, 'Start date is required'),
  amount: z
    .string()
    .trim()
    .min(1, 'Amount is required')
    .refine(
      (val) => {
        const num = Number(val);
        return Number.isFinite(num) && num > 0;
      },
      { message: 'Amount must be greater than ₹0' },
    ),
  payment_method: z.enum(['cash', 'upi', 'card'], {
    error: 'Select a payment method',
  }),
  notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters'),
});

type AssignFormValues = z.infer<typeof assignSchema>;

interface AssignMembershipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: MemberRecord[];
  plans: PlanRecord[];
  latestEndDateByMember: Record<string, string>;
  initialMemberId?: string | null;
  isRenewalMode?: boolean;
  onSuccess: () => void;
}

export function AssignMembershipDialog({
  open,
  onOpenChange,
  members,
  plans,
  latestEndDateByMember,
  initialMemberId = null,
  isRenewalMode = false,
  onSuccess,
}: AssignMembershipDialogProps) {
  const activeMembers = useMemo(
    () => members.filter((m) => m.is_active),
    [members],
  );
  const activePlans = useMemo(
    () => plans.filter((p) => p.is_active),
    [plans],
  );

  const todayIST = getTodayIST();

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AssignFormValues>({
    resolver: zodResolver(assignSchema),
    defaultValues: {
      member_id: '',
      plan_id: '',
      start_date: todayIST,
      amount: '',
      payment_method: 'upi',
      notes: '',
    },
  });

  const selectedMemberId = watch('member_id');
  const selectedPlanId = watch('plan_id');
  const watchedStartDate = watch('start_date');

  const selectedPlan = useMemo(
    () => activePlans.find((p) => p.id === selectedPlanId) ?? null,
    [activePlans, selectedPlanId],
  );

  const latestEndDate = selectedMemberId
    ? (latestEndDateByMember[selectedMemberId] ?? null)
    : null;

  const memberHasActiveMembership =
    latestEndDate !== null && diffCalendarDays(todayIST, latestEndDate) >= 0;

  const effectiveIsRenewal = isRenewalMode || memberHasActiveMembership;

  useEffect(() => {
    if (!open) return;
    const defaultPlan = activePlans[0] ?? null;
    const defaultMemberId = initialMemberId ?? '';
    const memberEnd = defaultMemberId ? (latestEndDateByMember[defaultMemberId] ?? null) : null;
    const startDate =
      memberEnd && diffCalendarDays(todayIST, memberEnd) >= 0 ? memberEnd : todayIST;

    reset({
      member_id: defaultMemberId,
      plan_id: defaultPlan?.id ?? '',
      start_date: startDate,
      amount: defaultPlan ? String(defaultPlan.price) : '',
      payment_method: 'upi',
      notes: '',
    });
  }, [open, initialMemberId, activePlans, latestEndDateByMember, todayIST, reset]);

  // Keep start date synced when member changes and they have an active membership
  useEffect(() => {
    if (!open || !selectedMemberId) return;
    const memberEnd = latestEndDateByMember[selectedMemberId] ?? null;
    if (memberEnd && diffCalendarDays(todayIST, memberEnd) >= 0) {
      setValue('start_date', memberEnd, { shouldValidate: true });
    } else if (isRenewalMode) {
      setValue('start_date', todayIST, { shouldValidate: true });
    }
  }, [open, selectedMemberId, latestEndDateByMember, todayIST, isRenewalMode, setValue]);

  const handlePlanChange = (planId: string) => {
    setValue('plan_id', planId, { shouldValidate: true });
    const plan = activePlans.find((p) => p.id === planId);
    if (plan) {
      setValue('amount', String(plan.price), { shouldValidate: true });
    }
  };

  const previewDates = useMemo(() => {
    if (!selectedPlan) return null;
    try {
      if (effectiveIsRenewal) {
        return computeRenewalDates(latestEndDate, selectedPlan.duration_days, todayIST);
      }
      const start = watchedStartDate || todayIST;
      return {
        startDate: start,
        endDate: computeMembershipEndDate(start, selectedPlan.duration_days),
      };
    } catch {
      return null;
    }
  }, [selectedPlan, effectiveIsRenewal, latestEndDate, watchedStartDate, todayIST]);

  const onSubmit = async (values: AssignFormValues) => {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc('create_membership_with_payment', {
        p_member_id: values.member_id,
        p_plan_id: values.plan_id,
        p_start_date: effectiveIsRenewal ? null : values.start_date,
        p_amount: Number(Number(values.amount).toFixed(2)),
        p_payment_method: values.payment_method as PaymentMethod,
        p_paid_on: new Date().toISOString(),
        p_notes: values.notes === '' ? null : values.notes,
        p_is_renewal: effectiveIsRenewal,
      });

      if (error) {
        throw new Error(error.message);
      }

      const memberName =
        activeMembers.find((m) => m.id === values.member_id)?.full_name ?? 'Member';
      toast.success(
        `${effectiveIsRenewal ? 'Renewed' : 'Assigned'} membership for ${memberName} (${formatINR(Number(data?.amount ?? values.amount))})`,
      );
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to create membership and payment.';
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {effectiveIsRenewal ? 'Renew Membership & Record Payment' : 'Assign Plan & Record Payment'}
          </DialogTitle>
          <DialogDescription>
            Creates the membership and records its payment in a single atomic transaction.
          </DialogDescription>
        </DialogHeader>

        {activeMembers.length === 0 || activePlans.length === 0 ? (
          <div className="mt-4 rounded-md border border-border bg-secondary/40 p-4 text-sm text-muted-foreground">
            {activeMembers.length === 0
              ? 'No active members available. Add or reactivate a member first.'
              : 'No active plans available. Create or reactivate a plan first.'}
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="membership-member">Member</Label>
              <Controller
                control={control}
                name="member_id"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isSubmitting || Boolean(initialMemberId)}
                  >
                    <SelectTrigger id="membership-member">
                      <SelectValue placeholder="Select active member" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeMembers.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.full_name} ({m.phone})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.member_id && (
                <p className="text-xs text-destructive">{errors.member_id.message}</p>
              )}
            </div>

            {selectedMemberId && memberHasActiveMembership && latestEndDate && (
              <div className="rounded-md border border-amber-500/40 bg-amber-950/60 px-3 py-2.5 text-xs text-amber-200">
                Active membership currently ends on{' '}
                <span className="font-medium text-amber-100 tabular-nums">{formatDateDisplay(latestEndDate)}</span>.
                Renewal will automatically start from that end date.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="membership-plan">Plan</Label>
                <Controller
                  control={control}
                  name="plan_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={handlePlanChange}
                      disabled={isSubmitting}
                    >
                      <SelectTrigger id="membership-plan">
                        <SelectValue placeholder="Select plan" />
                      </SelectTrigger>
                      <SelectContent>
                        {activePlans.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name} ({plan.duration_days}d · {formatINR(Number(plan.price))})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.plan_id && (
                  <p className="text-xs text-destructive">{errors.plan_id.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="membership-start">Start Date</Label>
                <Input
                  id="membership-start"
                  type="date"
                  disabled={isSubmitting || effectiveIsRenewal}
                  className="tabular-nums"
                  {...register('start_date')}
                />
                {errors.start_date && (
                  <p className="text-xs text-destructive">{errors.start_date.message}</p>
                )}
              </div>
            </div>

            {previewDates && (
              <div className="rounded-md border border-border bg-secondary/50 px-3 py-2.5 text-xs text-foreground flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Membership Period</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatDateDisplay(previewDates.startDate)} → {formatDateDisplay(previewDates.endDate)}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="payment-amount">Payment Amount (INR ₹)</Label>
                <Input
                  id="payment-amount"
                  type="number"
                  min={1}
                  step="0.01"
                  disabled={isSubmitting}
                  className="tabular-nums"
                  {...register('amount')}
                />
                {errors.amount && (
                  <p className="text-xs text-destructive">{errors.amount.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payment-method">Payment Method</Label>
                <Controller
                  control={control}
                  name="payment_method"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={isSubmitting}
                    >
                      <SelectTrigger id="payment-method">
                        <SelectValue placeholder="Select method" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upi">UPI</SelectItem>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.payment_method && (
                  <p className="text-xs text-destructive">{errors.payment_method.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payment-notes">Payment Notes (optional)</Label>
              <Textarea
                id="payment-notes"
                rows={2}
                placeholder="UPI reference, receipt note..."
                disabled={isSubmitting}
                {...register('notes')}
              />
              {errors.notes && (
                <p className="text-xs text-destructive">{errors.notes.message}</p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? 'Processing...'
                  : effectiveIsRenewal
                    ? 'Renew & Record Payment'
                    : 'Assign & Record Payment'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
