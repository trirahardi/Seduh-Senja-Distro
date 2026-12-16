import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Armchair,
  ClipboardList,
  LogIn,
  Menu,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useAuth } from '../../contexts/AuthContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { getDefaultRouteForRole, getRoleLabel } from '../../utils/format';
import {
  clearStoredTableSession,
  readStoredTableSession,
  TABLE_SESSION_EVENT,
} from '../../utils/tableSession';
import ConfigNoticeBanner from '../ui/ConfigNoticeBanner';

export default function GuestLayout({
  children,
  mode = 'public',
  tableNumber = null,
  bottomReserve = false,
}) {
  const { user, role, isActive } = useAuth();
  const hasActiveStaffSession = Boolean(user && role && isActive);
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [storedSession, setStoredSession] = useState(() => readStoredTableSession());
  const mobileToggleRef = useRef(null);

  const isTableMode = mode === 'table';

  useEffect(() => {
    setMobileMenuOpen(false);
    setStoredSession(readStoredTableSession());
  }, [location.pathname, location.search]);

  useEffect(() => {
    const syncSession = () => setStoredSession(readStoredTableSession());
    window.addEventListener(TABLE_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(TABLE_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  // Validasi diam-diam sesi meja tersimpan di mode publik agar banner/tab tidak tertinggal setelah meja ditutup pelayan.
  useEffect(() => {
    if (isTableMode || !storedSession?.session_token || !isSupabaseConfigured) return undefined;
    let cancelled = false;

    supabase
      .rpc('get_session_orders', { p_session_token: storedSession.session_token })
      .then(({ data, error }) => {
        if (cancelled || error) return;
        if (!data?.sesi || data.sesi.status !== 'aktif') {
          clearStoredTableSession();
          setStoredSession(null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isTableMode, storedSession?.session_token]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const activeTableLabel = tableNumber || storedSession?.nomor_meja || null;
  const hasActiveTable = Boolean(activeTableLabel && (storedSession?.session_token || tableNumber));

  const navLinkClass = ({ isActive }) =>
    `inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-[#F3EDE2] text-[#2C1E1A]'
        : 'text-[#6B5B53] hover:bg-[#F3EDE2]/70 hover:text-[#2C1E1A]'
    }`;

  const anchorLinkClass =
    'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-[#6B5B53] transition-colors hover:bg-[#F3EDE2]/70 hover:text-[#2C1E1A]';

  function handleSectionClick(sectionId) {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }

  if (isTableMode) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#FAF7F2] text-[#2C1E1A]">
        <a href="#main-content" className="skip-link">
          Langsung ke konten utama
        </a>

        <ConfigNoticeBanner />

        <header className="sticky top-0 z-30 border-b border-[#E8E1D5] bg-[#FAF7F2]/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                to={hasActiveTable ? '/pesan' : '/'}
                className="inline-flex min-h-[44px] items-center truncate font-display text-lg font-bold tracking-tight text-[#2C1E1A] sm:text-xl"
              >
                {BRAND.name}
              </Link>
              {activeTableLabel && (
                <span className="hidden items-center gap-1 rounded-full border border-[#B7DFC2] bg-[#E6F4EA] px-2.5 py-1 text-xs font-semibold text-[#1E5631] sm:inline-flex">
                  <Armchair className="h-3.5 w-3.5" aria-hidden="true" />
                  Meja {activeTableLabel}
                </span>
              )}
            </div>

            <nav aria-label="Navigasi pesanan meja" className="flex items-center gap-1.5">
              {hasActiveTable ? (
                <>
                  <NavLink to="/pesan" className={navLinkClass}>
                    <UtensilsCrossed className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Menu</span>
                  </NavLink>
                  <NavLink to="/status" className={navLinkClass}>
                    <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Status</span>
                  </NavLink>
                </>
              ) : (
                <Link
                  to="/"
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] transition-colors hover:bg-[#F3EDE2]"
                >
                  Ke Beranda
                </Link>
              )}
            </nav>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className={`flex-1 ${bottomReserve ? 'pb-28 md:pb-0' : ''}`}
        >
          {children}
        </main>

        <footer className="border-t border-[#E8E1D5] bg-[#F3EDE2]/60 px-4 py-4 text-center text-xs text-[#6B5B53]">
          &copy; {new Date().getFullYear()} {BRAND.name} &bull; Layanan Pemesanan Meja Digital
        </footer>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF7F2] text-[#2C1E1A]">
      <a href="#main-content" className="skip-link">
        Langsung ke konten utama
      </a>

      <ConfigNoticeBanner />

      <header className="sticky top-0 z-30 border-b border-[#E8E1D5] bg-[#FAF7F2]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center font-display text-lg font-bold tracking-tight text-[#2C1E1A] sm:text-xl"
          >
            {BRAND.name}
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Beranda
            </NavLink>
            <Link
              to="/#menu"
              onClick={() => handleSectionClick('menu')}
              className={anchorLinkClass}
            >
              Menu
            </Link>
            <Link
              to="/#kunjungan"
              onClick={() => handleSectionClick('kunjungan')}
              className={anchorLinkClass}
            >
              Lokasi
            </Link>
            {storedSession && (
              <>
                <NavLink to="/pesan" className={navLinkClass}>
                  <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                  Meja {storedSession.nomor_meja}
                </NavLink>
                <NavLink to="/status" className={navLinkClass}>
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  Status Pesanan
                </NavLink>
              </>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {hasActiveStaffSession ? (
              <Link
                to={getDefaultRouteForRole(role)}
                className="hidden min-h-[44px] items-center rounded-xl bg-[#B85C38] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#9A4929] md:inline-flex"
              >
                Panel {getRoleLabel(role)}
              </Link>
            ) : (
              <Link
                to="/login"
                className="hidden min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] transition-colors hover:bg-[#F3EDE2] md:inline-flex"
              >
                <LogIn className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
                Masuk Staf
              </Link>
            )}

            <button
              ref={mobileToggleRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="guest-mobile-nav"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E8E1D5] bg-white px-3 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2] md:hidden"
            >
              {mobileMenuOpen ? (
                <>
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Tutup</span>
                </>
              ) : (
                <>
                  <Menu className="h-4 w-4" aria-hidden="true" />
                  <span>Menu</span>
                </>
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="guest-mobile-nav"
            aria-label="Navigasi seluler"
            className="border-t border-[#E8E1D5] bg-white px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass}>
                Beranda
              </NavLink>
              <Link
                to="/#menu"
                onClick={() => handleSectionClick('menu')}
                className={anchorLinkClass}
              >
                Daftar Menu
              </Link>
              <Link
                to="/#kunjungan"
                onClick={() => handleSectionClick('kunjungan')}
                className={anchorLinkClass}
              >
                Jam Buka &amp; Lokasi
              </Link>
              {storedSession && (
                <>
                  <NavLink to="/pesan" className={navLinkClass}>
                    Pesan Menu (Meja {storedSession.nomor_meja})
                  </NavLink>
                  <NavLink to="/status" className={navLinkClass}>
                    Status Pesanan Saya
                  </NavLink>
                </>
              )}
            </div>

            <div className="mt-3 border-t border-[#E8E1D5] pt-3">
              {hasActiveStaffSession ? (
                <Link
                  to={getDefaultRouteForRole(role)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#B85C38] px-4 text-sm font-semibold text-white"
                >
                  Buka Panel {getRoleLabel(role)}
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-4 text-sm font-semibold text-[#2C1E1A]"
                >
                  <LogIn className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
                  Masuk Staf Operasional
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-1 ${bottomReserve ? 'pb-28 md:pb-0' : ''}`}
      >
        {children}
      </main>

      <footer className="border-t border-[#E8E1D5] bg-[#F3EDE2]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-9 sm:px-6 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-lg font-bold text-[#2C1E1A]">{BRAND.name}</p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#6B5B53]">
              {BRAND.tagline}
            </p>
          </div>

          <div className="md:col-span-4">
            <h2 className="text-sm font-bold text-[#2C1E1A]">Jam Buka &amp; Lokasi</h2>
            <p className="mt-2 text-sm text-[#6B5B53]">{BRAND.openingHours}</p>
            <p className="mt-1 text-sm text-[#6B5B53]">{BRAND.address}</p>
            <p className="mt-1 text-sm text-[#6B5B53]">Telepon: {BRAND.phone}</p>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-sm font-bold text-[#2C1E1A]">Navigasi</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              <li>
                <Link
                  to="/#menu"
                  onClick={() => handleSectionClick('menu')}
                  className="inline-flex py-1 font-medium text-[#6B5B53] hover:text-[#2C1E1A]"
                >
                  Daftar Menu
                </Link>
              </li>
              <li>
                <Link
                  to="/#kunjungan"
                  onClick={() => handleSectionClick('kunjungan')}
                  className="inline-flex py-1 font-medium text-[#6B5B53] hover:text-[#2C1E1A]"
                >
                  Informasi Kunjungan
                </Link>
              </li>
              {storedSession && (
                <li>
                  <Link
                    to="/status"
                    className="inline-flex py-1 font-medium text-[#6B5B53] hover:text-[#2C1E1A]"
                  >
                    Status Pesanan (Meja {storedSession.nomor_meja})
                  </Link>
                </li>
              )}
              <li>
                <Link
                  to={hasActiveStaffSession ? getDefaultRouteForRole(role) : '/login'}
                  className="inline-flex py-1 font-medium text-[#6B5B53] hover:text-[#2C1E1A]"
                >
                  {hasActiveStaffSession ? `Panel ${getRoleLabel(role)}` : 'Portal Staf'}
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#E8E1D5] px-4 py-4 text-center text-xs text-[#6B5B53]">
          &copy; {new Date().getFullYear()} {BRAND.name}. Hak cipta dilindungi.
        </div>
      </footer>
    </div>
  );
}
