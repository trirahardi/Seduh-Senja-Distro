import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BellRing,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getRoleLabel, translateSupabaseError } from '../../utils/format';
import ConfigNoticeBanner from '../ui/ConfigNoticeBanner';
import StatusBadge from '../ui/StatusBadge';

function getNavGroupsForRole(role) {
  if (role === 'admin') {
    return [
      {
        label: 'Operasional Harian',
        items: [
          { to: '/admin', label: 'Ringkasan', icon: LayoutDashboard, end: true },
          { to: '/kasir', label: 'Kasir Pembayaran', icon: CreditCard },
          { to: '/dapur', label: 'Papan Dapur', icon: ChefHat },
          { to: '/pelayan', label: 'Pelayan & Meja', icon: BellRing },
        ],
      },
      {
        label: 'Manajemen & Laporan',
        items: [
          { to: '/admin/menus', label: 'Menu & Kategori', icon: UtensilsCrossed },
          { to: '/admin/tables', label: 'Meja & QR Code', icon: QrCode },
          { to: '/admin/staff', label: 'Akun Staf', icon: Users },
          { to: '/admin/reports', label: 'Laporan Penjualan', icon: BarChart3 },
        ],
      },
    ];
  }

  if (role === 'kasir') {
    return [
      {
        label: 'Operasional Kasir',
        items: [{ to: '/kasir', label: 'Kasir Pembayaran', icon: CreditCard }],
      },
    ];
  }

  if (role === 'dapur') {
    return [
      {
        label: 'Operasional Dapur',
        items: [{ to: '/dapur', label: 'Papan Dapur', icon: ChefHat }],
      },
    ];
  }

  return [
    {
      label: 'Operasional Pelayan',
      items: [{ to: '/pelayan', label: 'Antar & Sesi Meja', icon: BellRing }],
    },
  ];
}

export default function StaffLayout({ title, subtitle, actions, children }) {
  const { profile, user, role, signOut } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mobileTriggerRef = useRef(null);

  const navGroups = useMemo(() => getNavGroupsForRole(role), [role]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        mobileTriggerRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  async function handleSignOut() {
    try {
      await signOut();
      showToast('Sesi staf telah diakhiri.', 'info');
      navigate('/login');
    } catch (error) {
      showToast(translateSupabaseError(error, 'Gagal keluar dari akun.'), 'error');
    }
  }

  function renderNavItems(isCollapsed) {
    return (
      <div className="space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            {!isCollapsed && (
              <p className="px-3 text-xs font-semibold text-[#6B5B53]">{group.label}</p>
            )}
            <ul className="mt-2 space-y-1">
              {group.items.map((item) => {
                const IconComponent = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={isCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `relative flex min-h-[44px] items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors ${
                          isCollapsed ? 'justify-center px-2' : ''
                        } ${
                          isActive
                            ? 'border-[#E8E1D5] bg-white font-semibold text-[#2C1E1A] shadow-sm'
                            : 'border-transparent font-medium text-[#6B5B53] hover:bg-white/60 hover:text-[#2C1E1A]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#B85C38]"
                            />
                          )}
                          <IconComponent
                            className={`h-5 w-5 shrink-0 ${
                              isActive ? 'text-[#B85C38]' : 'text-[#6B5B53]'
                            }`}
                            aria-hidden="true"
                          />
                          {isCollapsed ? (
                            <span className="sr-only">{item.label}</span>
                          ) : (
                            <span className="truncate">{item.label}</span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  const staffName = profile?.nama || user?.email?.split('@')[0] || 'Staf';

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF7F2] text-[#2C1E1A]">
      <a href="#staff-main-content" className="skip-link">
        Langsung ke konten kerja
      </a>

      <ConfigNoticeBanner />

      <div className="flex flex-1">
        <aside
          aria-label="Navigasi operasional staf"
          className={`hidden shrink-0 flex-col border-r border-[#E8E1D5] bg-[#F3EDE2] transition-[width] duration-150 lg:flex ${
            collapsed ? 'w-20' : 'w-64'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E8E1D5] px-4 py-4">
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate font-display text-base font-bold text-[#2C1E1A]">
                  {BRAND.shortName}
                </p>
                <p className="truncate text-xs text-[#6B5B53]">Panel {getRoleLabel(role)}</p>
              </div>
            )}
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Perluas sidebar navigasi' : 'Ringkas sidebar navigasi'}
              onClick={() => setCollapsed((prev) => !prev)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E8E1D5] bg-white text-[#2C1E1A] hover:bg-[#FAF7F2]"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4">{renderNavItems(collapsed)}</nav>

          <div className="border-t border-[#E8E1D5] p-3">
            {!collapsed && (
              <div className="mb-2 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-bold text-[#2C1E1A]">{staffName}</p>
                  <StatusBadge label={getRoleLabel(role)} tone="neutral" />
                </div>
                <p className="mt-1 truncate text-xs text-[#6B5B53]">
                  {profile?.email || user?.email}
                </p>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                title={collapsed ? 'Keluar' : undefined}
                onClick={handleSignOut}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] ${
                  collapsed ? 'justify-center px-2' : ''
                }`}
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                {collapsed ? <span className="sr-only">Keluar</span> : <span>Keluar</span>}
              </button>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[#E8E1D5] bg-[#FAF7F2] px-4 py-3 lg:hidden">
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold text-[#2C1E1A]">
                {BRAND.shortName}
              </p>
              <p className="truncate text-xs text-[#6B5B53]">
                {staffName} &bull; {getRoleLabel(role)}
              </p>
            </div>
            <button
              ref={mobileTriggerRef}
              type="button"
              aria-expanded={drawerOpen}
              aria-controls="staff-mobile-drawer"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-3.5 text-sm font-semibold text-[#2C1E1A]"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              Navigasi
            </button>
          </header>

          {drawerOpen && (
            <div
              className="fixed inset-0 z-50 flex bg-[#2C1E1A]/50 lg:hidden"
              role="presentation"
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  setDrawerOpen(false);
                  mobileTriggerRef.current?.focus();
                }
              }}
            >
              <div
                id="staff-mobile-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Navigasi staf"
                className="flex h-full w-72 max-w-[85vw] flex-col border-r border-[#E8E1D5] bg-[#F3EDE2]"
              >
                <div className="flex items-center justify-between border-b border-[#E8E1D5] px-4 py-4">
                  <div>
                    <p className="font-display text-base font-bold text-[#2C1E1A]">
                      {BRAND.shortName}
                    </p>
                    <p className="text-xs text-[#6B5B53]">Panel {getRoleLabel(role)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      mobileTriggerRef.current?.focus();
                    }}
                    aria-label="Tutup navigasi"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8E1D5] bg-white text-[#2C1E1A]"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <nav className="flex-1 overflow-y-auto px-3 py-4">{renderNavItems(false)}</nav>
                <div className="border-t border-[#E8E1D5] p-3">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Keluar
                  </button>
                </div>
              </div>
            </div>
          )}

          <main id="staff-main-content" tabIndex={-1} className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-6xl">
              <div className="mb-6 flex flex-col gap-3 border-b border-[#E8E1D5] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#2C1E1A]">{title}</h1>
                  {subtitle && <p className="mt-1 text-sm text-[#6B5B53]">{subtitle}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
              </div>
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
