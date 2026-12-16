import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CreditCard,
  Lock,
  Printer,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  formatDateTime,
  formatRupiah,
  getBayarStatusMeta,
  getItemStatusMeta,
  getPesananStatusMeta,
  translateSupabaseError,
} from '../../utils/format';
import { downloadPaymentReceiptPdf } from '../../utils/pdfExport';
import {
  broadcastOrderSync,
  ensureOrderSyncConnected,
  subscribeOrderSync,
} from '../../utils/realtimeSync';
import StaffLayout from '../../components/layout/StaffLayout';
import StatusBadge from '../../components/ui/StatusBadge';
import { OrderListSkeleton } from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';

const LOCKED_STATUSES = ['Diproses', 'Siap', 'Diantar', 'Selesai', 'Dibatalkan', 'Kedaluwarsa'];

function CancelOrderModal({ order, loading, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const orderId = order?.id || null;

  useEffect(() => {
    if (!orderId) return undefined;
    setReason('');
    setError('');
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(focusTimer);
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape' && !loading) onCancel();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [orderId, loading, onCancel]);

  if (!order) return null;

  const isAlreadyPaid = order.status_bayar === 'lunas' || order.status_bayar === 'sebagian';
  const isLockedLive = Boolean(order.isCancelLocked);

  function handleSubmit(event) {
    event.preventDefault();
    if (isLockedLive) {
      setError(`Pesanan tidak dapat dibatalkan karena status terbaru sudah ${order.status_pesanan}.`);
      return;
    }
    if (!reason.trim()) {
      setError('Alasan pembatalan wajib diisi.');
      return;
    }
    onConfirm(order.id, reason.trim());
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E1A]/50 p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-order-title"
        className="w-full max-w-md rounded-2xl border border-[#E8E1D5] bg-white p-6 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="cancel-order-title" className="text-lg font-bold text-[#2C1E1A]">
              Batalkan Pesanan {order.kode_pesanan}
            </h2>
            <p className="mt-1 text-xs text-[#6B5B53]">
              {isAlreadyPaid
                ? 'Pesanan ini sudah memiliki pembayaran. Pembatalan akan mengubah status pembayaran menjadi Refund.'
                : 'Pesanan yang masih menunggu pembayaran akan dibatalkan.'}
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Tutup modal pembatalan"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#6B5B53] hover:bg-[#F3EDE2]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {isLockedLive && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]"
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Pembatalan otomatis terkunci karena dapur baru saja mengubah status pesanan menjadi{' '}
              <strong>{order.status_pesanan}</strong>.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="cancel-reason" className="block text-sm font-semibold text-[#2C1E1A]">
              Alasan Pembatalan
            </label>
            <textarea
              ref={inputRef}
              id="cancel-reason"
              rows={3}
              maxLength={250}
              disabled={loading || isLockedLive}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: pelanggan membatalkan pesanan sebelum dimasak..."
              className="mt-1.5 w-full rounded-lg border border-[#E8E1D5] bg-white px-3 py-2 text-sm text-[#2C1E1A] disabled:bg-[#F3EDE2]"
            />
            {error && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#991B1B]">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="min-h-[44px] rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={loading || isLockedLive}
              className="min-h-[44px] rounded-xl bg-[#991B1B] px-4 text-sm font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
            >
              {loading ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CashierPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [filterTab, setFilterTab] = useState('unpaid');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [realtimeStatus, setRealtimeStatus] = useState('CLOSED');

  const [paymentDrafts, setPaymentDrafts] = useState({});
  const [processingId, setProcessingId] = useState(null);
  const [cancelTargetId, setCancelTargetId] = useState(null);

  const inFlightRef = useRef(false);
  const pendingRefetchRef = useRef(false);
  const processingIdRef = useRef(null);

  useEffect(() => {
    processingIdRef.current = processingId;
  }, [processingId]);

  useEffect(() => {
    document.title = `Kasir Pembayaran | ${BRAND.name}`;
  }, []);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (silent && (inFlightRef.current || processingIdRef.current !== null)) {
      if (inFlightRef.current) pendingRefetchRef.current = true;
      return;
    }
    inFlightRef.current = true;

    if (!silent) {
      setLoading(true);
      setError('');
    }

    if (!isSupabaseConfigured) {
      setError(SUPABASE_CONFIG_ERROR);
      setLoading(false);
      inFlightRef.current = false;
      return;
    }

    try {
      await supabase.rpc('check_lazy_expiration');

      const { data, error: fetchError } = await supabase
        .from('pesanan')
        .select(
          'id, kode_pesanan, nama_pelanggan, tanggal, expired_at, total, status_pesanan, status_bayar, alasan_batal, created_at, sesi_meja(meja_id, meja(nomor_meja)), detail_pesanan(id, menu_id, pembayaran_id, batch_ke, jumlah, harga_satuan, subtotal, catatan, status_item, expired_at, menu(nama)), pembayaran(id, jenis, metode, total_tagihan, uang_diterima, kembalian, status_pembayaran, waktu_bayar)'
        )
        .order('created_at', { ascending: false })
        .limit(80);

      if (fetchError) throw fetchError;
      setOrders(data || []);
      setError('');
      setLastSyncedAt(new Date());
    } catch (err) {
      if (!silent) {
        setError(translateSupabaseError(err, 'Gagal memuat daftar pesanan kasir.'));
      }
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
      if (pendingRefetchRef.current && processingIdRef.current === null) {
        pendingRefetchRef.current = false;
        loadOrders({ silent: true });
      }
    }
  }, []);

  useEffect(() => {
    loadOrders({ silent: false });
  }, [loadOrders]);

  // Sinkronisasi instan via Realtime Broadcast saat ada pesanan baru atau perubahan dari Dapur/Pelayan.
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    return subscribeOrderSync(
      () => {
        if (processingIdRef.current === null) {
          loadOrders({ silent: true });
        } else {
          pendingRefetchRef.current = true;
        }
      },
      { onStatusChange: setRealtimeStatus }
    );
  }, [loadOrders]);

  // Fallback polling adaptif tanpa mengganggu input nominal atau modal yang sedang dibuka.
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    const pollMs = realtimeStatus === 'SUBSCRIBED' ? 10000 : 4000;
    const pollId = window.setInterval(() => {
      if (!document.hidden && processingIdRef.current === null) {
        loadOrders({ silent: true });
      }
    }, pollMs);
    const handleResume = () => {
      if (!document.hidden && processingIdRef.current === null) {
        ensureOrderSyncConnected();
        loadOrders({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [loadOrders, realtimeStatus]);

  const enrichedOrders = useMemo(() => {
    return orders.map((order) => {
      const items = order.detail_pesanan || [];
      const unpaidItems = items.filter(
        (i) => i.status_item === 'menunggu_bayar' && !i.pembayaran_id
      );
      const unpaidAmount = unpaidItems.reduce((sum, i) => sum + Number(i.subtotal || 0), 0);
      const hasKitchenStarted = items.some((i) =>
        ['diproses', 'siap', 'diantar'].includes(i.status_item)
      );
      const isCancelLocked =
        LOCKED_STATUSES.includes(order.status_pesanan) || hasKitchenStarted;
      const nomorMeja = order.sesi_meja?.meja?.nomor_meja || '-';
      const mejaId = order.sesi_meja?.meja_id || null;
      const validPayments = (order.pembayaran || []).filter(
        (pb) => pb.status_pembayaran === 'lunas'
      );

      return {
        ...order,
        nomorMeja,
        mejaId,
        items,
        unpaidItems,
        unpaidAmount,
        isCancelLocked,
        validPayments,
      };
    });
  }, [orders]);

  const cancelTarget = useMemo(
    () => (cancelTargetId ? enrichedOrders.find((o) => o.id === cancelTargetId) || null : null),
    [enrichedOrders, cancelTargetId]
  );

  const counts = useMemo(() => {
    const unpaid = enrichedOrders.filter(
      (o) =>
        o.unpaidAmount > 0 &&
        !['Dibatalkan', 'Kedaluwarsa', 'Selesai'].includes(o.status_pesanan)
    ).length;
    const activePaid = enrichedOrders.filter(
      (o) =>
        o.unpaidAmount === 0 &&
        ['Dibayar', 'Diproses', 'Siap', 'Diantar'].includes(o.status_pesanan)
    ).length;
    const closed = enrichedOrders.filter((o) =>
      ['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(o.status_pesanan)
    ).length;
    return { unpaid, activePaid, closed, all: enrichedOrders.length };
  }, [enrichedOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedOrders.filter((order) => {
      if (filterTab === 'unpaid') {
        const isUnpaid =
          order.unpaidAmount > 0 &&
          !['Dibatalkan', 'Kedaluwarsa', 'Selesai'].includes(order.status_pesanan);
        if (!isUnpaid) return false;
      } else if (filterTab === 'paid') {
        const isPaidActive =
          order.unpaidAmount === 0 &&
          ['Dibayar', 'Diproses', 'Siap', 'Diantar'].includes(order.status_pesanan);
        if (!isPaidActive) return false;
      } else if (filterTab === 'closed') {
        if (!['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(order.status_pesanan)) return false;
      }

      if (!q) return true;
      return (
        order.kode_pesanan.toLowerCase().includes(q) ||
        order.nomorMeja.toLowerCase().includes(q) ||
        (order.nama_pelanggan || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedOrders, filterTab, searchQuery]);

  function getDraft(order) {
    return (
      paymentDrafts[order.id] || {
        metode: 'tunai',
        uangDiterima: String(Math.round(order.unpaidAmount)),
      }
    );
  }

  function updateDraft(orderId, patch) {
    setPaymentDrafts((prev) => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || { metode: 'tunai', uangDiterima: '' }),
        ...patch,
      },
    }));
  }

  async function handleConfirmPayment(order) {
    const draft = getDraft(order);
    const received =
      draft.metode === 'simulasi_non_tunai'
        ? order.unpaidAmount
        : Number(draft.uangDiterima || 0);

    if (draft.metode === 'tunai' && received < order.unpaidAmount) {
      showToast('Nominal uang diterima masih kurang dari total tagihan.', 'warning');
      return;
    }

    setProcessingId(order.id);
    try {
      const { data, error: rpcError } = await supabase.rpc('confirm_payment', {
        p_pesanan_id: order.id,
        p_metode: draft.metode,
        p_uang_diterima: received,
      });

      if (rpcError) throw rpcError;

      void broadcastOrderSync({
        reason: 'payment_confirmed',
        mejaId: order.mejaId,
        pesananId: order.id,
      });

      showToast(
        `Pembayaran ${data.jenis} untuk ${order.kode_pesanan} dikonfirmasi. Pesanan masuk ke layar dapur.`,
        'success'
      );

      // Hapus draf input lama agar jika nanti ada batch tambahan, nominal tagihan baru terisi otomatis.
      setPaymentDrafts((prev) => {
        if (!prev[order.id]) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });

      processingIdRef.current = null;
      await loadOrders({ silent: true });
    } catch (err) {
      showToast(translateSupabaseError(err, 'Gagal mengonfirmasi pembayaran.'), 'error');
    } finally {
      processingIdRef.current = null;
      setProcessingId(null);
      if (pendingRefetchRef.current) {
        pendingRefetchRef.current = false;
        void loadOrders({ silent: true });
      }
    }
  }

  async function handleCancelOrder(orderId, reason) {
    const targetOrder = enrichedOrders.find((o) => o.id === orderId) || null;
    setProcessingId(orderId);
    try {
      const { data, error: rpcError } = await supabase.rpc('cancel_order_by_cashier', {
        p_pesanan_id: orderId,
        p_alasan: reason,
      });

      if (rpcError) throw rpcError;

      void broadcastOrderSync({
        reason: 'order_cancelled',
        mejaId: targetOrder?.mejaId || null,
        pesananId: orderId,
      });

      showToast(
        data?.refunded
          ? `Pesanan ${data.kode_pesanan} dibatalkan dan pembayaran ditandai Refund.`
          : `Pesanan ${data.kode_pesanan} berhasil dibatalkan.`,
        'info'
      );
      setCancelTargetId(null);
      processingIdRef.current = null;
      await loadOrders({ silent: true });
    } catch (err) {
      showToast(translateSupabaseError(err, 'Pesanan tidak dapat dibatalkan.'), 'error');
    } finally {
      processingIdRef.current = null;
      setProcessingId(null);
      if (pendingRefetchRef.current) {
        pendingRefetchRef.current = false;
        void loadOrders({ silent: true });
      }
    }
  }

  function handlePrintReceipt(order, pembayaran) {
    const paidItems = order.items.filter((item) => item.pembayaran_id === pembayaran.id);
    downloadPaymentReceiptPdf({
      pesanan: order,
      pembayaran,
      items: paidItems.length > 0 ? paidItems : order.items,
      nomorMeja: order.nomorMeja,
      kasirNama: profile?.nama || 'Kasir',
    });
    showToast(`Nota PDF untuk ${order.kode_pesanan} telah diunduh.`, 'success');
  }

  return (
    <StaffLayout
      title="Kasir Pembayaran"
      subtitle={`${
        realtimeStatus === 'SUBSCRIBED' ? 'Sinkronisasi real-time aktif.' : 'Pembaruan otomatis aktif.'
      } Konfirmasi pembayaran awal maupun selisih batch tambahan, cetak nota PDF, dan kelola pembatalan aman.${
        lastSyncedAt ? ` Terakhir diperbarui ${lastSyncedAt.toLocaleTimeString('id-ID')}.` : ''
      }`}
      actions={
        <button
          type="button"
          onClick={() => loadOrders({ silent: false })}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Segarkan
        </button>
      }
    >
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Filter tagihan kasir" className="flex flex-wrap gap-2">
          {[
            { key: 'unpaid', label: 'Menunggu Bayar', count: counts.unpaid },
            { key: 'paid', label: 'Sudah Dibayar', count: counts.activePaid },
            { key: 'closed', label: 'Selesai / Batal', count: counts.closed },
            { key: 'all', label: 'Semua', count: counts.all },
          ].map((tab) => {
            const active = filterTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterTab(tab.key)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-[#B85C38] bg-[#B85C38] text-white'
                    : 'border-[#E8E1D5] bg-white text-[#2C1E1A] hover:bg-[#F3EDE2]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F3EDE2] text-[#6B5B53]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <label htmlFor="cashier-search" className="sr-only">
            Cari nomor meja atau kode pesanan
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5B53]"
            aria-hidden="true"
          />
          <input
            id="cashier-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor meja, kode, atau nama..."
            className="min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white py-2 pr-3 pl-10 text-sm text-[#2C1E1A]"
          />
        </div>
      </div>

      {loading && <OrderListSkeleton count={3} />}

      {!loading && error && (
        <ErrorState
          title="Daftar pesanan kasir gagal dimuat"
          message={error}
          onRetry={() => loadOrders({ silent: false })}
        />
      )}

      {!loading && !error && filteredOrders.length === 0 && (
        <EmptyState
          icon={CreditCard}
          title="Tidak ada pesanan pada filter ini"
          description="Pesanan QR dari meja tamu akan muncul di sini saat dikirim atau saat ada batch tambahan yang perlu dibayar."
          actionLabel={filterTab !== 'all' ? 'Lihat Semua Pesanan' : 'Segarkan'}
          onAction={() => {
            if (filterTab !== 'all') setFilterTab('all');
            else loadOrders({ silent: false });
          }}
        />
      )}

      {!loading && !error && filteredOrders.length > 0 && (
        <div className="space-y-5">
          {filteredOrders.map((order) => {
            const statusMeta = getPesananStatusMeta(order.status_pesanan);
            const bayarMeta = getBayarStatusMeta(order.status_bayar);
            const draft = getDraft(order);
            const uangNum = Number(draft.uangDiterima || 0);
            const kembalian =
              draft.metode === 'simulasi_non_tunai' ? 0 : Math.max(0, uangNum - order.unpaidAmount);
            const isKurang = draft.metode === 'tunai' && uangNum < order.unpaidAmount;
            const isBusy = processingId === order.id;
            const hasPendingPayment =
              order.unpaidAmount > 0 &&
              !['Dibatalkan', 'Kedaluwarsa', 'Selesai'].includes(order.status_pesanan);

            return (
              <article
                key={order.id}
                className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-[#E8E1D5] pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#2C1E1A] px-2.5 py-1 text-xs font-bold text-white">
                        Meja {order.nomorMeja}
                      </span>
                      <h2 className="text-base font-bold text-[#2C1E1A] tabular-nums">
                        {order.kode_pesanan}
                      </h2>
                      <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                      <StatusBadge label={bayarMeta.label} tone={bayarMeta.tone} />
                    </div>
                    <p className="mt-1.5 text-xs text-[#6B5B53] tabular-nums">
                      Pelanggan: <strong className="text-[#2C1E1A]">{order.nama_pelanggan}</strong>{' '}
                      &bull; {formatDateTime(order.created_at)}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#6B5B53]">Total Pesanan</p>
                    <p className="text-lg font-bold text-[#2C1E1A] tabular-nums">
                      {formatRupiah(order.total)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-7">
                    <p className="text-xs font-semibold text-[#6B5B53]">Rincian Item &amp; Batch</p>
                    <ul className="space-y-2 text-sm">
                      {order.items.map((item) => {
                        const itemMeta = getItemStatusMeta(item.status_item);
                        return (
                          <li
                            key={item.id}
                            className="flex flex-col gap-1 rounded-lg border border-[#E8E1D5] bg-[#FAF7F2] px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#2C1E1A] tabular-nums">
                                  {item.jumlah}x
                                </span>
                                <span className="font-medium text-[#2C1E1A]">
                                  {item.menu?.nama || `Menu #${item.menu_id}`}
                                </span>
                                <StatusBadge
                                  label={`Batch ${item.batch_ke}`}
                                  tone={item.batch_ke > 1 ? 'gold' : 'neutral'}
                                />
                              </div>
                              {item.catatan && (
                                <p className="mt-0.5 text-xs text-[#6B5B53]">
                                  Catatan: {item.catatan}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge label={itemMeta.label} tone={itemMeta.tone} />
                              <span className="font-semibold text-[#2C1E1A] tabular-nums">
                                {formatRupiah(item.subtotal)}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {order.alasan_batal && (
                      <div className="rounded-lg border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
                        <strong>Alasan pembatalan:</strong> {order.alasan_batal}
                      </div>
                    )}

                    {order.validPayments.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {order.validPayments.map((pb) => (
                          <button
                            key={pb.id}
                            type="button"
                            onClick={() => handlePrintReceipt(order, pb)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-3.5 text-xs font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
                          >
                            <Printer className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
                            Cetak Nota PDF ({pb.jenis === 'tambahan' ? 'Tambahan' : 'Awal'} ·{' '}
                            {formatRupiah(pb.total_tagihan)})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 lg:col-span-5">
                    {hasPendingPayment && (
                      <div className="rounded-xl border border-[#E8E1D5] bg-[#F3EDE2] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#2C1E1A]">
                            {order.validPayments.length > 0
                              ? 'Selisih Tagihan Batch Tambahan'
                              : 'Tagihan Pembayaran Awal'}
                          </span>
                          <span className="text-base font-bold text-[#2C1E1A] tabular-nums">
                            {formatRupiah(order.unpaidAmount)}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg border border-[#E8E1D5] bg-white p-1">
                          <button
                            type="button"
                            aria-pressed={draft.metode === 'tunai'}
                            onClick={() => updateDraft(order.id, { metode: 'tunai' })}
                            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold ${
                              draft.metode === 'tunai'
                                ? 'bg-[#B85C38] text-white'
                                : 'text-[#6B5B53] hover:text-[#2C1E1A]'
                            }`}
                          >
                            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                            Tunai
                          </button>
                          <button
                            type="button"
                            aria-pressed={draft.metode === 'simulasi_non_tunai'}
                            onClick={() =>
                              updateDraft(order.id, {
                                metode: 'simulasi_non_tunai',
                                uangDiterima: String(Math.round(order.unpaidAmount)),
                              })
                            }
                            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold ${
                              draft.metode === 'simulasi_non_tunai'
                                ? 'bg-[#B85C38] text-white'
                                : 'text-[#6B5B53] hover:text-[#2C1E1A]'
                            }`}
                          >
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                            Non-Tunai
                          </button>
                        </div>

                        {draft.metode === 'tunai' && (
                          <div className="mt-3 space-y-2">
                            <div>
                              <label
                                htmlFor={`cash-input-${order.id}`}
                                className="block text-xs font-semibold text-[#2C1E1A]"
                              >
                                Uang Diterima (Rp)
                              </label>
                              <input
                                id={`cash-input-${order.id}`}
                                type="number"
                                min={0}
                                step={1000}
                                value={draft.uangDiterima}
                                onChange={(e) =>
                                  updateDraft(order.id, { uangDiterima: e.target.value })
                                }
                                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white px-3 text-sm font-semibold text-[#2C1E1A] tabular-nums"
                              />
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {[
                                { label: 'Uang Pas', val: order.unpaidAmount },
                                { label: '50 rb', val: 50000 },
                                { label: '100 rb', val: 100000 },
                              ].map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    updateDraft(order.id, {
                                      uangDiterima: String(Math.round(preset.val)),
                                    })
                                  }
                                  className="min-h-[36px] rounded-lg border border-[#E8E1D5] bg-white px-2.5 text-xs font-semibold text-[#2C1E1A] hover:bg-[#FAF7F2]"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs">
                              <span className="font-semibold text-[#6B5B53]">Kembalian</span>
                              {isKurang ? (
                                <span className="flex items-center gap-1 font-bold text-[#991B1B] tabular-nums">
                                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  Kurang {formatRupiah(order.unpaidAmount - uangNum)}
                                </span>
                              ) : (
                                <span className="font-bold text-[#1E5631] tabular-nums">
                                  {formatRupiah(kembalian)}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {draft.metode === 'simulasi_non_tunai' && (
                          <p className="mt-3 rounded-lg bg-white px-3 py-2 text-xs text-[#6B5B53]">
                            Simulasi pembayaran non-tunai (QRIS/transfer) tepat sebesar{' '}
                            <strong className="text-[#2C1E1A] tabular-nums">
                              {formatRupiah(order.unpaidAmount)}
                            </strong>
                            .
                          </p>
                        )}

                        <button
                          type="button"
                          disabled={isBusy || isKurang}
                          onClick={() => handleConfirmPayment(order)}
                          className="mt-3 min-h-[44px] w-full rounded-xl bg-[#B85C38] px-4 text-sm font-semibold text-white hover:bg-[#9A4929] disabled:opacity-50"
                        >
                          {isBusy ? 'Memproses...' : 'Konfirmasi Pembayaran'}
                        </button>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy || order.isCancelLocked}
                        onClick={() => setCancelTargetId(order.id)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 text-sm font-semibold text-[#991B1B] hover:bg-[#FECACA] disabled:border-[#E8E1D5] disabled:bg-[#F3EDE2] disabled:text-[#6B5B53]"
                      >
                        {order.isCancelLocked ? (
                          <>
                            <Lock className="h-4 w-4" aria-hidden="true" />
                            Batalkan Terkunci ({order.status_pesanan})
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Batalkan Pesanan
                          </>
                        )}
                      </button>
                      {order.isCancelLocked &&
                        !['Dibatalkan', 'Kedaluwarsa', 'Selesai'].includes(order.status_pesanan) && (
                          <p className="text-xs text-[#6B5B53]">
                            Pembatalan otomatis terkunci karena hidangan sudah mulai diproses dapur.
                          </p>
                        )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CancelOrderModal
        order={cancelTarget}
        loading={Boolean(cancelTarget && processingId === cancelTarget.id)}
        onCancel={() => setCancelTargetId(null)}
        onConfirm={handleCancelOrder}
      />
    </StaffLayout>
  );
}
