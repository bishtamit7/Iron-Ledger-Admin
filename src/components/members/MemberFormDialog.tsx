import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { getTodayIST } from '../../lib/dates';
import { getSupabaseClient } from '../../lib/supabase';
import type { Gender, MemberRecord } from '../../types/database';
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

const memberSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number must be at least 7 digits')
    .max(20, 'Phone number is too long')
    .regex(/^[+\d\s-]+$/, 'Phone number can only contain digits, spaces, +, or -'),
  email: z
    .string()
    .trim()
    .refine((val) => val === '' || z.string().email().safeParse(val).success, {
      message: 'Enter a valid email address',
    }),
  gender: z.enum(['male', 'female', 'other'], {
    error: 'Please select a gender',
  }),
  date_of_birth: z
    .string()
    .min(1, 'Date of birth is required')
    .refine((val) => val <= getTodayIST(), {
      message: 'Date of birth cannot be in the future',
    }),
  address: z.string().trim().min(3, 'Address is required'),
  emergency_contact: z
    .string()
    .trim()
    .min(7, 'Emergency contact must be at least 7 digits')
    .max(20, 'Emergency contact is too long')
    .regex(/^[+\d\s-]+$/, 'Enter a valid phone number'),
  joined_date: z.string().min(1, 'Joined date is required'),
  notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters'),
});

type MemberFormValues = z.infer<typeof memberSchema>;

interface MemberFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberRecord | null;
  onSaved: () => void;
}

export function MemberFormDialog({
  open,
  onOpenChange,
  member,
  onSaved,
}: MemberFormDialogProps) {
  const isEditing = member !== null;

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      email: '',
      gender: 'male',
      date_of_birth: '',
      address: '',
      emergency_contact: '',
      joined_date: getTodayIST(),
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (member) {
      reset({
        full_name: member.full_name,
        phone: member.phone,
        email: member.email ?? '',
        gender: member.gender,
        date_of_birth: member.date_of_birth,
        address: member.address,
        emergency_contact: member.emergency_contact,
        joined_date: member.joined_date,
        notes: member.notes ?? '',
      });
    } else {
      reset({
        full_name: '',
        phone: '',
        email: '',
        gender: 'male',
        date_of_birth: '',
        address: '',
        emergency_contact: '',
        joined_date: getTodayIST(),
        notes: '',
      });
    }
  }, [open, member, reset]);

  const onSubmit = async (values: MemberFormValues) => {
    try {
      const supabase = getSupabaseClient();
      const payload = {
        full_name: values.full_name,
        phone: values.phone,
        email: values.email === '' ? null : values.email,
        gender: values.gender as Gender,
        date_of_birth: values.date_of_birth,
        address: values.address,
        emergency_contact: values.emergency_contact,
        joined_date: values.joined_date,
        notes: values.notes === '' ? null : values.notes,
      };

      if (isEditing && member) {
        const { error } = await supabase
          .from('members')
          .update(payload)
          .eq('id', member.id);

        if (error) {
          if (error.code === '23505') {
            setError('phone', { message: 'A member with this phone number already exists.' });
            return;
          }
          throw new Error(error.message);
        }

        toast.success(`Updated ${values.full_name}`);
      } else {
        const { error } = await supabase.from('members').insert({
          ...payload,
          is_active: true,
        });

        if (error) {
          if (error.code === '23505') {
            setError('phone', { message: 'A member with this phone number already exists.' });
            return;
          }
          throw new Error(error.message);
        }

        toast.success(`Added ${values.full_name}`);
      }

      onOpenChange(false);
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save member.';
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Member' : 'Add Member'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update member contact details and profile information.'
              : 'Register a new gym member record. Phone number must be unique.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                placeholder="Aarav Sharma"
                disabled={isSubmitting}
                {...register('full_name')}
              />
              {errors.full_name && (
                <p className="text-xs text-destructive">{errors.full_name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="+919810112233"
                disabled={isSubmitting}
                {...register('phone')}
              />
              {errors.phone && (
                <p className="text-xs text-destructive">{errors.phone.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email (optional)</Label>
              <Input
                id="email"
                type="email"
                placeholder="member@example.in"
                disabled={isSubmitting}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gender">Gender</Label>
              <Controller
                control={control}
                name="gender"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isSubmitting}
                  >
                    <SelectTrigger id="gender">
                      <SelectValue placeholder="Select gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.gender && (
                <p className="text-xs text-destructive">{errors.gender.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="date_of_birth">Date of Birth</Label>
              <Input
                id="date_of_birth"
                type="date"
                max={getTodayIST()}
                disabled={isSubmitting}
                {...register('date_of_birth')}
              />
              {errors.date_of_birth && (
                <p className="text-xs text-destructive">{errors.date_of_birth.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="joined_date">Joined Date</Label>
              <Input
                id="joined_date"
                type="date"
                disabled={isSubmitting}
                {...register('joined_date')}
              />
              {errors.joined_date && (
                <p className="text-xs text-destructive">{errors.joined_date.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emergency_contact">Emergency Contact</Label>
            <Input
              id="emergency_contact"
              type="tel"
              placeholder="+919810112200"
              disabled={isSubmitting}
              {...register('emergency_contact')}
            />
            {errors.emergency_contact && (
              <p className="text-xs text-destructive">{errors.emergency_contact.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="address">Address</Label>
            <Textarea
              id="address"
              rows={2}
              placeholder="Street, area, city"
              disabled={isSubmitting}
              {...register('address')}
            />
            {errors.address && (
              <p className="text-xs text-destructive">{errors.address.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea
              id="notes"
              rows={2}
              placeholder="Training goals, health notes..."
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
                ? isEditing
                  ? 'Saving changes...'
                  : 'Adding member...'
                : isEditing
                  ? 'Save changes'
                  : 'Add member'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
