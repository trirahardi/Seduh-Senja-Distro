import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Armchair,
  ClipboardList,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';
import { formatRupiah, translateSupabaseError } from '../utils/format';
import {
  clearStoredTableSession,
  readStoredTableSession,
  saveStoredTableSession,
} from '../utils/tableSession';
import { broadcastOrderSync } from '../utils/realtimeSync';
import GuestLayout from '../components/layout/GuestLayout';
import ImageWithFallback from '../components/ui/ImageWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import { MenuCardSkeletonGrid } from '../components/ui/Skeleton';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';

export default function OrderQrPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const mejaParam = searchParams.get('meja');
  const tokenParam = searchParams.get('token');
  const isAddBatchMode = searchParams.get('mode') === 'tambah';
  const targetPesananId = searchParams.get('pesananId');
  const targetKodePesanan = searchParams.get('kode') || '';

  const [tableSession, setTableSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  const [categories, setCategories] = useState([]);
  const [menus, setMenus] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [guestName, setGuestName] = useState(
    () => window.localStorage.getItem('senja_seduh_guest_name') || ''
  );

  // Setiap item keranjang menyimpan catatan khusus per item.
  const [cartItems, setCartItems] = useState([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    document.title = isAddBatchMode
      ? `Tambah Pesanan | ${BRAND.name}`
      : `Pesan Menu QR | ${BRAND.name}`;
  }, [isAddBatchMode]);

  const initTableSession = useCallback(async () => {
    setSessionLoading(true);
    setSessionError('');

    if (!isSupabaseConfigured) {
      setSessionError(SUPABASE_CONFIG_ERROR);
      setSessionLoading(false);
      return;
    }

    try {
      if (mejaParam && tokenParam) {
        const { data, error } = await supabase.rpc('open_or_join_table_session', {
          p_meja_id: Number(mejaParam),
          p_qr_token: tokenParam,
        });

        if (error) throw error;
        saveStoredTableSession(data);
        setTableSession(data);
        if (data?.is_new) {
          void broadcastOrderSync({ reason: 'table_opened', mejaId: data.meja_id });
        }
        return;
      }

      const stored = readStoredTableSession();
      if (!stored?.session_token) {
        setSessionError(
          'Sesi meja belum terbuka. Silakan pindai QR Code yang tersedia di meja Anda untuk mulai memesan.'
        );
        return;
      }

      const { data: verifyData, error: verifyError } = await supabase.rpc('get_session_orders', {
        p_session_token: stored.session_token,
      });

      if (verifyError) throw verifyError;

      if (!verifyData?.sesi || verifyData.sesi.status !== 'aktif') {
        clearStoredTableSession();
        setSessionError(
          'Sesi meja sebelumnya sudah ditutup oleh pelayan. Pindai ulang QR Code meja untuk membuka sesi baru.'
        );
        return;
      }

      const refreshedSession = {
        sesi_id: verifyData.sesi.id,
        meja_id: verifyData.sesi.meja_id,
        nomor_meja: verifyData.sesi.nomor_meja,
        kapasitas: verifyData.sesi.kapasitas,
        session_token: verifyData.sesi.session_token,
        status: verifyData.sesi.status,
      };
      saveStoredTableSession(refreshedSession);
      setTableSession(refreshedSession);
    } catch (err) {
      setSessionError(
        translateSupabaseError(err, 'QR Code meja tidak valid atau sesi gagal dibuka.')
      );
    } finally {
      setSessionLoading(false);
    }
  }, [mejaParam, tokenParam]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');

    if (!isSupabaseConfigured) {
      setCatalogError(SUPABASE_CONFIG_ERROR);
      setCatalogLoading(false);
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
      setCatalogError(translateSupabaseError(err, 'Gagal memuat daftar menu.'));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    initTableSession();
    loadCatalog();
  }, [initTableSession, loadCatalog]);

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

  const totalItems = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.jumlah, 0),
    [cartItems]
  );

  const totalHarga = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.harga * item.jumlah, 0),
    [cartItems]
  );

  function getQty(menuId) {
    return cartItems.find((item) => item.menu_id === menuId)?.jumlah || 0;
  }

  function handleAddMenu(menu) {
    if (!menu.status_tersedia) return;
    setCartItems((prev) => {
      const existing = prev.find((i) => i.menu_id === menu.id);
      if (existing) {
        return prev.map((i) => (i.menu_id === menu.id ? { ...i, jumlah: i.jumlah + 1 } : i));
      }
      return [
        ...prev,
        {
          menu_id: menu.id,
          nama: menu.nama,
          harga: menu.harga,
          foto: menu.foto,
          jumlah: 1,
          catatan: '',
        },
      ];
    });
  }

  function handleChangeQty(menuId, delta) {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.menu_id === menuId ? { ...item, jumlah: item.jumlah + delta } : item
        )
        .filter((item) => item.jumlah > 0)
    );
  }

  function handleChangeNote(menuId, value) {
    setCartItems((prev) =>
      prev.map((item) => (item.menu_id === menuId ? { ...item, catatan: value } : item))
    );
  }

  function handleRemoveCartItem(menuId) {
    setCartItems((prev) => prev.filter((item) => item.menu_id !== menuId));
  }

  async function handleSubmitOrder(event) {
    event?.preventDefault();
    setSubmitError('');

    if (!tableSession?.session_token) {
      setSubmitError('Sesi meja belum aktif. Pindai ulang QR Code di meja Anda.');
      return;
    }

    if (cartItems.length === 0) {
      setSubmitError('Pilih minimal satu menu terlebih dahulu.');
      return;
    }

    const payloadItems = cartItems.map((item) => ({
      menu_id: item.menu_id,
      jumlah: item.jumlah,
      catatan: item.catatan.trim() || null,
    }));

    setSubmitting(true);
    try {
      if (isAddBatchMode && targetPesananId) {
        const { data, error } = await supabase.rpc('add_batch_order', {
          p_pesanan_id: Number(targetPesananId),
          p_session_token: tableSession.session_token,
          p_items: payloadItems,
        });

        if (error) throw error;

        void broadcastOrderSync({
          reason: 'batch_added',
          mejaId: tableSession.meja_id,
          pesananId: Number(targetPesananId),
        });

        setCartItems([]);
        setMobileCartOpen(false);
        showToast(
          `Pesanan tambahan Batch ${data.batch_ke} berhasil dikirim. Silakan bayar selisihnya di kasir dalam 15 menit.`,
          'success'
        );
        navigate('/status');
      } else {
        const cleanName = guestName.trim();
        if (cleanName) {
          window.localStorage.setItem('senja_seduh_guest_name', cleanName);
        }

        const { data, error } = await supabase.rpc('submit_qr_order', {
          p_session_token: tableSession.session_token,
          p_nama_pelanggan: cleanName || `Tamu Meja ${tableSession.nomor_meja}`,
          p_items: payloadItems,
        });

        if (error) throw error;

        void broadcastOrderSync({
          reason: 'order_submitted',
          mejaId: tableSession.meja_id,
          pesananId: data?.pesanan_id || null,
        });

        setCartItems([]);
        setMobileCartOpen(false);
        showToast(
          `Pesanan ${data.kode_pesanan} berhasil dikirim! Selesaikan pembayaran di kasir dalam 15 menit.`,
          'success'
        );
        navigate('/status');
      }
    } catch (err) {
      const message = translateSupabaseError(err, 'Pesanan belum dapat dikirim.');
      setSubmitError(message);
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function renderCartPanel() {
    return (
      <form onSubmit={handleSubmitOrder} className="space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#E8E1D5] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#2C1E1A]">
              {isAddBatchMode ? 'Keranjang Batch Tambahan' : 'Keranjang Pesanan'}
            </h2>
            <p className="text-xs text-[#6B5B53] tabular-nums">{totalItems} porsi dipilih</p>
          </div>
          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={() => setCartItems([])}
              className="min-h-[44px] rounded-lg px-2 text-xs font-semibold text-[#991B1B] hover:underline"
            >
              Hapus Semua
            </button>
          )}
        </div>

        {!isAddBatchMode && (
          <div>
            <label htmlFor="guest-name-input" className="block text-xs font-semibold text-[#2C1E1A]">
              Nama Pemesan
            </label>
            <input
              id="guest-name-input"
              type="text"
              maxLength={60}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={`Contoh: Raka (opsional, default Tamu Meja ${tableSession?.nomor_meja || ''})`}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white px-3 text-sm text-[#2C1E1A]"
            />
          </div>
        )}

        {cartItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E8E1D5] bg-white p-5 text-center text-sm text-[#6B5B53]">
            Belum ada menu di keranjang. Tekan tombol <strong>+ Tambah</strong> pada daftar menu di
            samping.
          </div>
        ) : (
          <ul className="max-h-[42dvh] space-y-3 overflow-y-auto pr-1">
            {cartItems.map((item) => (
              <li
                key={item.menu_id}
                className="rounded-xl border border-[#E8E1D5] bg-white p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#2C1E1A]">{item.nama}</p>
                    <p className="text-xs text-[#6B5B53] tabular-nums">
                      {formatRupiah(item.harga)} x {item.jumlah} ={' '}
                      <strong className="text-[#2C1E1A]">
                        {formatRupiah(item.harga * item.jumlah)}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveCartItem(item.menu_id)}
                    aria-label={`Hapus ${item.nama}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#991B1B] hover:bg-[#FEE2E2]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div className="inline-flex items-center rounded-lg border border-[#E8E1D5] bg-[#FAF7F2]">
                    <button
                      type="button"
                      onClick={() => handleChangeQty(item.menu_id, -1)}
                      aria-label={`Kurangi ${item.nama}`}
                      className="flex h-9 w-9 items-center justify-center rounded-l-lg text-[#2C1E1A] hover:bg-[#F3EDE2]"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="min-w-[26px] text-center text-xs font-bold text-[#2C1E1A] tabular-nums">
                      {item.jumlah}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleChangeQty(item.menu_id, 1)}
                      aria-label={`Tambah ${item.nama}`}
                      className="flex h-9 w-9 items-center justify-center rounded-r-lg text-[#2C1E1A] hover:bg-[#F3EDE2]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex-1">
                    <label htmlFor={`note-${item.menu_id}`} className="sr-only">
                      Catatan khusus untuk {item.nama}
                    </label>
                    <input
                      id={`note-${item.menu_id}`}
                      type="text"
                      maxLength={120}
                      value={item.catatan}
                      onChange={(e) => handleChangeNote(item.menu_id, e.target.value)}
                      placeholder="Catatan item (mis. tidak pedas)"
                      className="min-h-[38px] w-full rounded-lg border border-[#E8E1D5] bg-[#FAF7F2] px-2.5 text-xs text-[#2C1E1A] placeholder:text-[#6B5B53]/75"
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-[#E8E1D5] pt-3">
          <div className="flex items-center justify-between text-base font-bold text-[#2C1E1A]">
            <span>{isAddBatchMode ? 'Tambahan Tagihan' : 'Total Tagihan'}</span>
            <span className="tabular-nums">{formatRupiah(totalHarga)}</span>
          </div>
          <p className="mt-1 text-xs text-[#6B5B53]">
            Setelah dikirim, selesaikan pembayaran di kasir dalam batas waktu 15 menit.
          </p>
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || cartItems.length === 0}
          className="min-h-[48px] w-full rounded-xl bg-[#B85C38] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#9A4929] disabled:opacity-60"
        >
          {submitting
            ? 'Mengirim Pesanan...'
            : isAddBatchMode
              ? 'Kirim Pesanan Tambahan'
              : 'Kirim Pesanan ke Kasir'}
        </button>
      </form>
    );
  }

  return (
    <GuestLayout
      mode="table"
      tableNumber={tableSession?.nomor_meja}
      bottomReserve={totalItems > 0 && Boolean(tableSession)}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-10">
        {sessionLoading && (
          <div
            role="status"
            aria-label="Memvalidasi QR Code meja"
            className="rounded-2xl border border-[#E8E1D5] bg-white p-8 text-center"
          >
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-[#F3EDE2] border-t-[#B85C38]" />
            <p className="mt-3 text-sm font-semibold text-[#2C1E1A]">
              Memvalidasi QR Code dan membuka sesi meja...
            </p>
          </div>
        )}

        {!sessionLoading && sessionError && (
          <div className="mx-auto max-w-xl space-y-4">
            <ErrorState
              title="Akses Meja QR Belum Valid"
              message={sessionError}
              onRetry={initTableSession}
            />
            <div className="flex justify-center">
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B85C38] px-5 text-sm font-semibold text-white hover:bg-[#9A4929]"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        )}

        {!sessionLoading && !sessionError && tableSession && (
          <>
            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#E8E1D5] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3EDE2] text-[#9A4929]">
                  <Armchair className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-xl font-bold text-[#2C1E1A] sm:text-2xl">
                      Meja {tableSession.nomor_meja}
                    </h1>
                    <StatusBadge label="Sesi Aktif" tone="success" />
                    {isAddBatchMode && (
                      <StatusBadge
                        label={`Mode Tambah Batch ${targetKodePesanan ? `(${targetKodePesanan})` : ''}`}
                        tone="info"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B5B53]">
                    {isAddBatchMode
                      ? 'Item baru akan ditambahkan sebagai batch terpisah tanpa mengganggu pesanan sebelumnya.'
                      : `Kapasitas ${tableSession.kapasitas} orang. Pesan langsung tanpa perlu login.`}
                  </p>
                </div>
              </div>

              <Link
                to="/status"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
              >
                <ClipboardList className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
                Lihat Status Pesanan
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <label htmlFor="qr-menu-search" className="sr-only">
                      Cari menu
                    </label>
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5B53]"
                      aria-hidden="true"
                    />
                    <input
                      id="qr-menu-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari hidangan atau minuman..."
                      className="min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white py-2 pr-11 pl-10 text-sm text-[#2C1E1A]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-[#6B5B53]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Filter kategori menu"
                  className="mt-4 flex gap-2 overflow-x-auto pb-2"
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

                <div className="mt-5">
                  {catalogLoading && <MenuCardSkeletonGrid count={4} />}

                  {!catalogLoading && catalogError && (
                    <ErrorState
                      title="Menu gagal dimuat"
                      message={catalogError}
                      onRetry={loadCatalog}
                    />
                  )}

                  {!catalogLoading && !catalogError && filteredMenus.length === 0 && (
                    <EmptyState
                      icon={UtensilsCrossed}
                      title="Menu tidak ditemukan"
                      description="Coba kata pencarian lain atau tampilkan semua kategori."
                      actionLabel="Reset Filter"
                      onAction={() => {
                        setSearchQuery('');
                        setSelectedCategory('all');
                      }}
                    />
                  )}

                  {!catalogLoading && !catalogError && filteredMenus.length > 0 && (
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      {filteredMenus.map((menu) => {
                        const qty = getQty(menu.id);
                        const unavailable = !menu.status_tersedia;

                        return (
                          <article
                            key={menu.id}
                            className={`flex flex-col overflow-hidden rounded-2xl border border-[#E8E1D5] bg-white shadow-sm ${
                              unavailable ? 'opacity-80' : ''
                            }`}
                          >
                            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3EDE2]">
                              <ImageWithFallback
                                src={menu.foto}
                                alt={menu.nama}
                                width={800}
                                height={600}
                                className={`h-full w-full object-cover ${
                                  unavailable ? 'grayscale-[45%]' : ''
                                }`}
                              />
                              <div className="absolute left-3 top-3">
                                <StatusBadge label={menu.nama_kategori} tone="neutral" />
                              </div>
                              {unavailable && (
                                <div className="absolute right-3 top-3">
                                  <StatusBadge label="Habis" tone="danger" />
                                </div>
                              )}
                            </div>

                            <div className="flex flex-1 flex-col p-4">
                              <h2 className="text-base font-bold text-[#2C1E1A]">{menu.nama}</h2>
                              <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-[#6B5B53]">
                                {menu.deskripsi || 'Disajikan segar sesuai pesanan.'}
                              </p>

                              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E8E1D5] pt-3">
                                <p className="text-base font-bold text-[#2C1E1A] tabular-nums">
                                  {formatRupiah(menu.harga)}
                                </p>

                                {unavailable ? (
                                  <button
                                    type="button"
                                    disabled
                                    className="min-h-[44px] rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3.5 text-xs font-semibold text-[#991B1B]"
                                  >
                                    Habis
                                  </button>
                                ) : qty > 0 ? (
                                  <div className="inline-flex items-center rounded-xl border border-[#E8E1D5] bg-[#FAF7F2]">
                                    <button
                                      type="button"
                                      onClick={() => handleChangeQty(menu.id, -1)}
                                      aria-label={`Kurangi ${menu.nama}`}
                                      className="flex h-11 w-10 items-center justify-center rounded-l-xl text-[#2C1E1A] hover:bg-[#F3EDE2]"
                                    >
                                      <Minus className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                    <span className="min-w-[28px] text-center text-sm font-bold text-[#2C1E1A] tabular-nums">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleChangeQty(menu.id, 1)}
                                      aria-label={`Tambah ${menu.nama}`}
                                      className="flex h-11 w-10 items-center justify-center rounded-r-xl text-[#2C1E1A] hover:bg-[#F3EDE2]"
                                    >
                                      <Plus className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleAddMenu(menu)}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#B85C38] px-3.5 text-sm font-semibold text-white hover:bg-[#9A4929]"
                                  >
                                    <Plus className="h-4 w-4" aria-hidden="true" />
                                    Tambah
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <aside className="hidden lg:col-span-4 lg:block">
                <div className="sticky top-24 rounded-2xl border border-[#E8E1D5] bg-[#F3EDE2] p-5 shadow-sm">
                  {renderCartPanel()}
                </div>
              </aside>
            </div>
          </>
        )}
      </div>

      {tableSession && totalItems > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8E1D5] bg-[#FAF7F2] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-sm lg:hidden">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl bg-[#B85C38] px-4 py-2.5 text-white hover:bg-[#9A4929]"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                Lihat Keranjang ({totalItems} porsi)
              </span>
            </span>
            <span className="text-sm font-bold tabular-nums">{formatRupiah(totalHarga)}</span>
          </button>
        </div>
      )}

      {mobileCartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#2C1E1A]/50 lg:hidden"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !submitting) {
              setMobileCartOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ringkasan keranjang pesanan"
            className="max-h-[88dvh] w-full overflow-y-auto rounded-t-2xl border-t border-[#E8E1D5] bg-[#F3EDE2] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                aria-label="Tutup keranjang"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8E1D5] bg-white text-[#2C1E1A]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderCartPanel()}
          </div>
        </div>
      )}
    </GuestLayout>
  );
}
