import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Clock,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../lib/supabase';
import {
  formatCountdown,
  formatDateTime,
  formatRupiah,
  getBayarStatusMeta,
  getItemStatusMeta,
  getPesananStatusMeta,
  translateSupabaseError,
} from '../utils/format';
import { clearStoredTableSession, readStoredTableSession } from '../utils/tableSession';
import { ensureOrderSyncConnected, subscribeOrderSync } from '../utils/realtimeSync';
import GuestLayout from '../components/layout/GuestLayout';
import StatusBadge from '../components/ui/StatusBadge';
import { OrderListSkeleton } from '../components/ui/Skeleton';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';

const ORDER_PROGRESS_STEPS = [
  'Menunggu Pembayaran',
  'Dibayar',
  'Diproses',
  'Siap',
  'Diantar',
  'Selesai',
];

function groupItemsByBatch(items) {
  const map = new Map();
  (items || []).forEach((item) => {
    const batch = Number(item.batch_ke || 1);
    if (!map.has(batch)) map.set(batch, []);
    map.get(batch).push(item);
  });
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
}

function StatusStepper({ statusPesanan, alasanBatal }) {
  if (statusPesanan === 'Dibatalkan') {
    return (
      <div className="mt-4 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-xs text-[#991B1B]">
        <p className="font-bold">Pesanan dibatalkan oleh kasir.</p>
        {alasanBatal && <p className="mt-1">Alasan: {alasanBatal}</p>}
      </div>
    );
  }

  if (statusPesanan === 'Kedaluwarsa') {
    return (
      <div className="mt-4 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-xs font-semibold text-[#991B1B]">
        Pesanan kedaluwarsa otomatis karena melewati batas waktu pembayaran 15 menit. Anda dapat
        membuat pesanan baru melalui halaman menu meja.
      </div>
    );
  }

  const activeIdx = ORDER_PROGRESS_STEPS.indexOf(statusPesanan);

  return (
    <ol
      aria-label="Progres tahapan pesanan"
      className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
    >
      {ORDER_PROGRESS_STEPS.map((step, idx) => {
        const isDone = activeIdx > idx || statusPesanan === 'Selesai';
        const isCurrent = activeIdx === idx && statusPesanan !== 'Selesai';
        return (
          <li
            key={step}
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold ${
              isDone
                ? 'border-[#B7DFC2] bg-[#E6F4EA] text-[#1E5631]'
                : isCurrent
                  ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
                  : 'border-[#E8E1D5] bg-[#FAF7F2] text-[#6B5B53]'
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                isDone
                  ? 'bg-[#1E5631] text-white'
                  : isCurrent
                    ? 'bg-[#92400E] text-white'
                    : 'bg-[#E8E1D5] text-[#6B5B53]'
              }`}
            >
              {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
            </span>
            <span className="truncate">{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderStatusPage() {
  const navigate = useNavigate();
  const [storedSession, setStoredSession] = useState(() => readStoredTableSession());
  const [sesiInfo, setSesiInfo] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [realtimeStatus, setRealtimeStatus] = useState('CLOSED');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const inFlightRef = useRef(false);
  const pendingRefetchRef = useRef(false);
  const requestSeqRef = useRef(0);
  const mejaIdRef = useRef(storedSession?.meja_id || null);

  useEffect(() => {
    if (sesiInfo?.meja_id) {
      mejaIdRef.current = sesiInfo.meja_id;
    }
  }, [sesiInfo]);

  useEffect(() => {
    document.title = `Status Pesanan | ${BRAND.name}`;
  }, []);

  const fetchOrders = useCallback(
    async ({ silent = false } = {}) => {
      if (!storedSession?.session_token) {
        setLoading(false);
        return;
      }

      if (!isSupabaseConfigured) {
        setError(SUPABASE_CONFIG_ERROR);
        setLoading(false);
        return;
      }

      if (silent && inFlightRef.current) {
        pendingRefetchRef.current = true;
        return;
      }

      const reqSeq = ++requestSeqRef.current;
      inFlightRef.current = true;

      if (!silent) {
        setLoading(true);
        setError('');
      }

      try {
        const { data, error: rpcError } = await supabase.rpc('get_session_orders', {
          p_session_token: storedSession.session_token,
        });

        if (rpcError) throw rpcError;
        if (reqSeq !== requestSeqRef.current) return;

        if (!data?.sesi) {
          clearStoredTableSession();
          setStoredSession(null);
          setSesiInfo(null);
          setOrders([]);
          setError('');
          return;
        }

        setSesiInfo(data.sesi);
        setOrders(Array.isArray(data?.pesanan) ? data.pesanan : []);
        setError('');
        setLastSyncedAt(new Date());
      } catch (err) {
        if (reqSeq === requestSeqRef.current && !silent) {
          setError(translateSupabaseError(err, 'Gagal memuat status pesanan meja Anda.'));
        }
      } finally {
        if (reqSeq === requestSeqRef.current) {
          inFlightRef.current = false;
          if (!silent) setLoading(false);
          if (pendingRefetchRef.current) {
            pendingRefetchRef.current = false;
            fetchOrders({ silent: true });
          }
        }
      }
    },
    [storedSession]
  );

  useEffect(() => {
    fetchOrders({ silent: false });
  }, [fetchOrders]);

  // Sinkronisasi instan via Supabase Realtime Broadcast saat Kasir/Dapur/Pelayan memperbarui status.
  useEffect(() => {
    if (!storedSession?.session_token || !isSupabaseConfigured) return undefined;
    return subscribeOrderSync(
      (payload) => {
        const myMejaId = mejaIdRef.current;
        if (!payload?.mejaId || !myMejaId || Number(payload.mejaId) === Number(myMejaId)) {
          fetchOrders({ silent: true });
        }
      },
      { onStatusChange: setRealtimeStatus }
    );
  }, [storedSession, fetchOrders]);

  // Fallback polling adaptif + refresh instan saat layar HP aktif kembali atau jaringan tersambung lagi.
  useEffect(() => {
    if (!storedSession?.session_token || !isSupabaseConfigured) return undefined;
    const pollMs = realtimeStatus === 'SUBSCRIBED' ? 10000 : 3000;
    const pollId = window.setInterval(() => {
      if (!document.hidden) {
        fetchOrders({ silent: true });
      }
    }, pollMs);

    const handleResume = () => {
      if (!document.hidden) {
        ensureOrderSyncConnected();
        fetchOrders({ silent: true });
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
  }, [storedSession, fetchOrders, realtimeStatus]);

  // Detak hitung mundur 1 detik untuk batas waktu pembayaran 15 menit.
  useEffect(() => {
    const tickId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tickId);
  }, []);

  function handleEndLocalSession() {
    clearStoredTableSession();
    navigate('/');
  }

  return (
    <GuestLayout
      mode="table"
      tableNumber={sesiInfo?.nomor_meja || storedSession?.nomor_meja}
    >
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E1D5] pb-5">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#2C1E1A] sm:text-4xl">
              Pelacakan Status Pesanan
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-[#6B5B53]">
              {sesiInfo ? (
                <>
                  {realtimeStatus === 'SUBSCRIBED' && (
                    <span
                      className="inline-block h-2 w-2 rounded-full bg-[#1E5631]"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    Meja {sesiInfo.nomor_meja} &bull;{' '}
                    {realtimeStatus === 'SUBSCRIBED'
                      ? 'Pembaruan real-time aktif.'
                      : 'Pembaruan otomatis setiap 3 detik.'}
                  </span>
                </>
              ) : (
                <span>Pantau progres pembayaran dan persiapan dapur pesanan meja Anda.</span>
              )}
              {lastSyncedAt && (
                <span className="tabular-nums">
                  (Terakhir diperbarui {lastSyncedAt.toLocaleTimeString('id-ID')})
                </span>
              )}
            </p>
          </div>

          {storedSession && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fetchOrders({ silent: false })}
                disabled={loading}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Segarkan
              </button>
              {sesiInfo?.status === 'aktif' && (
                <Link
                  to="/pesan"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B85C38] px-4 text-sm font-semibold text-white hover:bg-[#9A4929]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Buat Pesanan Baru
                </Link>
              )}
            </div>
          )}
        </div>

        {!storedSession?.session_token ? (
          <div className="mt-8">
            <EmptyState
              icon={QrCode}
              title="Belum ada sesi meja aktif di perangkat ini"
              description="Pindai QR Code yang tersedia di meja Anda untuk mulai memesan dan memantau status hidangan secara real-time."
              actionLabel="Lihat Daftar Menu"
              actionTo="/"
            />
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {sesiInfo?.status === 'selesai' && (
              <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#B7DFC2] bg-[#E6F4EA] p-5 text-sm text-[#1E5631] sm:flex-row sm:items-center">
                <div>
                  <p className="font-bold">Sesi Meja {sesiInfo.nomor_meja} telah selesai.</p>
                  <p className="mt-0.5 text-xs">
                    Terima kasih telah berkunjung ke {BRAND.name}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEndLocalSession}
                  className="min-h-[44px] shrink-0 rounded-xl bg-[#1E5631] px-4 text-xs font-semibold text-white hover:bg-[#174326]"
                >
                  Selesai &amp; Ke Beranda
                </button>
              </div>
            )}

            {loading && <OrderListSkeleton count={2} />}

            {!loading && error && (
              <ErrorState
                title="Status pesanan belum dapat dimuat"
                message={error}
                onRetry={() => fetchOrders({ silent: false })}
              />
            )}

            {!loading && !error && orders.length === 0 && (
              <EmptyState
                icon={ShoppingBag}
                title="Belum ada pesanan pada sesi meja ini"
                description="Buka katalog menu meja Anda untuk mengirim pesanan pertama."
                actionLabel="Buka Menu Meja"
                actionTo="/pesan"
              />
            )}

            {!loading && !error && orders.length > 0 && (
              <div className="space-y-6">
                {orders.map((order) => {
                  const statusMeta = getPesananStatusMeta(order.status_pesanan);
                  const bayarMeta = getBayarStatusMeta(order.status_bayar);
                  const batches = groupItemsByBatch(order.items);

                  const unpaidItems = (order.items || []).filter(
                    (i) => i.status_item === 'menunggu_bayar'
                  );
                  const unpaidTotal = unpaidItems.reduce(
                    (sum, i) => sum + Number(i.subtotal || 0),
                    0
                  );
                  const earliestUnpaidExpiry =
                    unpaidItems
                      .map((i) => i.expired_at)
                      .filter(Boolean)
                      .sort()[0] || (order.status_pesanan === 'Menunggu Pembayaran' ? order.expired_at : null);

                  const countdown =
                    unpaidItems.length > 0 && earliestUnpaidExpiry
                      ? formatCountdown(earliestUnpaidExpiry, nowMs)
                      : null;

                  const canAddBatch =
                    sesiInfo?.status === 'aktif' &&
                    !['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(order.status_pesanan);

                  return (
                    <article
                      key={order.id}
                      className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-sm sm:p-6"
                    >
                      <div className="flex flex-col gap-3 border-b border-[#E8E1D5] pb-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-[#2C1E1A] tabular-nums">
                              {order.kode_pesanan}
                            </h2>
                            <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                            <StatusBadge label={bayarMeta.label} tone={bayarMeta.tone} />
                          </div>
                          <p className="mt-1 text-xs text-[#6B5B53] tabular-nums">
                            Pemesan: <strong className="text-[#2C1E1A]">{order.nama_pelanggan}</strong>{' '}
                            &bull; {formatDateTime(order.created_at)}
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-xs text-[#6B5B53]">Total Pesanan Aktif</p>
                          <p className="text-xl font-bold text-[#2C1E1A] tabular-nums">
                            {formatRupiah(order.total)}
                          </p>
                        </div>
                      </div>

                      {countdown && unpaidTotal > 0 && (
                        <div
                          role="status"
                          className="mt-4 flex flex-col gap-2 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] p-4 text-sm text-[#92400E] sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-2.5">
                            <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                            <div>
                              <p className="font-bold">
                                Selesaikan pembayaran sebesar{' '}
                                <span className="tabular-nums">{formatRupiah(unpaidTotal)}</span> di
                                kasir
                              </p>
                              <p className="text-xs">
                                Sebutkan kode <strong>{order.kode_pesanan}</strong> atau nomor meja{' '}
                                <strong>{sesiInfo?.nomor_meja}</strong> kepada kasir.
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 rounded-xl bg-white/80 px-3.5 py-2 text-center">
                            <p className="text-[11px] font-semibold">Sisa Waktu</p>
                            <p className="text-lg font-bold tabular-nums">{countdown.formatted}</p>
                          </div>
                        </div>
                      )}

                      <StatusStepper
                        statusPesanan={order.status_pesanan}
                        alasanBatal={order.alasan_batal}
                      />

                      <div className="mt-5 space-y-4">
                        {batches.map(([batchNo, batchItems]) => {
                          const batchSubtotal = batchItems.reduce(
                            (sum, item) => sum + Number(item.subtotal || 0),
                            0
                          );
                          const hasUnpaid = batchItems.some(
                            (i) => i.status_item === 'menunggu_bayar'
                          );
                          const isExpiredBatch = batchItems.every(
                            (i) => i.status_item === 'kedaluwarsa'
                          );

                          return (
                            <div
                              key={batchNo}
                              className="rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E1D5] pb-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-sm font-bold text-[#2C1E1A]">
                                    Batch {batchNo}
                                  </h3>
                                  {batchNo > 1 && (
                                    <StatusBadge label="Pesanan Tambahan" tone="gold" />
                                  )}
                                  {hasUnpaid && (
                                    <StatusBadge label="Belum Dibayar" tone="warning" />
                                  )}
                                  {isExpiredBatch && (
                                    <StatusBadge label="Kedaluwarsa" tone="danger" />
                                  )}
                                </div>
                                <span className="text-sm font-bold text-[#2C1E1A] tabular-nums">
                                  {formatRupiah(batchSubtotal)}
                                </span>
                              </div>

                              <ul className="mt-3 space-y-2 text-sm">
                                {batchItems.map((item) => {
                                  const itemMeta = getItemStatusMeta(item.status_item);
                                  return (
                                    <li
                                      key={item.id}
                                      className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                      <div className="min-w-0">
                                        <span className="font-semibold text-[#2C1E1A] tabular-nums">
                                          {item.jumlah}x
                                        </span>{' '}
                                        <span className="text-[#2C1E1A]">{item.nama_menu}</span>
                                        {item.catatan && (
                                          <p className="text-xs text-[#6B5B53]">
                                            Catatan: {item.catatan}
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2.5">
                                        <StatusBadge label={itemMeta.label} tone={itemMeta.tone} />
                                        <span className="font-medium text-[#2C1E1A] tabular-nums">
                                          {formatRupiah(item.subtotal)}
                                        </span>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          );
                        })}
                      </div>

                      {canAddBatch && (
                        <div className="mt-5 flex justify-end border-t border-[#E8E1D5] pt-4">
                          <Link
                            to={`/pesan?mode=tambah&pesananId=${order.id}&kode=${encodeURIComponent(
                              order.kode_pesanan
                            )}`}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B85C38] px-5 text-sm font-semibold text-white hover:bg-[#9A4929]"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            Tambah Pesanan (Batch Baru)
                          </Link>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </GuestLayout>
  );
}
