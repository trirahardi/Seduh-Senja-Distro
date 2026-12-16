import { Link, Navigate, useLocation } from 'react-router-dom';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getDefaultRouteForRole, getRoleLabel } from '../utils/format';

export default function ProtectedRoute({ children, allowedRoles = [] }) {
  const { user, profile, role, isActive, loading, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Memeriksa sesi staf"
        className="flex min-h-[60dvh] items-center justify-center bg-[#FAF7F2] px-4"
      >
        <div className="w-full max-w-sm rounded-2xl border border-[#E8E1D5] bg-white p-6 text-center">
          <div className="mx-auto h-5 w-40 animate-pulse rounded bg-[#F3EDE2]" />
          <p className="mt-3 text-sm text-[#6B5B53]">Memeriksa akun dan hak akses staf...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!profile || !isActive) {
    return (
      <main className="flex min-h-[80dvh] items-center justify-center bg-[#FAF7F2] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E1D5] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#2C1E1A]">Akun Staf Belum Aktif</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6B5B53]">
            Akun Anda ({profile?.email || user?.email}) saat ini berstatus nonaktif atau sedang
            menunggu persetujuan dan penetapan peran oleh Admin bistro.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B85C38] px-5 text-sm font-semibold text-white hover:bg-[#9A4929]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Keluar
            </button>
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E8E1D5] bg-white px-5 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
            >
              Ke Beranda
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    const homeForRole = getDefaultRouteForRole(role);
    return (
      <main className="flex min-h-[80dvh] items-center justify-center bg-[#FAF7F2] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E8E1D5] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#2C1E1A]">Halaman Bukan untuk Peran Anda</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6B5B53]">
            Akun Anda terdaftar sebagai <strong>{getRoleLabel(role)}</strong>. Halaman ini hanya
            tersedia untuk peran {allowedRoles.map(getRoleLabel).join(' atau ')}.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              to={homeForRole}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#B85C38] px-5 text-sm font-semibold text-white hover:bg-[#9A4929]"
            >
              Buka Dashboard {getRoleLabel(role)}
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E8E1D5] bg-white px-5 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
            >
              Beranda
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return children;
}
