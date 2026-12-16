import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BedDouble,
  Building2,
  Calculator,
  FileCheck2,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { cn } from '@/lib/utils';
import { buttonClass } from '../common/Button';
import { Dialog } from '../common/Dialog';
import { CommandSearch, type CommandItem } from '../watermelon/CommandSearch';
import { EconomicsCalculatorModal } from '../economics/EconomicsCalculatorModal';

interface NavDestination {
  to: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
}

const HOME: NavDestination = {
  to: '/',
  label: 'Home',
  shortLabel: 'Home',
  description: 'Your progress, vacancies and residence fees',
  icon: Home,
};
const HOSTELS: NavDestination = {
  to: '/hostels',
  label: 'Hostels',
  shortLabel: 'Hostels',
  description: 'Compare hostels and open their floor plans',
  icon: Building2,
};
const ROOMS: NavDestination = {
  to: '/rooms',
  label: 'Rooms and fees',
  shortLabel: 'Rooms',
  description: 'Filter rooms by beds, cooling and washroom',
  icon: BedDouble,
};
const ROOMMATES: NavDestination = {
  to: '/roommates',
  label: 'Roommates',
  shortLabel: 'Roommates',
  description: 'Preferences, matches and requests',
  icon: Users,
};
const APPLY: NavDestination = {
  to: '/apply',
  label: 'Application',
  shortLabel: 'Apply',
  description: 'Rank up to three choices',
  icon: FileCheck2,
};
const STUDENT_DASHBOARD: NavDestination = {
  to: '/dashboard',
  label: 'My residence',
  shortLabel: 'Residence',
  description: 'Allotment, gate passes and maintenance',
  icon: LayoutDashboard,
};
const STAFF_DASHBOARD: NavDestination = {
  ...STUDENT_DASHBOARD,
  label: 'Warden desk',
  shortLabel: 'Desk',
  description: 'Gate pass decisions and maintenance tickets',
};
const ADMIN_DASHBOARD: NavDestination = { ...STAFF_DASHBOARD, label: 'Hostel office', shortLabel: 'Office' };
const SIGN_IN: NavDestination = {
  to: '/login',
  label: 'Sign in',
  shortLabel: 'Sign in',
  description: 'Student, warden and administrator accounts',
  icon: LogIn,
};

const isCurrent = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

const iconButton =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-md text-campus-foreground transition-colors hover:bg-campus-raised';

/** A hostel gate: two blocks either side of an arch. */
const BrandMark: React.FC = () => (
  <svg viewBox="0 0 32 32" className="size-9 shrink-0" aria-hidden="true">
    <rect width="32" height="32" rx="7" className="fill-campus-accent" />
    <path
      className="fill-campus"
      d="M6 25V11.5L16 6l10 5.500V25h-5.500v-6a4.500 4.500 0 0 0-9 0v6H6Zm9-12.500h2v-2h-2v2Z"
    />
  </svg>
);

const Brand: React.FC = () => (
  <span className="flex min-w-0 items-center gap-2.5">
    <BrandMark />
    <span className="min-w-0 leading-tight">
      <span className="block truncate text-[0.9375rem] font-bold tracking-[-0.01em] text-campus-foreground">
        <span className="sm:hidden">LPU</span>
        <span className="hidden sm:inline">Lovely Professional University</span>
      </span>
      <span className="block truncate text-[0.8125rem] text-campus-muted">Hostel Allocation</span>
    </span>
  </span>
);

const NavItem: React.FC<{ item: NavDestination; compact?: boolean; onNavigate?: () => void }> = ({
  item,
  compact,
  onNavigate,
}) => {
  const { pathname } = useLocation();
  const active = isCurrent(item.to, pathname);
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      title={compact ? item.label : undefined}
      aria-label={compact ? item.label : undefined}
      onClick={onNavigate}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-md text-[0.9375rem] transition-colors',
        compact ? 'justify-center' : 'px-3',
        active
          ? 'bg-accent-soft font-semibold text-accent-text'
          : 'font-medium text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <Icon size={18} aria-hidden="true" className="shrink-0" />
      {!compact && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, isStudent, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [railExpanded, setRailExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);

  const dashboard = isStudent ? STUDENT_DASHBOARD : user?.role === 'ADMIN' ? ADMIN_DASHBOARD : STAFF_DASHBOARD;
  const destinations = useMemo<NavDestination[]>(() => {
    if (!isAuthenticated) return [HOME, HOSTELS, ROOMS];
    if (!isStudent) return [HOME, dashboard, HOSTELS, ROOMS];
    return [HOME, dashboard, HOSTELS, ROOMS, ROOMMATES, APPLY];
  }, [isAuthenticated, isStudent, dashboard]);

  const bottomBar = !isAuthenticated
    ? [HOME, HOSTELS, ROOMS, SIGN_IN]
    : isStudent
      ? [HOME, HOSTELS, APPLY, dashboard]
      : [HOME, HOSTELS, ROOMS, dashboard];

  const isDark = resolvedTheme === 'dark';
  const ThemeIcon = isDark ? Sun : Moon;
  const themeLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  const accountName = user?.student?.full_name || user?.email || 'Account';

  const commandItems = useMemo<CommandItem[]>(
    () => [
      ...[...destinations, ...(isAuthenticated ? [] : [SIGN_IN])].map(({ to, label, description, icon: Icon }) => ({
        id: to === '/' ? 'home' : to.slice(1),
        title: label,
        subtitle: description,
        section: 'Pages',
        icon: <Icon size={17} />,
        action: () => navigate(to),
      })),
      {
        id: 'fees',
        title: 'Fee estimator',
        subtitle: 'Room, mess and electricity for one session',
        section: 'Tools',
        icon: <Calculator size={17} />,
        action: () => setCalcOpen(true),
      },
      {
        id: 'theme',
        title: themeLabel,
        section: 'Tools',
        icon: <ThemeIcon size={17} />,
        action: toggleTheme,
      },
    ],
    [destinations, isAuthenticated, navigate, themeLabel, ThemeIcon, toggleTheme],
  );

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout().catch(() => undefined);
    navigate('/login');
  };

  const isAuthPage = ['/login', '/register'].includes(location.pathname);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-campus-accent px-4 py-3 font-semibold text-accent-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-campus-border bg-campus text-campus-foreground">
        <div className="flex h-16 items-center gap-2 px-2 sm:px-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            className={cn(iconButton, 'min-[840px]:hidden')}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            aria-expanded={railExpanded}
            aria-label={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className={cn(iconButton, 'hidden min-[840px]:inline-flex')}
          >
            {railExpanded ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
          </button>

          <Link to="/" className="min-w-0 rounded-md">
            <Brand />
          </Link>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-haspopup="dialog"
              aria-label="Search the portal"
              className={cn(
                iconButton,
                'lg:w-60 lg:justify-start lg:gap-2.5 lg:border lg:border-campus-border lg:px-3 lg:text-campus-muted',
              )}
            >
              <Search size={18} aria-hidden="true" className="shrink-0" />
              <span className="hidden text-sm lg:inline">Search the portal</span>
              <kbd className="ml-auto hidden font-mono text-xs lg:inline">Ctrl K</kbd>
            </button>
            <button type="button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className={iconButton}>
              <ThemeIcon size={18} aria-hidden="true" />
            </button>

            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="hidden min-h-11 max-w-52 items-center rounded-md px-3 text-sm font-semibold transition-colors hover:bg-campus-raised md:inline-flex"
                >
                  <span className="truncate">{accountName}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  title="Sign out"
                  className={cn(iconButton, 'hidden sm:inline-flex')}
                >
                  <LogOut size={18} aria-hidden="true" />
                </button>
              </>
            ) : (
              !isAuthPage && (
                <Link to="/login" className={buttonClass('accent', 'sm', 'max-sm:hidden')}>
                  Sign in
                </Link>
              )
            )}
          </div>
        </div>
      </header>

      <div className="flex min-w-0 flex-1">
        <aside
          className={cn(
            'sticky top-16 hidden h-[calc(100dvh-4rem)] shrink-0 flex-col justify-between overflow-y-auto border-r border-border bg-card p-3 transition-[width] duration-200 min-[840px]:flex',
            railExpanded ? 'w-[232px]' : 'w-[68px]',
          )}
        >
          <nav aria-label="Main" className="flex flex-col gap-1">
            {destinations.map((item) => (
              <NavItem key={item.to} item={item} compact={!railExpanded} />
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setCalcOpen(true)}
            aria-haspopup="dialog"
            aria-label="Fee estimator"
            title={railExpanded ? undefined : 'Fee estimator'}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-md border border-border-strong bg-background text-[0.9375rem] font-medium transition-colors hover:border-control',
              railExpanded ? 'px-3' : 'justify-center',
            )}
          >
            <Calculator size={18} aria-hidden="true" className="shrink-0" />
            {railExpanded && <span className="truncate">Fee estimator</span>}
          </button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>

      <Dialog isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} label="Menu" className="dialog-drawer">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between gap-2 bg-campus pr-2 pl-4">
            <Brand />
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className={iconButton}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
            {destinations.map((item) => (
              <NavItem key={item.to} item={item} onNavigate={() => setDrawerOpen(false)} />
            ))}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setCalcOpen(true);
              }}
              className="flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Calculator size={18} aria-hidden="true" />
              Fee estimator
            </button>
          </nav>
          <div className="grid gap-2 border-t border-border p-4">
            {isAuthenticated ? (
              <>
                <p className="truncate text-sm text-muted-foreground">Signed in as {accountName}</p>
                <button type="button" onClick={handleLogout} className={buttonClass('secondary', 'sm')}>
                  <LogOut size={16} aria-hidden="true" />
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setDrawerOpen(false)} className={buttonClass('primary', 'sm')}>
                  <LogIn size={16} aria-hidden="true" />
                  Sign in
                </Link>
                <Link to="/register" onClick={() => setDrawerOpen(false)} className={buttonClass('secondary', 'sm')}>
                  <UserPlus size={16} aria-hidden="true" />
                  Activate a student account
                </Link>
              </>
            )}
          </div>
        </div>
      </Dialog>

      {/* Left out on the sign-in forms so it never covers their submit button. */}
      {!isAuthPage && (
        <nav
          aria-label="Quick links"
          className="sticky bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] min-[840px]:hidden"
        >
          <ul className="grid grid-cols-4">
            {bottomBar.map((item) => {
              const active = isCurrent(item.to, location.pathname);
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={cn(
                      'flex h-15 flex-col items-center justify-center gap-1 text-xs',
                      active ? 'font-semibold text-accent-text' : 'font-medium text-muted-foreground',
                    )}
                  >
                    <Icon size={20} aria-hidden="true" />
                    {item.shortLabel}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <CommandSearch items={commandItems} isOpen={searchOpen} onOpenChange={setSearchOpen} />
      <EconomicsCalculatorModal isOpen={calcOpen} onClose={() => setCalcOpen(false)} />
    </div>
  );
};
