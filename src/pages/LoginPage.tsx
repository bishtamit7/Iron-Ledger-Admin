import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Dumbbell, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { GymMotionBackdrop } from '../components/GymMotionBackdrop';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

interface LocationState {
  from?: {
    pathname?: string;
  };
}

export function LoginPage() {
  const { session, admin, loading, authError, signIn, clearAuthError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const redirectTo = state?.from?.pathname && state.from.pathname !== '/login'
    ? state.from.pathname
    : '/';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    return () => {
      clearAuthError();
    };
  }, [clearAuthError]);

  if (loading) {
    return (
      <div className="relative min-h-screen bg-[#090b0f] flex items-center justify-center p-6">
        <GymMotionBackdrop variant="login" />
        <div className="relative z-10 w-full max-w-sm space-y-3 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          <p className="text-sm text-slate-300">Checking session...</p>
        </div>
      </div>
    );
  }

  if (session && admin) {
    return <Navigate to={redirectTo} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    const result = await signIn(values.email, values.password);
    if (result.error) {
      setError('root', { message: result.error });
      toast.error(result.error);
      return;
    }

    toast.success('Signed in to IronLedger');
    navigate(redirectTo, { replace: true });
  };

  const formError = errors.root?.message ?? authError;

  return (
    <div className="relative min-h-screen bg-[#090b0f] text-foreground overflow-hidden">
      <GymMotionBackdrop variant="login" />

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-2">
        {/* Left Motion-Backdrop Hero Showcase (Desktop) */}
        <div className="hidden lg:flex flex-col justify-between bg-gradient-to-r from-[#090b0f]/85 via-[#090b0f]/55 to-transparent p-12 border-r border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-500">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-2xl font-bold uppercase tracking-wider text-white">
                IronLedger
              </span>
              <p className="text-[11px] uppercase tracking-widest text-orange-400 font-medium">
                Strength &amp; Floor Ops
              </p>
            </div>
          </div>

          <div className="max-w-lg space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-orange-400">
                Front Desk Command Center
              </p>
              <h1 className="font-display text-5xl font-bold uppercase tracking-wide leading-[1.02] text-white text-balance">
                Built for the iron floor and reception desk.
              </h1>
            </div>
            <p className="text-base text-slate-300 leading-relaxed max-w-md">
              Manage active members, training plans, atomic INR billing, and daily gym check-ins from a single administrator console.
            </p>
            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/15">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Currency &amp; Zone</p>
                <p className="mt-1 font-mono text-xs font-semibold text-white">INR (₹) · IST</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Billing Ledger</p>
                <p className="mt-1 font-mono text-xs font-semibold text-white">Atomic RPC</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Floor Access</p>
                <p className="mt-1 font-mono text-xs font-semibold text-white">Admin RLS</p>
              </div>
            </div>
          </div>

          <p className="text-xs font-mono tracking-wide text-slate-400">
            IRONLEDGER GYM ADMINISTRATION · INDIA
          </p>
        </div>

        {/* Right Sign-In Panel */}
        <div className="flex items-center justify-center p-4 sm:p-8 lg:p-12 bg-[#090b0f]/45 lg:bg-transparent">
          <div className="w-full max-w-md space-y-6">
            <div className="lg:hidden text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-orange-500/15 border border-orange-500/35 text-orange-500">
                <Dumbbell className="h-6 w-6" />
              </div>
              <h1 className="font-display text-3xl font-bold uppercase tracking-wider text-white">
                IronLedger
              </h1>
              <p className="text-sm text-slate-300">Gym Administration Sign In</p>
            </div>

            <Card className="bg-[#10141c]/88 backdrop-blur-xl border-white/15 shadow-2xl">
              <CardHeader className="space-y-1">
                <CardTitle className="font-display text-2xl uppercase tracking-wide text-white">
                  Admin Sign In
                </CardTitle>
                <CardDescription className="text-slate-300">
                  Sign in with your administrator credentials to continue.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!isSupabaseConfigured && (
                  <div className="mb-4 rounded-md border border-amber-500/40 bg-amber-950/70 p-3 text-xs text-amber-200 leading-relaxed">
                    {supabaseConfigError ??
                      'Supabase environment variables are missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.'}
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2.5 rounded-md border border-red-500/40 bg-red-950/70 p-3 text-sm text-red-200"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{formError}</span>
                  </div>
                )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@ironledger.in"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.email)}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p className="text-xs text-destructive">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      disabled={isSubmitting}
                      aria-invalid={Boolean(errors.password)}
                      className="pr-10"
                      {...register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-xs text-destructive">{errors.password.message}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full min-h-[44px]"
                  disabled={isSubmitting || !isSupabaseConfigured}
                >
                  {isSubmitting ? 'Signing in...' : 'Sign in'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
      </div>
    </div>
  );
}
