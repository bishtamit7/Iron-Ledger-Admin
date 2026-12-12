import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  CreditCard,
  Dumbbell,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { formatDateDisplay, getTodayIST } from '../lib/dates';
import { cn } from '../lib/utils';
import { GymMotionBackdrop } from './GymMotionBackdrop';
import { Button } from './ui/button';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/plans', label: 'Plans', icon: Layers },
  { to: '/memberships', label: 'Memberships', icon: Dumbbell },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
];

function BrandEmblem() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-6 w-6 shrink-0 text-orange-500"
      aria-hidden="true"
    >
      <rect x="2" y="7" width="3" height="10" rx="1" fill="currentColor" />
      <rect x="6" y="4" width="2.5" height="16" rx="1" fill="currentColor" />
      <rect x="8.5" y="10.75" width="7" height="2.5" fill="currentColor" />
      <rect x="15.5" y="4" width="2.5" height="16" rx="1" fill="currentColor" />
      <rect x="19" y="7" width="3" height="10" rx="1" fill="currentColor" />
    </svg>
  );
}

export function AppLayout() {
  const { admin, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const todayDisplay = formatDateDisplay(getTodayIST());

  const currentNavItem =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) ?? NAV_ITEMS[0];

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      toast.success('Signed out successfully');
      navigate('/login', { replace: true });
    } catch {
      toast.error('Failed to sign out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };

  const adminInitials = (admin?.full_name ?? 'AD')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Main Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px]',
                isActive
                  ? 'bg-orange-500/15 text-orange-400 font-semibold border border-orange-500/25'
                  : 'text-slate-400 hover:bg-white/6 hover:text-slate-100 border border-transparent',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="relative min-h-screen bg-[#090b0f] text-foreground flex">
      <GymMotionBackdrop variant="workspace" routePath={location.pathname} />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 border-r border-white/10 bg-[#0b0e14]/90 backdrop-blur-xl text-slate-100">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-white/10">
          <BrandEmblem />
          <span className="font-display text-xl font-bold uppercase tracking-wider text-white whitespace-nowrap shrink-0">
            IronLedger
          </span>
        </div>

        {renderNavLinks()}

        <div className="border-t border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500/15 border border-orange-500/30 text-xs font-semibold text-orange-300">
              {adminInitials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">{admin?.full_name}</p>
              <p className="text-xs text-slate-400 truncate">{admin?.email}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full justify-start border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#0b0e14]/95 backdrop-blur-xl text-slate-100 border-r border-white/10 shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <BrandEmblem />
                <span className="font-display text-xl font-bold uppercase tracking-wider text-white">
                  IronLedger
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderNavLinks(() => setMobileMenuOpen(false))}

            <div className="border-t border-white/10 p-4 space-y-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500/15 border border-orange-500/30 text-xs font-semibold text-orange-300">
                  {adminInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{admin?.full_name}</p>
                  <p className="text-xs text-slate-400 truncate">{admin?.email}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={handleSignOut}
                disabled={signingOut}
                className="w-full justify-start min-h-[44px] border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-[#0d1118]/80 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-display uppercase tracking-wider text-orange-400">
                IronLedger
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
              <h1 className="text-base font-semibold text-white truncate">
                {currentNavItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs font-mono text-slate-400 tabular-nums whitespace-nowrap">
              {todayDisplay} · IST
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              disabled={signingOut}
              className="lg:hidden text-slate-200 hover:text-white"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sign out</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
