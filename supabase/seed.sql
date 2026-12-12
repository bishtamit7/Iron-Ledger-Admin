-- IronLedger Gym Admin - Seed Data
-- Includes 3 plans, 10 sample members, and sample memberships, payments, and attendance records.
--
-- IMPORTANT: After creating your admin user in Supabase Dashboard -> Authentication -> Users,
-- run the snippet below (replacing the email) so that user passes RLS checks:
--
-- INSERT INTO public.admins (id, email, full_name)
-- SELECT id, email, 'Head Admin'
-- FROM auth.users
-- WHERE email = 'admin@ironledger.in'
-- ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;

  -- Plan IDs
  v_plan_monthly uuid := '11111111-1111-4111-8111-111111111101';
  v_plan_quarterly uuid := '11111111-1111-4111-8111-111111111102';
  v_plan_yearly uuid := '11111111-1111-4111-8111-111111111103';

  -- Member IDs (10 sample members)
  v_m1 uuid := '22222222-2222-4222-8222-222222222201';
  v_m2 uuid := '22222222-2222-4222-8222-222222222202';
  v_m3 uuid := '22222222-2222-4222-8222-222222222203';
  v_m4 uuid := '22222222-2222-4222-8222-222222222204';
  v_m5 uuid := '22222222-2222-4222-8222-222222222205';
  v_m6 uuid := '22222222-2222-4222-8222-222222222206';
  v_m7 uuid := '22222222-2222-4222-8222-222222222207';
  v_m8 uuid := '22222222-2222-4222-8222-222222222208';
  v_m9 uuid := '22222222-2222-4222-8222-222222222209';
  v_m10 uuid := '22222222-2222-4222-8222-222222222210';

  -- Membership IDs
  v_ms1 uuid := '33333333-3333-4333-8333-333333333301';
  v_ms2 uuid := '33333333-3333-4333-8333-333333333302';
  v_ms3 uuid := '33333333-3333-4333-8333-333333333303';
  v_ms4 uuid := '33333333-3333-4333-8333-333333333304';
  v_ms5 uuid := '33333333-3333-4333-8333-333333333305';
  v_ms6 uuid := '33333333-3333-4333-8333-333333333306';
  v_ms7 uuid := '33333333-3333-4333-8333-333333333307';
  v_ms8 uuid := '33333333-3333-4333-8333-333333333308';
  v_ms9 uuid := '33333333-3333-4333-8333-333333333309';
  v_ms10_old uuid := '33333333-3333-4333-8333-333333333310';
BEGIN
  -- 1. Seed 3 Plans
  INSERT INTO public.plans (id, name, duration_days, price, is_active) VALUES
    (v_plan_monthly, 'Monthly', 30, 1500.00, true),
    (v_plan_quarterly, 'Quarterly', 90, 4000.00, true),
    (v_plan_yearly, 'Yearly', 365, 14000.00, true)
  ON CONFLICT (id) DO NOTHING;

  -- 2. Seed 10 Sample Members
  INSERT INTO public.members (
    id, full_name, phone, email, gender, date_of_birth, address, emergency_contact, joined_date, notes, is_active
  ) VALUES
    (v_m1, 'Aarav Sharma', '+919810112233', 'aarav.sharma@example.in', 'male', '1994-05-14', 'B-42 Indiranagar, Bengaluru', '+919810112200', v_today - 180, 'Prefers morning strength training.', true),
    (v_m2, 'Priya Nair', '+919820223344', 'priya.nair@example.in', 'female', '1997-11-02', '18 Bandra West, Mumbai', '+919820223300', v_today - 150, 'Focus on cardio and mobility.', true),
    (v_m3, 'Rohan Kulkarni', '+919830334455', 'rohan.k@example.in', 'male', '1991-02-28', '204 Kothrud, Pune', '+919830334400', v_today - 120, NULL, true),
    (v_m4, 'Ananya Iyer', '+919840445566', 'ananya.iyer@example.in', 'female', '1999-08-19', '12 Adyar, Chennai', '+919840445500', v_today - 95, 'Vegetarian diet consultation completed.', true),
    (v_m5, 'Vikramaditya Singh', '+919850556677', NULL, 'male', '1988-12-05', '77 C-Scheme, Jaipur', '+919850556600', v_today - 90, 'Lower back recovery program.', true),
    (v_m6, 'Sneha Patel', '+919860667788', 'sneha.patel@example.in', 'female', '1996-04-10', '9 Navrangpura, Ahmedabad', '+919860667700', v_today - 60, NULL, true),
    (v_m7, 'Kabir Malhotra', '+919870778899', 'kabir.m@example.in', 'male', '1993-07-23', '51 Greater Kailash I, New Delhi', '+919870778800', v_today - 45, 'Evening batch regular.', true),
    (v_m8, 'Meera Krishnan', '+919880889900', 'meera.krishnan@example.in', 'female', '1995-01-30', '33 Panampilly Nagar, Kochi', '+919880889911', v_today - 35, NULL, true),
    (v_m9, 'Arjun Deshmukh', '+919890990011', 'arjun.d@example.in', 'male', '1990-09-12', '15 Jubilee Hills, Hyderabad', '+919890990022', v_today - 20, 'Personal training inquiry.', true),
    (v_m10, 'Neha Verma', '+919710101010', 'neha.verma@example.in', 'female', '1998-03-08', '88 Gomti Nagar, Lucknow', '+919710101020', v_today - 200, 'Moved out of city; account deactivated.', false)
  ON CONFLICT (id) DO NOTHING;

  -- 3. Seed Memberships (mix of active, expiring within 7 days, and expired)
  INSERT INTO public.memberships (id, member_id, plan_id, start_date, end_date) VALUES
    -- Active long-term / recent
    (v_ms1, v_m1, v_plan_yearly, v_today - 120, v_today + 245),
    (v_ms2, v_m2, v_plan_quarterly, v_today - 30, v_today + 60),
    (v_ms3, v_m3, v_plan_quarterly, v_today - 15, v_today + 75),
    (v_ms4, v_m4, v_plan_monthly, v_today - 10, v_today + 20),
    -- Expiring soon (within 7 days)
    (v_ms5, v_m5, v_plan_monthly, v_today - 28, v_today + 2),
    (v_ms6, v_m6, v_plan_monthly, v_today - 26, v_today + 4),
    (v_ms7, v_m7, v_plan_quarterly, v_today - 84, v_today + 6),
    -- Expired memberships
    (v_ms8, v_m8, v_plan_monthly, v_today - 35, v_today - 5),
    (v_ms9, v_m9, v_plan_monthly, v_today - 45, v_today - 15),
    (v_ms10_old, v_m10, v_plan_monthly, v_today - 160, v_today - 130)
  ON CONFLICT (id) DO NOTHING;

  -- 4. Seed Payments across recent months (plus 1 voided payment)
  INSERT INTO public.payments (
    id, member_id, membership_id, amount, payment_method, paid_on, notes, is_voided, void_reason, voided_at
  ) VALUES
    ('44444444-4444-4444-8444-444444444401', v_m1, v_ms1, 14000.00, 'upi', (v_today - 120)::timestamp AT TIME ZONE 'Asia/Kolkata', 'Annual plan paid via GPay', false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444402', v_m2, v_ms2, 4000.00, 'card', (v_today - 30)::timestamp AT TIME ZONE 'Asia/Kolkata', 'POS card swipe', false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444403', v_m3, v_ms3, 4000.00, 'upi', (v_today - 15)::timestamp AT TIME ZONE 'Asia/Kolkata', 'PhonePe transfer', false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444404', v_m4, v_ms4, 1500.00, 'cash', (v_today - 10)::timestamp AT TIME ZONE 'Asia/Kolkata', 'Front desk cash', false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444405', v_m5, v_ms5, 1500.00, 'upi', (v_today - 28)::timestamp AT TIME ZONE 'Asia/Kolkata', NULL, false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444406', v_m6, v_ms6, 1500.00, 'cash', (v_today - 26)::timestamp AT TIME ZONE 'Asia/Kolkata', NULL, false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444407', v_m7, v_ms7, 4000.00, 'card', (v_today - 84)::timestamp AT TIME ZONE 'Asia/Kolkata', NULL, false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444408', v_m8, v_ms8, 1500.00, 'upi', (v_today - 35)::timestamp AT TIME ZONE 'Asia/Kolkata', NULL, false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444409', v_m9, v_ms9, 1500.00, 'cash', (v_today - 45)::timestamp AT TIME ZONE 'Asia/Kolkata', NULL, false, NULL, NULL),
    ('44444444-4444-4444-8444-444444444410', v_m10, v_ms10_old, 1500.00, 'upi', (v_today - 160)::timestamp AT TIME ZONE 'Asia/Kolkata', 'Duplicate entry voided', true, 'Entered twice by mistake', (v_today - 159)::timestamp AT TIME ZONE 'Asia/Kolkata')
  ON CONFLICT (id) DO NOTHING;

  -- 5. Seed Sample Attendance Check-ins (today and past days)
  INSERT INTO public.attendance (id, member_id, check_in_time) VALUES
    ('55555555-5555-4555-8555-555555555501', v_m1, now() - interval '3 hours'),
    ('55555555-5555-4555-8555-555555555502', v_m2, now() - interval '2 hours 15 minutes'),
    ('55555555-5555-4555-8555-555555555503', v_m1, now() - interval '1 day 3 hours'),
    ('55555555-5555-4555-8555-555555555504', v_m3, now() - interval '1 day 2 hours'),
    ('55555555-5555-4555-8555-555555555505', v_m5, now() - interval '2 days 4 hours')
  ON CONFLICT (id) DO NOTHING;
END $$;
