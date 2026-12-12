# IronLedger Gym Admin

Single-role gym management web application built for gym administrators and reception staff. Members do not log in; all member, plan, membership, payment, and attendance workflows are managed exclusively by authenticated admins.

## Tech Stack

- **Frontend**: React, Vite, TypeScript, Tailwind CSS, shadcn/ui (Radix primitives), React Router
- **Forms & Validation**: React Hook Form + Zod
- **Backend, Auth & Database**: Supabase (PostgreSQL, Row Level Security, Supabase Auth)
- **Locale & Timezone**: INR (`₹`) currency formatting, `Asia/Kolkata` display timezone, UTC timestamp storage

---

## Features

- **Admin Auth (`/login`)**: Email/password login via Supabase Auth with session persistence across page refreshes. No public signup page. Access is verified against `public.admins`.
- **Members (`/members`)**: List, search by name/phone, filter by active/inactive, add, edit, and soft-delete (`is_active = false`).
- **Plans (`/plans`)**: Create, edit, and deactivate/reactivate membership plans with INR pricing and duration in days.
- **Memberships (`/memberships`)**: Assign plans or renew memberships. Computes `Active`, `Expiring Soon` (within 7 days), and `Expired` statuses. Renewals start from the old `end_date` if still active, otherwise from today (IST).
- **Payments (`/payments`)**: Creating a membership and recording its payment happen atomically in one PostgreSQL transaction (`create_membership_with_payment` RPC). Filter by member and IST date range. Payments cannot be deleted, only voided with a reason.
- **Attendance Check-in (`/attendance`)**: Search member by name/phone and check in (`check_in_member` RPC). Blocks expired/missing/inactive memberships and duplicate check-ins within 2 hours. Shows today's check-ins and per-member history.
- **Dashboard (`/`)**: Total active members, memberships expiring in 7 days, today's check-ins, this month's revenue, expiring-soon member list with phone numbers, and a 6-month INR revenue chart.

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase Database

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard and run `supabase/migrations/0001_initial_schema.sql`.
3. (Optional) Run `supabase/seed.sql` in **SQL Editor** to load 3 sample plans (`Monthly`, `Quarterly`, `Yearly`), 10 sample members, and sample memberships, payments, and attendance records.

### 3. Create Your First Admin Account

Public signup is disabled. Create admins manually:

1. In Supabase Dashboard, go to **Authentication → Users → Add User** and create a user with email and password (enable **Auto Confirm User**).
2. Register that user in `public.admins` via **SQL Editor**:

```sql
INSERT INTO public.admins (id, email, full_name)
SELECT id, email, 'Head Admin'
FROM auth.users
WHERE email = 'admin@ironledger.in'
ON CONFLICT (id) DO NOTHING;
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your Supabase project values from **Project Settings → API**:

```env
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_ANON_KEY="your-supabase-anon-key"
```

> **Security note**: Never expose your Supabase `service_role` key in `.env` or any `VITE_*` variable. `.env` is ignored by `.gitignore`.

### 5. Run Locally & Test

```bash
# Run development server on port 3000
npm run dev

# Run date calculation unit tests
npm test

# Type-check and production build
npm run lint
npm run build
```

---

## Deployment (Supabase + Vercel)

### 1. Supabase Production Checklist

- Confirm `supabase/migrations/0001_initial_schema.sql` has been executed on your production Supabase project.
- Confirm RLS is enabled on all 6 tables (`admins`, `members`, `plans`, `memberships`, `attendance`, `payments`).
- Confirm at least one admin account exists in both `auth.users` and `public.admins`.
- Under **Authentication → URL Configuration**, set **Site URL** to your Vercel domain (e.g. `https://your-app.vercel.app`).

### 2. Deploy Frontend to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in [vercel.com](https://vercel.com):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add **Environment Variables** in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. `vercel.json` is included so refreshing any client route (`/members`, `/plans`, `/memberships`, `/payments`, `/attendance`, `/login`) resolves cleanly to `index.html`.
