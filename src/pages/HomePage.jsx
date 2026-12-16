import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Clock,
  Mail,
  MapPin,
  Phone,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../lib/supabase';
import { formatRupiah, translateSupabaseError } from '../utils/format';
import { readStoredTableSession, TABLE_SESSION_EVENT } from '../utils/tableSession';
import GuestLayout from '../components/layout/GuestLayout';
import ImageWithFallback from '../components/ui/ImageWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import { MenuCardSkeletonGrid } from '../components/ui/Skeleton';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';

export default function HomePage() {
  const location = useLocation();
  const [categories, setCategories] = useState([]);
  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [storedSession, setStoredSession] = useState(() => readStoredTableSession());

  useEffect(() => {
    document.title = `${BRAND.name} | Hidangan Nusantara & Kopi Pilihan`;
    setStoredSession(readStoredTableSession());
  }, []);

  useEffect(() => {
    const syncSession = () => setStoredSession(readStoredTableSession());
    window.addEventListener(TABLE_SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(TABLE_SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.replace(/^#/, '');
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError('');

    if (!isSupabaseConfigured) {
      setError(SUPABASE_CONFIG_ERROR);
      setLoading(false);
      return;
    }

    try {
      const [catRes, menuRes] = await Promise.all([
        supabase
          .from('kategori')
          .select('id, nama_kategori')
          .eq('is_active', true)
          .order('id', { ascending: true }),
        supabase
          .from('menu')
          .select('id, kategori_id, nama, harga, deskripsi, foto, status_tersedia, kategori(nama_kategori)')
          .eq('is_active', true)
          .order('kategori_id', { ascending: true })
          .order('nama', { ascending: true }),
      ]);

      if (catRes.error) throw catRes.error;
      if (menuRes.error) throw menuRes.error;

      setCategories(catRes.data || []);
      setMenus(
        (menuRes.data || []).map((row) => ({
          ...row,
          harga: Number(row.harga),
          nama_kategori: row.kategori?.nama_kategori || 'Menu',
        }))
      );
    } catch (err) {
      setError(translateSupabaseError(err, 'Gagal memuat daftar menu dari database.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menus.filter((item) => {
      const catMatch =
        selectedCategory === 'all' || String(item.kategori_id) === String(selectedCategory);
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.nama.toLowerCase().includes(q) ||
        (item.deskripsi || '').toLowerCase().includes(q) ||
        item.nama_kategori.toLowerCase().includes(q)
      );
    });
  }, [menus, selectedCategory, searchQuery]);

  return (
    <GuestLayout mode="public">
      {storedSession && (
        <div className="border-b border-[#B7DFC2] bg-[#E6F4EA] px-4 py-3 text-sm text-[#1E5631]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="font-medium">
              Sesi meja Anda sedang aktif pada <strong>Meja {storedSession.nomor_meja}</strong>.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/pesan"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#1E5631] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#164225]"
              >
                Lanjut Pesan (Meja {storedSession.nomor_meja})
              </Link>
              <Link
                to="/status"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[#1E5631]/30 bg-white px-4 text-xs font-semibold text-[#1E5631] transition-colors hover:bg-[#FAF7F2]"
              >
                Pantau Status Pesanan
              </Link>
            </div>
          </div>
        </div>
      )}

      <section className="border-b border-[#E8E1D5]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-bold tracking-widest text-[#9A4929] uppercase">
              {BRAND.name}
            </p>
            <h1 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] font-bold leading-[1.15] tracking-tight text-[#2C1E1A]">
              Hidangan Nusantara Hangat &amp; Seduhan Kopi Pilihan
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#6B5B53]">
              {BRAND.tagline} Disiapkan segar setiap hari dengan racikan rempah khas dan biji kopi
              pilihan dalam suasana ruang makan yang tenang dan bersahabat.
            </p>

            <div className="mt-5 space-y-2 text-sm font-medium text-[#2C1E1A]">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-[#9A4929]" aria-hidden="true" />
                <span>{BRAND.openingHours}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#9A4929]" aria-hidden="true" />
                <span>{BRAND.address}</span>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <a
                href="#menu"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#B85C38] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#9A4929]"
              >
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                Lihat Daftar Menu
              </a>
              <a
                href="#kunjungan"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#2C1E1A]/20 bg-white px-6 py-3 text-sm font-semibold text-[#2C1E1A] transition-colors hover:bg-[#F3EDE2]"
              >
                <MapPin className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
                Jam Buka &amp; Lokasi
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#E8E1D5] bg-white shadow-sm">
              <ImageWithFallback
                src={BRAND.heroImage}
                alt={BRAND.heroImageAlt}
                width={1200}
                height={900}
                priority
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section
        id="menu"
        className="scroll-mt-24 mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16"
      >
        <div className="flex flex-col gap-4 border-b border-[#E8E1D5] pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#2C1E1A] sm:text-3xl">
              Daftar Menu
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[#6B5B53]">
              Jelajahi pilihan makanan utama, kudapan, serta seduhan kopi dan minuman segar kami.
              Pemesanan dine-in dilakukan langsung melalui QR Code yang tersedia di setiap meja.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <label htmlFor="home-menu-search" className="sr-only">
              Cari hidangan atau minuman
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5B53]"
              aria-hidden="true"
            />
            <input
              id="home-menu-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari menu..."
              className="min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white py-2 pr-11 pl-10 text-sm text-[#2C1E1A]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-[#6B5B53] hover:text-[#2C1E1A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter kategori menu"
          className="mt-5 flex gap-2 overflow-x-auto pb-2"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[44px] shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
              selectedCategory === 'all'
                ? 'border-[#B85C38] bg-[#B85C38] text-white'
                : 'border-[#E8E1D5] bg-white text-[#2C1E1A] hover:bg-[#F3EDE2]'
            }`}
          >
            Semua Menu
          </button>
          {categories.map((cat) => {
            const active = String(selectedCategory) === String(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(String(cat.id))}
                className={`min-h-[44px] shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-[#B85C38] bg-[#B85C38] text-white'
                    : 'border-[#E8E1D5] bg-white text-[#2C1E1A] hover:bg-[#F3EDE2]'
                }`}
              >
                {cat.nama_kategori}
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {loading && <MenuCardSkeletonGrid count={6} />}

          {!loading && error && (
            <ErrorState
              title="Daftar menu belum dapat dimuat"
              message={error}
              onRetry={loadCatalog}
            />
          )}

          {!loading && !error && filteredMenus.length === 0 && (
            <EmptyState
              icon={UtensilsCrossed}
              title="Menu tidak ditemukan"
              description={
                searchQuery || selectedCategory !== 'all'
                  ? 'Coba ubah kata kunci pencarian atau pilih kategori lain.'
                  : 'Daftar menu sedang diperbarui oleh tim dapur kami.'
              }
              actionLabel={searchQuery || selectedCategory !== 'all' ? 'Tampilkan Semua Menu' : 'Muat Ulang'}
              onAction={() => {
                if (searchQuery || selectedCategory !== 'all') {
                  setSearchQuery('');
                  setSelectedCategory('all');
                } else {
                  loadCatalog();
                }
              }}
            />
          )}

          {!loading && !error && filteredMenus.length > 0 && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredMenus.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E8E1D5] bg-white shadow-sm"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3EDE2]">
                    <ImageWithFallback
                      src={item.foto || BRAND.fallbackMenuImage}
                      alt={item.nama}
                      className={`h-full w-full object-cover ${
                        item.status_tersedia ? '' : 'opacity-60 grayscale'
                      }`}
                    />
                    {!item.status_tersedia && (
                      <div className="absolute right-3 top-3">
                        <StatusBadge label="Habis" tone="danger" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#9A4929]">
                            {item.nama_kategori}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-[#2C1E1A]">
                            {item.nama}
                          </h3>
                        </div>
                        <p className="shrink-0 text-base font-bold text-[#2C1E1A] tabular-nums">
                          {formatRupiah(item.harga)}
                        </p>
                      </div>

                      {item.deskripsi && (
                        <p className="mt-2.5 text-sm leading-relaxed text-[#6B5B53]">
                          {item.deskripsi}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section
        id="kunjungan"
        className="scroll-mt-24 border-t border-[#E8E1D5] bg-white"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-bold text-[#2C1E1A] sm:text-3xl">
              Kunjungi {BRAND.name}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6B5B53] sm:text-base">
              Nikmati santap siang bersama rekan kerja, kopi sore yang tenang, hingga makan malam
              hangat bersama keluarga di ruang makan kami. Saat berkunjung, seluruh pemesanan
              hidangan dan minuman tersedia praktis melalui QR Code di meja Anda.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E8E1D5] bg-[#F3EDE2] p-6 lg:col-span-6">
            <h3 className="text-base font-bold text-[#2C1E1A]">Informasi Kunjungan</h3>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4929]" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-[#2C1E1A]">Jam Operasional</dt>
                  <dd className="mt-0.5 text-[#6B5B53]">{BRAND.openingHours}</dd>
                  <dd className="mt-0.5 text-xs text-[#6B5B53]">{BRAND.lastOrderNote}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4929]" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-[#2C1E1A]">Alamat</dt>
                  <dd className="mt-0.5 text-[#6B5B53]">{BRAND.address}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4929]" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-[#2C1E1A]">Telepon</dt>
                  <dd className="mt-0.5 text-[#6B5B53] tabular-nums">{BRAND.phone}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4929]" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-[#2C1E1A]">Email</dt>
                  <dd className="mt-0.5 text-[#6B5B53]">{BRAND.email}</dd>
                </div>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </GuestLayout>
  );
}
