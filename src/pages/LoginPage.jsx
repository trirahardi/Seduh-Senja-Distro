import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Clock, Eye, EyeOff } from 'lucide-react';
import { BRAND } from '../config/brand';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  getDefaultRouteForRole,
  getRoleLabel,
  translateSupabaseError,
} from '../utils/format';
import ImageWithFallback from '../components/ui/ImageWithFallback';
import ConfigNoticeBanner from '../components/ui/ConfigNoticeBanner';
import GoogleAuthButton from '../components/ui/GoogleAuthButton';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@gmail.com', password: 'admin123' },
  { role: 'Kasir', email: 'kasir@gmail.com', password: 'kasir123' },
  { role: 'Dapur', email: 'dapur@gmail.com', password: 'dapur123' },
  { role: 'Pelayan', email: 'pelayan@gmail.com', password: 'pelayan123' },
];

export default function LoginPage() {
  const { user, role, isActive, loading: authLoading, signIn, signInWithGoogle, signOut } =
    useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [authNotice, setAuthNotice] = useState(() => location.state?.authNotice || null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    document.title = `Masuk Staf | ${BRAND.name}`;
  }, []);

  useEffect(() => {
    if (location.state?.authNotice) {
      setAuthNotice(location.state.authNotice);
    }
  }, [location.state]);

  if (!authLoading && user && isActive && role) {
    return <Navigate to={getDefaultRouteForRole(role)} replace />;
  }

  function validate() {
    const errors = {};
    if (!email.trim()) {
      errors.email = 'Alamat email staf wajib diisi.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Format alamat email belum valid.';
    }
    if (!password) {
      errors.password = 'Kata sandi wajib diisi.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setAuthNotice(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const result = await signIn({ email, password });
      const loadedProfile = result?.profile;

      if (!loadedProfile || loadedProfile.is_fallback) {
        await signOut().catch(() => {});
        setFormError('Profil akun staf belum berhasil diverifikasi. Silakan coba lagi.');
        return;
      }

      if (loadedProfile.is_active !== true) {
        await signOut().catch(() => {});
        setFormError(
          'Akun staf Anda belum aktif atau sedang menunggu persetujuan dan penetapan peran oleh Admin bistro.'
        );
        return;
      }

      const targetRole = loadedProfile.role;
      if (!targetRole) {
        await signOut().catch(() => {});
        setFormError('Peran operasional akun Anda belum ditetapkan oleh Admin.');
        return;
      }

      showToast(`Berhasil masuk sebagai ${getRoleLabel(targetRole)}.`, 'success');
      navigate(getDefaultRouteForRole(targetRole), { replace: true });
    } catch (error) {
      setFormError(translateSupabaseError(error, 'Gagal masuk. Periksa kembali akun staf Anda.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setFormError('');
    setAuthNotice(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      const message = translateSupabaseError(
        error,
        'Gagal menghubungkan ke akun Google. Silakan coba lagi.'
      );
      setFormError(message);
      showToast(message, 'error');
      setGoogleLoading(false);
    }
  }

  function handleFillDemoAccount(account) {
    setEmail(account.email);
    setPassword(account.password);
    setFieldErrors({});
    setFormError('');
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF7F2] text-[#2C1E1A]">
      <ConfigNoticeBanner />

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-2">
        <div className="relative hidden overflow-hidden border-r border-[#E8E1D5] lg:block">
          <ImageWithFallback
            src={BRAND.authImage}
            alt={BRAND.authImageAlt}
            priority
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#2C1E1A]/90 via-[#2C1E1A]/60 to-transparent p-10 text-white">
            <p className="font-display text-3xl font-bold">{BRAND.name}</p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#FAF7F2]">
              Portal operasional khusus staf Admin, Kasir, Dapur, dan Pelayan. Pelanggan dapat
              langsung memesan tanpa login lewat QR Code meja.
            </p>
            <p className="mt-4 text-xs font-medium text-[#F3EDE2]">{BRAND.openingHours}</p>
          </div>
        </div>

        <main className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
          <div className="mx-auto w-full max-w-md">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#9A4929] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali ke Beranda
            </Link>

            <div className="mt-4 rounded-2xl border border-[#E8E1D5] bg-white p-6 shadow-sm sm:p-8">
              <p className="font-display text-lg font-bold text-[#2C1E1A] lg:hidden">
                {BRAND.name}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#2C1E1A] sm:text-3xl">
                Masuk Staf Operasional
              </h1>
              <p className="mt-2 text-sm text-[#6B5B53]">
                Masuk dengan akun Admin, Kasir, Dapur, atau Pelayan. Sistem akan mengarahkan Anda
                otomatis sesuai peran.
              </p>

              {authNotice?.message && !formError && (
                <div
                  role="status"
                  className={`mt-5 flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
                    authNotice.tone === 'error'
                      ? 'border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]'
                      : 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  {authNotice.tone === 'error' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{authNotice.message}</span>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3.5 text-sm text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold text-[#2C1E1A]">
                    Email Staf
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: '' }));
                      }
                    }}
                    placeholder="staf@email.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                    className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#2C1E1A] placeholder:text-[#6B5B53]/70 ${
                      fieldErrors.email ? 'border-[#991B1B]' : 'border-[#E8E1D5]'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p id="login-email-error" role="alert" className="mt-1.5 text-xs font-medium text-[#991B1B]">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-semibold text-[#2C1E1A]"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: '' }));
                        }
                      }}
                      placeholder="Masukkan kata sandi"
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                      className={`min-h-[44px] w-full rounded-lg border bg-white py-2.5 pr-12 pl-3.5 text-sm text-[#2C1E1A] placeholder:text-[#6B5B53]/70 ${
                        fieldErrors.password ? 'border-[#991B1B]' : 'border-[#E8E1D5]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-lg text-[#6B5B53] hover:bg-[#F3EDE2] hover:text-[#2C1E1A]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p
                      id="login-password-error"
                      role="alert"
                      className="mt-1.5 text-xs font-medium text-[#991B1B]"
                    >
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="mt-2 min-h-[44px] w-full rounded-xl bg-[#B85C38] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A4929] disabled:opacity-60"
                >
                  {submitting ? 'Memproses...' : 'Masuk Staf'}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3" role="separator" aria-label="atau">
                <div className="h-px flex-1 bg-[#E8E1D5]" />
                <span className="text-xs font-medium text-[#6B5B53]">atau</span>
                <div className="h-px flex-1 bg-[#E8E1D5]" />
              </div>

              <GoogleAuthButton
                loading={googleLoading}
                disabled={submitting}
                onClick={handleGoogleLogin}
              />
              <p className="mt-2 text-center text-[11px] leading-relaxed text-[#6B5B53]">
                Akun Google baru otomatis berstatus menunggu persetujuan dan penetapan peran oleh
                Admin sebelum dapat mengakses sistem.
              </p>

              <div className="mt-5 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] p-3.5">
                <p className="text-xs font-bold text-[#2C1E1A]">
                  Akun Demo Staf (Klik untuk Isi Otomatis)
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.role}
                      type="button"
                      disabled={submitting || googleLoading}
                      onClick={() => handleFillDemoAccount(acc)}
                      className="flex min-h-[44px] flex-col items-start justify-center rounded-lg border border-[#E8E1D5] bg-white px-3 py-1.5 text-left transition-colors hover:bg-[#F3EDE2] disabled:opacity-60"
                    >
                      <span className="text-xs font-bold text-[#9A4929]">{acc.role}</span>
                      <span className="max-w-full truncate text-[11px] text-[#6B5B53]">
                        {acc.email}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <p className="mt-4 rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B5B53]">
                Pelanggan tidak perlu masuk. Pemesanan menu dilakukan langsung dengan memindai QR
                Code yang tertera di meja Anda.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
