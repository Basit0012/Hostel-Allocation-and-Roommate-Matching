import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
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
import { NotificationCenter } from './NotificationCenter';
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
const REPORTS: NavDestination = {
  to: '/reports',
  label: 'Reports',
  shortLabel: 'Reports',
  description: 'Beds, applications and the bed list for Excel',
  icon: BarChart3,
};
const SIGN_IN: NavDestination = {
  to: '/login',
  label: 'Sign in',
  shortLabel: 'Sign in',
  description: 'Student, warden and administrator accounts',
  icon: LogIn,
};

const isCurrent = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

const iconButton =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted';
const stripButton =
  'inline-flex min-h-9 items-center gap-2 rounded-sm px-2.5 text-sm font-semibold text-campus-foreground transition-colors hover:bg-campus-raised';

/** A hostel sign on two posts. This portal's own mark, not the university's logo. */
const BrandMark: React.FC = () => (
  <svg viewBox="0 0 40 40" className="size-10 shrink-0" aria-hidden="true">
    <rect width="40" height="40" rx="8" fill="#FECD46" />
    <path fill="#0D0D10" d="M7 8h26v17H7zM11 25h4v8h-4zM25 25h4v8h-4z" />
    <path fill="#FECD46" d="M12 12h3.500v3.200H19V12h3.500v9.200H19v-3h-3.500v3H12z" />
    <path fill="none" stroke="#FECD46" strokeWidth="2" d="m26 13.500 3 3-3 3" />
  </svg>
);

const Brand: React.FC = () => (
  <span className="flex min-w-0 items-center gap-3">
    <BrandMark />
    <span className="min-w-0">
      <span className="block truncate text-xl leading-[1.1] font-extrabold tracking-[-0.02em] [font-stretch:118%]">
        LPU Hostels
      </span>
      <span className="block truncate text-sm leading-tight text-muted-foreground">Lovely Professional University</span>
    </span>
  </span>
);

const DrawerItem: React.FC<{ item: NavDestination; onNavigate: () => void }> = ({ item, onNavigate }) => {
  const active = isCurrent(item.to, useLocation().pathname);
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={cn(
        'flex min-h-12 items-center gap-3 rounded-md px-3 text-lg font-semibold transition-colors',
        active ? 'bg-campus-accent text-accent-ink' : 'hover:bg-muted',
      )}
    >
      <Icon size={20} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, isStudent, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);

  const dashboard = isStudent ? STUDENT_DASHBOARD : user?.role === 'ADMIN' ? ADMIN_DASHBOARD : STAFF_DASHBOARD;
  const destinations = useMemo<NavDestination[]>(() => {
    if (!isAuthenticated) return [HOME, HOSTELS, ROOMS];
    if (!isStudent) return [HOME, dashboard, REPORTS, HOSTELS, ROOMS];
    return [HOME, dashboard, HOSTELS, ROOMS, ROOMMATES, APPLY];
  }, [isAuthenticated, isStudent, dashboard]);

  const bottomBar = !isAuthenticated
    ? [HOME, HOSTELS, ROOMS, SIGN_IN]
    : isStudent
      ? [HOME, HOSTELS, APPLY, dashboard]
      : [HOME, HOSTELS, REPORTS, dashboard];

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

      <section aria-label="Account and tools" className="hidden bg-campus text-campus-foreground min-[1040px]:block">
        <div className="mx-auto flex h-11 max-w-[1280px] items-center justify-between gap-6 px-6">
          <p className="truncate text-sm text-campus-muted">
            {isAuthenticated ? (
              <>
                Signed in as <span className="font-semibold text-campus-foreground">{accountName}</span>
              </>
            ) : (
              'Hostel allotment, roommates, gate passes and room repairs'
            )}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => setCalcOpen(true)} aria-haspopup="dialog" className={stripButton}>
              <Calculator size={16} aria-hidden="true" />
              Fee estimator
            </button>
            <button type="button" onClick={toggleTheme} aria-label={themeLabel} className={stripButton}>
              <ThemeIcon size={16} aria-hidden="true" />
              {isDark ? 'Light' : 'Dark'}
            </button>
            {isAuthenticated && (
              <button type="button" onClick={handleLogout} className={stripButton}>
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            )}
          </div>
        </div>
      </section>

      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-2 px-3 sm:px-6 min-[1040px]:h-[76px]">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            className={cn(iconButton, 'min-[1040px]:hidden')}
          >
            <Menu size={22} aria-hidden="true" />
          </button>

          <Link to="/" className="min-w-0 shrink-0 rounded-md max-sm:shrink">
            <Brand />
          </Link>

          <nav aria-label="Main" className="ml-auto hidden self-stretch min-[1040px]:block">
            <ul className="flex h-full">
              {destinations
                .filter((item) => item.to !== '/')
                .map((item) => {
                  const active = isCurrent(item.to, location.pathname);
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        className={cn(
                          'relative flex h-full items-center px-3.5 text-[1.0625rem] font-semibold whitespace-nowrap transition-colors',
                          'after:absolute after:inset-x-3.5 after:bottom-0 after:h-1.5 after:origin-left after:bg-accent-brand after:transition-transform after:duration-200',
                          active ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100',
                        )}
                      >
                        {item.label}
                      </NavLink>
                    </li>
                  );
                })}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1.5 min-[1040px]:ml-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-haspopup="dialog"
              aria-label="Search the portal"
              title="Search the portal (Ctrl K)"
              className={iconButton}
            >
              <Search size={21} aria-hidden="true" />
            </button>
            {isAuthenticated && <NotificationCenter />}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              className={cn(iconButton, 'max-sm:hidden min-[1040px]:hidden')}
            >
              <ThemeIcon size={20} aria-hidden="true" />
            </button>
            {!isAuthenticated && !isAuthPage && (
              <Link
                to="/login"
                className={buttonClass('accent', 'sm', 'hover:border-foreground hover:bg-foreground hover:text-background max-sm:hidden')}
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="flex min-w-0 flex-1 flex-col">{children}</div>

      <Dialog isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} label="Menu" className="dialog-drawer">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between gap-2 border-b border-border pr-2 pl-4">
            <Brand />
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className={iconButton}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
            {destinations.map((item) => (
              <DrawerItem key={item.to} item={item} onNavigate={() => setDrawerOpen(false)} />
            ))}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setCalcOpen(true);
              }}
              className="flex min-h-12 items-center gap-3 rounded-md px-3 text-lg font-semibold hover:bg-muted"
            >
              <Calculator size={20} aria-hidden="true" />
              Fee estimator
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex min-h-12 items-center gap-3 rounded-md px-3 text-left text-lg font-semibold hover:bg-muted"
            >
              <ThemeIcon size={20} aria-hidden="true" />
              {themeLabel}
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
          className="sticky bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] min-[1040px]:hidden"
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
                      'relative flex h-16 flex-col items-center justify-center gap-0.5 text-sm',
                      active
                        ? 'font-bold text-foreground before:absolute before:inset-x-4 before:top-0 before:h-1 before:bg-accent-brand'
                        : 'font-medium text-muted-foreground',
                    )}
                  >
                    <Icon size={21} aria-hidden="true" />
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
