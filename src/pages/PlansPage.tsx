import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Pencil,
  Plus,
  PowerOff,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { PlanFormDialog } from '../components/plans/PlanFormDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { getSupabaseClient } from '../lib/supabase';
import { cn, formatINR } from '../lib/utils';
import type { PlanRecord } from '../types/database';

type PlanFilter = 'active' | 'inactive' | 'all';

export function PlansPage() {
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<PlanFilter>('active');

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingPlan, setEditingPlan] = useState<PlanRecord | null>(null);

  const [confirmPlan, setConfirmPlan] = useState<PlanRecord | null>(null);
  const [togglingStatus, setTogglingStatus] = useState<boolean>(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: fetchError } = await supabase
        .from('plans')
        .select('*')
        .order('duration_days', { ascending: true });

      if (fetchError) {
        throw new Error(fetchError.message);
      }

      setPlans(data ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load plans.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    for (const plan of plans) {
      if (plan.is_active) active += 1;
      else inactive += 1;
    }
    return { active, inactive, all: plans.length };
  }, [plans]);

  const filteredPlans = useMemo(() => {
    return plans.filter((plan) => {
      if (statusFilter === 'active') return plan.is_active;
      if (statusFilter === 'inactive') return !plan.is_active;
      return true;
    });
  }, [plans, statusFilter]);

  const handleAddClick = () => {
    setEditingPlan(null);
    setFormOpen(true);
  };

  const handleEditClick = (plan: PlanRecord) => {
    setEditingPlan(plan);
    setFormOpen(true);
  };

  const handleConfirmToggleActive = async () => {
    if (!confirmPlan || togglingStatus) return;
    setTogglingStatus(true);
    const nextActive = !confirmPlan.is_active;

    try {
      const supabase = getSupabaseClient();
      const { error: updateError } = await supabase
        .from('plans')
        .update({ is_active: nextActive })
        .eq('id', confirmPlan.id);

      if (updateError) {
        throw new Error(updateError.message);
      }

      toast.success(
        nextActive
          ? `Plan "${confirmPlan.name}" reactivated`
          : `Plan "${confirmPlan.name}" deactivated`,
      );
      setConfirmPlan(null);
      await loadPlans();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not update plan status.';
      toast.error(message);
    } finally {
      setTogglingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-foreground">
            Membership Plans
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage plan durations and INR pricing. Plans are deactivated rather than deleted.
          </p>
        </div>
        <Button type="button" onClick={handleAddClick} className="min-h-[44px] sm:min-h-[40px]">
          <Plus className="h-4 w-4 shrink-0" />
          <span>Add Plan</span>
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-1 rounded-lg bg-secondary p-1">
          {(
            [
              { key: 'active', label: `Active (${counts.active})` },
              { key: 'inactive', label: `Inactive (${counts.inactive})` },
              { key: 'all', label: `All (${counts.all})` },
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
                <p className="text-sm font-medium text-foreground">Failed to load plans</p>
                <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadPlans()}>
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </div>
        </Card>
      )}

      {/* Loading Skeleton */}
      {loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="p-6 space-y-4 animate-pulse">
              <div className="h-5 w-28 rounded bg-secondary" />
              <div className="h-9 w-32 rounded bg-secondary" />
              <div className="h-4 w-24 rounded bg-secondary" />
              <div className="pt-4 border-t border-border flex gap-2">
                <div className="h-9 flex-1 rounded bg-secondary" />
                <div className="h-9 flex-1 rounded bg-secondary" />
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredPlans.length === 0 && (
        <Card className="p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-secondary text-muted-foreground mb-3">
            <Layers className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {plans.length === 0 ? 'No plans configured' : 'No plans in this filter'}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
            {plans.length === 0
              ? 'Create your first membership plan such as Monthly (30 days) or Quarterly (90 days).'
              : 'Switch to All to see all configured plans.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {plans.length === 0 ? (
              <Button type="button" onClick={handleAddClick}>
                <Plus className="h-4 w-4" />
                <span>Add Plan</span>
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={() => setStatusFilter('all')}>
                View All Plans
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Responsive Plan Cards Grid */}
      {!loading && !error && filteredPlans.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPlans.map((plan) => (
            <Card
              key={plan.id}
              className={cn(
                'p-6 flex flex-col justify-between gap-6 transition-colors',
                !plan.is_active && 'bg-secondary/40 opacity-85',
              )}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-xs font-medium shrink-0',
                      plan.is_active ? 'text-emerald-400' : 'text-slate-400',
                    )}
                  >
                    {plan.is_active ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <PowerOff className="h-3.5 w-3.5" />
                    )}
                    <span>{plan.is_active ? 'Active' : 'Inactive'}</span>
                  </span>
                </div>

                <div>
                  <p className="font-display text-4xl font-bold tabular-nums tracking-tight text-foreground">
                    {formatINR(Number(plan.price))}
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      {plan.duration_days} {plan.duration_days === 1 ? 'day' : 'days'} validity
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleEditClick(plan)}
                  className="flex-1 min-h-[40px]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmPlan(plan)}
                  className={cn(
                    'flex-1 min-h-[40px]',
                    plan.is_active
                      ? 'text-red-400 hover:text-red-300'
                      : 'text-emerald-400 hover:text-emerald-300',
                  )}
                >
                  {plan.is_active ? (
                    <>
                      <PowerOff className="h-3.5 w-3.5" />
                      <span>Deactivate</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Reactivate</span>
                    </>
                  )}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Plan Modal */}
      <PlanFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        plan={editingPlan}
        onSaved={() => void loadPlans()}
      />

      {/* Deactivate / Reactivate Confirmation Dialog */}
      <AlertDialog
        open={confirmPlan !== null}
        onOpenChange={(open) => !open && !togglingStatus && setConfirmPlan(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmPlan?.is_active ? 'Deactivate Plan?' : 'Reactivate Plan?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmPlan?.is_active
                ? `Deactivating "${confirmPlan.name}" hides it from new membership assignments. Existing memberships on this plan are unaffected.`
                : `Reactivating "${confirmPlan?.name}" makes it available for new membership assignments and renewals.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={togglingStatus}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={togglingStatus}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmToggleActive();
              }}
              className={
                confirmPlan?.is_active
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
            >
              {togglingStatus
                ? 'Updating...'
                : confirmPlan?.is_active
                  ? 'Deactivate'
                  : 'Reactivate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
