-- IronLedger Gym Admin - Initial Schema, Constraints, Indexes, RLS & RPC Functions
-- Run this migration in Supabase SQL Editor or via Supabase CLI.

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. Shared trigger function for updated_at (UTC)
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. Tables

-- 3.1 Admins (linked 1:1 with auth.users; accounts are created manually in Supabase)
CREATE TABLE public.admins (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.2 Members (soft-delete via is_active; phone is unique)
CREATE TABLE public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) > 0),
  phone text NOT NULL UNIQUE CHECK (char_length(trim(phone)) >= 7),
  email text CHECK (email IS NULL OR char_length(trim(email)) > 3),
  gender text NOT NULL CHECK (gender IN ('male', 'female', 'other')),
  date_of_birth date NOT NULL CHECK (date_of_birth <= CURRENT_DATE),
  address text NOT NULL CHECK (char_length(trim(address)) > 0),
  emergency_contact text NOT NULL CHECK (char_length(trim(emergency_contact)) >= 7),
  joined_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.3 Plans (deactivated via is_active, never hard-deleted)
CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  duration_days integer NOT NULL CHECK (duration_days > 0),
  price numeric(10, 2) NOT NULL CHECK (price > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.4 Memberships (non-overlapping half-open [start_date, end_date) per member)
CREATE TABLE public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memberships_dates_check CHECK (end_date >= start_date),
  CONSTRAINT memberships_no_overlap EXCLUDE USING gist (
    member_id WITH =,
    daterange(start_date, end_date, '[)') WITH &&
  )
);

-- 3.5 Attendance
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  check_in_time timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.6 Payments (immutable once created; cannot be deleted, only voided with a reason)
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL REFERENCES public.memberships(id) ON DELETE RESTRICT,
  amount numeric(10, 2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card')),
  paid_on timestamptz NOT NULL DEFAULT now(),
  notes text,
  is_voided boolean NOT NULL DEFAULT false,
  void_reason text,
  voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_void_consistency_check CHECK (
    (is_voided = false AND void_reason IS NULL AND voided_at IS NULL)
    OR (is_voided = true AND void_reason IS NOT NULL AND char_length(trim(void_reason)) > 0 AND voided_at IS NOT NULL)
  )
);

-- 4. Indexes
CREATE INDEX idx_members_phone ON public.members (phone);
CREATE INDEX idx_members_is_active ON public.members (is_active);
CREATE INDEX idx_memberships_end_date ON public.memberships (end_date);
CREATE INDEX idx_memberships_member_id ON public.memberships (member_id);
CREATE INDEX idx_attendance_check_in_time ON public.attendance (check_in_time DESC);
CREATE INDEX idx_attendance_member_check_in ON public.attendance (member_id, check_in_time DESC);
CREATE INDEX idx_payments_paid_on ON public.payments (paid_on DESC);
CREATE INDEX idx_payments_member_id ON public.payments (member_id);

-- 5. Triggers
CREATE TRIGGER set_admins_updated_at
  BEFORE UPDATE ON public.admins
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_members_updated_at
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_plans_updated_at
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_memberships_updated_at
  BEFORE UPDATE ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_payment_deletion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Payments cannot be deleted. Void the payment with a reason instead.';
END;
$$;

CREATE TRIGGER block_payments_delete
  BEFORE DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_deletion();

CREATE OR REPLACE FUNCTION public.guard_payment_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.member_id IS DISTINCT FROM NEW.member_id
     OR OLD.membership_id IS DISTINCT FROM NEW.membership_id
     OR OLD.amount IS DISTINCT FROM NEW.amount
     OR OLD.payment_method IS DISTINCT FROM NEW.payment_method
     OR OLD.paid_on IS DISTINCT FROM NEW.paid_on THEN
    RAISE EXCEPTION 'Core payment fields cannot be modified after creation.';
  END IF;

  IF OLD.is_voided = true AND NEW.is_voided = false THEN
    RAISE EXCEPTION 'A voided payment cannot be un-voided.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_payments_update
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.guard_payment_update();

-- 6. Admin Verification Helper & Row Level Security
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins
    WHERE id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON public.admins TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.members, public.plans, public.memberships, public.payments TO authenticated;
GRANT SELECT, INSERT ON public.attendance TO authenticated;

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Admins: authenticated users may only read their own row in admins
CREATE POLICY "Admins can view own admin record"
  ON public.admins
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Members: admin-only SELECT, INSERT, UPDATE (no DELETE)
CREATE POLICY "Admins can read members"
  ON public.members FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert members"
  ON public.members FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update members"
  ON public.members FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Plans: admin-only SELECT, INSERT, UPDATE (no DELETE)
CREATE POLICY "Admins can read plans"
  ON public.plans FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert plans"
  ON public.plans FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update plans"
  ON public.plans FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Memberships: admin-only SELECT, INSERT, UPDATE (no DELETE)
CREATE POLICY "Admins can read memberships"
  ON public.memberships FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert memberships"
  ON public.memberships FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update memberships"
  ON public.memberships FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Attendance: admin-only SELECT, INSERT (no DELETE)
CREATE POLICY "Admins can read attendance"
  ON public.attendance FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert attendance"
  ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- Payments: admin-only SELECT, INSERT, UPDATE (voiding only; trigger + missing policy block DELETE)
CREATE POLICY "Admins can read payments"
  ON public.payments FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert payments"
  ON public.payments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update payments"
  ON public.payments FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. Transactional RPC: Create Membership + Payment Atomically
CREATE OR REPLACE FUNCTION public.create_membership_with_payment(
  p_member_id uuid,
  p_plan_id uuid,
  p_start_date date DEFAULT NULL,
  p_amount numeric DEFAULT NULL,
  p_payment_method text DEFAULT 'cash',
  p_paid_on timestamptz DEFAULT now(),
  p_notes text DEFAULT NULL,
  p_is_renewal boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_member public.members%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_today date;
  v_latest_end date;
  v_start_date date;
  v_end_date date;
  v_final_amount numeric(10, 2);
  v_membership_id uuid;
  v_payment_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required.';
  END IF;

  -- Lock member row to prevent concurrent duplicate active memberships
  SELECT * INTO v_member
  FROM public.members
  WHERE id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found.';
  END IF;

  IF NOT v_member.is_active THEN
    RAISE EXCEPTION 'Cannot assign or renew membership for an inactive member.';
  END IF;

  SELECT * INTO v_plan
  FROM public.plans
  WHERE id = p_plan_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plan not found.';
  END IF;

  IF NOT v_plan.is_active THEN
    RAISE EXCEPTION 'Selected plan is inactive.';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Kolkata')::date;

  SELECT end_date INTO v_latest_end
  FROM public.memberships
  WHERE member_id = p_member_id
  ORDER BY end_date DESC
  LIMIT 1;

  IF p_is_renewal THEN
    IF v_latest_end IS NOT NULL AND v_latest_end >= v_today THEN
      v_start_date := v_latest_end;
    ELSE
      v_start_date := v_today;
    END IF;
  ELSE
    v_start_date := COALESCE(p_start_date, v_today);

    IF v_latest_end IS NOT NULL AND v_latest_end >= v_today AND v_start_date <= v_latest_end THEN
      RAISE EXCEPTION 'Member already has an active membership ending on %. Use Renew instead.', v_latest_end;
    END IF;
  END IF;

  v_end_date := v_start_date + v_plan.duration_days;
  v_final_amount := COALESCE(p_amount, v_plan.price);

  IF v_final_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  IF p_payment_method NOT IN ('cash', 'upi', 'card') THEN
    RAISE EXCEPTION 'Invalid payment method. Allowed: cash, upi, card.';
  END IF;

  INSERT INTO public.memberships (member_id, plan_id, start_date, end_date)
  VALUES (p_member_id, p_plan_id, v_start_date, v_end_date)
  RETURNING id INTO v_membership_id;

  INSERT INTO public.payments (
    member_id,
    membership_id,
    amount,
    payment_method,
    paid_on,
    notes
  )
  VALUES (
    p_member_id,
    v_membership_id,
    v_final_amount,
    p_payment_method,
    COALESCE(p_paid_on, now()),
    NULLIF(trim(COALESCE(p_notes, '')), '')
  )
  RETURNING id INTO v_payment_id;

  RETURN jsonb_build_object(
    'membership_id', v_membership_id,
    'payment_id', v_payment_id,
    'start_date', v_start_date,
    'end_date', v_end_date,
    'amount', v_final_amount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_membership_with_payment(uuid, uuid, date, numeric, text, timestamptz, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_membership_with_payment(uuid, uuid, date, numeric, text, timestamptz, text, boolean) TO authenticated;

-- 8. Transactional RPC: Attendance Check-In (enforces active membership + 2-hour cooldown)
CREATE OR REPLACE FUNCTION public.check_in_member(p_member_id uuid)
RETURNS public.attendance
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_member public.members%ROWTYPE;
  v_today date;
  v_has_active boolean;
  v_recent_check_in timestamptz;
  v_attendance public.attendance%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: admin access required.';
  END IF;

  SELECT * INTO v_member
  FROM public.members
  WHERE id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found.';
  END IF;

  IF NOT v_member.is_active THEN
    RAISE EXCEPTION 'Member account is inactive. Reactivate member before check-in.';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Kolkata')::date;

  SELECT EXISTS (
    SELECT 1
    FROM public.memberships
    WHERE member_id = p_member_id
      AND start_date <= v_today
      AND end_date >= v_today
  ) INTO v_has_active;

  IF NOT v_has_active THEN
    RAISE EXCEPTION 'Check-in blocked: no active membership for today. Please assign or renew a plan.';
  END IF;

  SELECT check_in_time INTO v_recent_check_in
  FROM public.attendance
  WHERE member_id = p_member_id
    AND check_in_time >= (now() - interval '2 hours')
  ORDER BY check_in_time DESC
  LIMIT 1;

  IF v_recent_check_in IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate check-in blocked: member already checked in within the last 2 hours.';
  END IF;

  INSERT INTO public.attendance (member_id, check_in_time)
  VALUES (p_member_id, now())
  RETURNING * INTO v_attendance;

  RETURN v_attendance;
END;
$$;

REVOKE ALL ON FUNCTION public.check_in_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_in_member(uuid) TO authenticated;
