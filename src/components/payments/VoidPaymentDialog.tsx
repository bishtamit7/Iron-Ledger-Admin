import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { getSupabaseClient } from '../../lib/supabase';
import { formatINR } from '../../lib/utils';
import type { PaymentRecord } from '../../types/database';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';

const voidSchema = z.object({
  void_reason: z
    .string()
    .trim()
    .min(3, 'Please provide a void reason (at least 3 characters)')
    .max(300, 'Void reason cannot exceed 300 characters'),
});

type VoidFormValues = z.infer<typeof voidSchema>;

interface VoidPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: PaymentRecord | null;
  memberName: string;
  onVoided: () => void;
}

export function VoidPaymentDialog({
  open,
  onOpenChange,
  payment,
  memberName,
  onVoided,
}: VoidPaymentDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VoidFormValues>({
    resolver: zodResolver(voidSchema),
    defaultValues: {
      void_reason: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({ void_reason: '' });
    }
  }, [open, reset]);

  const onSubmit = async (values: VoidFormValues) => {
    if (!payment) return;
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('payments')
        .update({
          is_voided: true,
          void_reason: values.void_reason,
          voided_at: new Date().toISOString(),
        })
        .eq('id', payment.id);

      if (error) {
        throw new Error(error.message);
      }

      toast.success('Payment voided');
      onOpenChange(false);
      onVoided();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to void payment.';
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Void Payment?</DialogTitle>
          <DialogDescription>
            Payments cannot be deleted. Voiding{' '}
            <span className="font-medium text-foreground">
              {payment ? formatINR(Number(payment.amount)) : ''}
            </span>{' '}
            for <span className="font-medium text-foreground">{memberName}</span> marks this
            transaction as voided permanently and excludes it from revenue totals.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="void_reason">Void Reason</Label>
            <Textarea
              id="void_reason"
              rows={3}
              placeholder="e.g. Duplicate entry, payment reversed by bank..."
              disabled={isSubmitting}
              {...register('void_reason')}
            />
            {errors.void_reason && (
              <p className="text-xs text-destructive">{errors.void_reason.message}</p>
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
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {isSubmitting ? 'Voiding...' : 'Confirm Void Payment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
