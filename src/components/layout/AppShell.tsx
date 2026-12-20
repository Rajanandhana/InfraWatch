import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardCheck,
  CloudRain,
  Compass,
  Cpu,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Settings,
  Shield,
  Users,
  Wrench,
  X,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, ROLE_LABELS } from '../../utils/api.ts';
import { ResilientImage } from '../ui/ResilientImage.tsx';
import type { NotificationItem, UserRole } from '../../types/infrawatch.ts';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/app/dashboard',
    label: 'Command Center',
    shortLabel: 'Overview',
    icon: LayoutDashboard,
    roles: ['super_admin', 'engineer', 'inspector', 'analyst'],
  },
  {
    to: '/app/infrastructure',
    label: 'Infrastructure Registry',
    shortLabel: 'Assets',
    icon: Building2,
    roles: ['super_admin', 'engineer', 'inspector', 'analyst'],
  },
  {
    to: '/app/inspections',
    label: 'Field Inspections',
    shortLabel: 'Inspect',
    icon: ClipboardCheck,
    roles: ['super_admin', 'engineer', 'inspector'],
  },
  {
    to: '/app/risk-engine',
    label: 'AI Risk Engine',
    shortLabel: 'AI Risk',
    icon: Cpu,
    roles: ['super_admin', 'engineer', 'analyst'],
  },
  {
    to: '/app/environment',
    label: 'Weather & Traffic',
    shortLabel: 'Exposure',
    icon: CloudRain,
    roles: ['super_admin', 'engineer', 'analyst'],
  },
  {
    to: '/app/map',
    label: 'GIS Risk Map',
    shortLabel: 'Map',
    icon: MapPin,
    roles: ['super_admin', 'engineer', 'inspector', 'analyst'],
  },
  {
    to: '/app/maintenance',
    label: 'Maintenance Planner',
    shortLabel: 'Repairs',
    icon: Wrench,
    roles: ['super_admin', 'engineer', 'inspector'],
  },
  {
    to: '/app/analytics',
    label: 'Analytics & Reports',
    shortLabel: 'Reports',
    icon: BarChart3,
    roles: ['super_admin', 'engineer', 'analyst'],
  },
  {
    to: '/app/admin',
    label: 'Users & Departments',
    shortLabel: 'Admin',
    icon: Users,
    roles: ['super_admin'],
  },
  {
    to: '/app/settings',
    label: 'Profile & Settings',
    shortLabel: 'Settings',
    icon: Settings,
    roles: ['super_admin', 'engineer', 'inspector', 'analyst'],
  },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const {
    profile,
    actualRole,
    department,
    unreadCount,
    previewRole,
    setPreviewRole,
    refreshProfile,
    signOutUser,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);

  const activeRole = (profile?.role ?? 'inspector') as UserRole;
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(activeRole));

  const mobilePrimaryTabs = [
    visibleNav.find((i) => i.to === '/app/dashboard'),
    visibleNav.find((i) => i.to === '/app/infrastructure'),
    visibleNav.find((i) => i.to === '/app/inspections') ??
      visibleNav.find((i) => i.to === '/app/risk-engine'),
    visibleNav.find((i) => i.to === '/app/map'),
  ].filter((x): x is NavItem => Boolean(x));

  const loadNotifications = async () => {
    setNotifLoading(true);
    try {
      const data = await apiFetch<{ notifications: NotificationItem[] }>(
        '/api/notifications',
      );
      setNotifications(data.notifications);
    } catch {
      // handled silently in drawer
    } finally {
      setNotifLoading(false);
    }
  };

  useEffect(() => {
    if (notifOpen) {
      loadNotifications();
    }
  }, [notifOpen]);

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, readStatus: true } : n)),
    );
    await refreshProfile();
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, readStatus: true })));
    await refreshProfile();
  };

  const handleSignOut = async () => {
    await signOutUser();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#142C45] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#142C45] text-white z-30">
        <div className="h-14 px-5 flex items-center gap-3 border-b border-white/10">
          <Link
            to="/app/dashboard"
            className="flex items-center gap-2.5 text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#21A69A] flex items-center justify-center">
              <Compass className="w-4 h-4 text-white" />
            </span>
            <span className="text-lg font-bold tracking-tight">InfraWatch</span>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to !== '/app/dashboard' &&
                location.pathname.startsWith(item.to));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2675C9] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          {actualRole === 'super_admin' && (
            <div className="space-y-1">
              <label className="text-[11px] text-slate-300 font-medium block">
                Role View (Admin Demo)
              </label>
              <select
                aria-label="Preview Role"
                value={previewRole ?? 'super_admin'}
                onChange={(e) => {
                  const val = e.target.value as UserRole;
                  setPreviewRole(val === 'super_admin' ? null : val);
                }}
                className="w-full bg-[#0E2033] text-white text-xs rounded-lg px-2.5 py-2 border border-white/15 focus:outline-none focus:border-[#21A69A]"
              >
                <option value="super_admin">Super Admin</option>
                <option value="engineer">Infrastructure Engineer</option>
                <option value="inspector">Field Inspector</option>
                <option value="analyst">Data Analyst</option>
              </select>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <Link
              to="/app/settings"
              title="Edit Profile & Settings"
              className="flex items-center gap-3 min-w-0 flex-1 rounded-lg p-1 -m-1 hover:bg-white/10 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-[#2675C9]/40 overflow-hidden flex items-center justify-center text-sm font-semibold shrink-0">
                {profile?.profileImage ? (
                  <ResilientImage
                    src={profile.profileImage}
                    alt={profile.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile?.fullName ?? 'U').slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-white truncate">
                  {profile?.fullName}
                </p>
                <p className="text-xs text-slate-300 truncate">
                  {ROLE_LABELS[activeRole] ?? activeRole}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (52px mobile / 56px desktop) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#142C45] hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base lg:text-lg font-bold text-[#142C45] truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden sm:block text-xs text-slate-500 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 truncate max-w-[220px]">
              {department?.departmentName ?? 'Public Works Directorate'}
            </span>
            <Link
              to="/app/settings"
              title="Profile & Settings"
              aria-label="Profile & Settings"
              className="hidden sm:flex items-center gap-2 min-h-[40px] pl-1.5 pr-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
            >
              <span className="w-7 h-7 rounded-md bg-[#142C45] text-white overflow-hidden flex items-center justify-center text-xs font-semibold shrink-0">
                {profile?.profileImage ? (
                  <ResilientImage
                    src={profile.profileImage}
                    alt={profile.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile?.fullName ?? 'U').slice(0, 2).toUpperCase()
                )}
              </span>
              <span className="text-xs font-semibold text-[#142C45] max-w-[130px] truncate">
                {profile?.fullName}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Notifications"
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#142C45] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 p-4 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Navigation) */}
      <nav
        aria-label="Mobile Primary Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16">
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to !== '/app/dashboard' &&
                location.pathname.startsWith(item.to));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium transition-colors ${
                  active ? 'text-[#2675C9]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium text-slate-500"
          >
            <Activity className="w-5 h-5 mb-0.5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Sheet */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-start">
          <div className="w-80 max-w-[85vw] bg-[#142C45] text-white h-full flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#21A69A] flex items-center justify-center">
                  <Compass className="w-4 h-4 text-white" />
                </span>
                <span className="font-bold text-base">InfraWatch</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-[#2675C9] text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="p-4 border-t border-white/10 space-y-3">
              {actualRole === 'super_admin' && (
                <div>
                  <label className="text-xs text-slate-300 block mb-1">
                    Role View (Admin Demo)
                  </label>
                  <select
                    value={previewRole ?? 'super_admin'}
                    onChange={(e) => {
                      const val = e.target.value as UserRole;
                      setPreviewRole(val === 'super_admin' ? null : val);
                    }}
                    className="w-full bg-[#0E2033] text-white text-sm rounded-lg px-3 min-h-[44px] border border-white/15"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="engineer">Infrastructure Engineer</option>
                    <option value="inspector">Field Inspector</option>
                    <option value="analyst">Data Analyst</option>
                  </select>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <Link
                  to="/app/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-w-0 flex-1 flex items-center gap-2.5"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#2675C9]/40 overflow-hidden flex items-center justify-center text-xs font-semibold shrink-0">
                    {profile?.profileImage ? (
                      <ResilientImage
                        src={profile.profileImage}
                        alt={profile.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (profile?.fullName ?? 'U').slice(0, 2).toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {profile?.fullName}
                    </p>
                    <p className="text-xs text-slate-300 truncate">
                      {ROLE_LABELS[activeRole]}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 min-h-[44px] rounded-lg bg-white/10 text-xs font-medium flex items-center gap-1.5 shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
          <div
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Notification Center Slide-Over */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end">
          <div
            className="flex-1"
            onClick={() => setNotifOpen(false)}
            aria-hidden="true"
          />
          <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2675C9]" />
                <h2 className="font-bold text-base text-[#142C45]">
                  Alerts & Notifications
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-medium text-[#2675C9] hover:underline flex items-center gap-1 px-2 py-1.5"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {notifLoading ? (
                <div className="p-6 text-sm text-slate-500">
                  Loading alerts...
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No infrastructure alerts recorded.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 transition-colors ${
                      n.readStatus ? 'bg-white' : 'bg-[#2675C9]/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#142C45]">
                        {n.title}
                      </p>
                      {!n.readStatus && (
                        <button
                          type="button"
                          onClick={() => markRead(n.id)}
                          className="text-xs text-[#2675C9] font-medium shrink-0 hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {n.message}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-2 tabular-nums">
                      {n.severity.toUpperCase()} ·{' '}
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
