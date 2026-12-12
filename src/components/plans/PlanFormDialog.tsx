import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { getSupabaseClient } from '../../lib/supabase';
import type { PlanRecord } from '../../types/database';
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

const planSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Plan name must be at least 2 characters')
    .max(80, 'Plan name cannot exceed 80 characters'),
  duration_days: z
    .string()
    .trim()
    .min(1, 'Duration is required')
    .refine(
      (val) => {
        const num = Number(val);
        return Number.isInteger(num) && num > 0 && num <= 3650;
      },
      { message: 'Duration must be a whole number between 1 and 3650 days' },
    ),
  price: z
    .string()
    .trim()
    .min(1, 'Price is required')
    .refine(
      (val) => {
        const num = Number(val);
        return Number.isFinite(num) && num > 0;
      },
      { message: 'Price must be greater than ₹0' },
    ),
});

type PlanFormValues = z.infer<typeof planSchema>;

interface PlanFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: PlanRecord | null;
  onSaved: () => void;
}

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
  onSaved,
}: PlanFormDialogProps) {
  const isEditing = plan !== null;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      name: '',
      duration_days: '30',
      price: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (plan) {
      reset({
        name: plan.name,
        duration_days: String(plan.duration_days),
        price: String(plan.price),
      });
    } else {
      reset({
        name: '',
        duration_days: '30',
        price: '',
      });
    }
  }, [open, plan, reset]);

  const onSubmit = async (values: PlanFormValues) => {
    try {
      const supabase = getSupabaseClient();
      const payload = {
        name: values.name,
        duration_days: Number(values.duration_days),
        price: Number(Number(values.price).toFixed(2)),
      };

      if (isEditing && plan) {
        const { error } = await supabase
          .from('plans')
          .update(payload)
          .eq('id', plan.id);

        if (error) {
          if (error.code === '23505') {
            setError('name', { message: 'A plan with this name already exists.' });
            return;
          }
          throw new Error(error.message);
        }

        toast.success(`Updated plan "${values.name}"`);
      } else {
        const { error } = await supabase.from('plans').insert({
          ...payload,
          is_active: true,
        });

        if (error) {
          if (error.code === '23505') {
            setError('name', { message: 'A plan with this name already exists.' });
            return;
          }
          throw new Error(error.message);
        }

        toast.success(`Created plan "${values.name}"`);
      }

      onOpenChange(false);
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save plan.';
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Plan' : 'Add Plan'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update plan name, duration, or INR pricing. Existing memberships keep their original dates.'
              : 'Create a membership plan (e.g. Monthly 30 days, Quarterly 90 days, Yearly 365 days).'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="plan-name">Plan Name</Label>
            <Input
              id="plan-name"
              placeholder="e.g. Monthly"
              disabled={isSubmitting}
              {...register('name')}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="duration_days">Duration (days)</Label>
              <Input
                id="duration_days"
                type="number"
                min={1}
                step={1}
                placeholder="30"
                disabled={isSubmitting}
                className="tabular-nums"
                {...register('duration_days')}
              />
              {errors.duration_days && (
                <p className="text-xs text-destructive">{errors.duration_days.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="price">Price (INR ₹)</Label>
              <Input
                id="price"
                type="number"
                min={1}
                step="0.01"
                placeholder="1500"
                disabled={isSubmitting}
                className="tabular-nums"
                {...register('price')}
              />
              {errors.price && (
                <p className="text-xs text-destructive">{errors.price.message}</p>
              )}
            </div>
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
                ? isEditing
                  ? 'Saving...'
                  : 'Creating...'
                : isEditing
                  ? 'Save changes'
                  : 'Create plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
