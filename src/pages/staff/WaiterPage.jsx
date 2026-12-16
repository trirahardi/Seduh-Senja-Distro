import { useCallback, useEffect, useRef, useState } from 'react';
import { Armchair, BellRing, CheckCircle2, RefreshCw } from 'lucide-react';
import { BRAND } from '../../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../../lib/supabase';
import { useToast } from '../../contexts/ToastContext';
import {
  formatShortTime,
  getBayarStatusMeta,
  getPesananStatusMeta,
  translateSupabaseError,
} from '../../utils/format';
import StaffLayout from '../../components/layout/StaffLayout';
import StatusBadge from '../../components/ui/StatusBadge';
import { OrderListSkeleton } from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import ConfirmModal from '../../components/ui/ConfirmModal';
import {
  broadcastOrderSync,
  ensureOrderSyncConnected,
  subscribeOrderSync,
} from '../../utils/realtimeSync';

export default function WaiterPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('ready');
  const [readyOrders, setReadyOrders] = useState([]);
  const [occupiedTables, setOccupiedTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [closeTableTarget, setCloseTableTarget] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [realtimeStatus, setRealtimeStatus] = useState('CLOSED');
  const inFlightRef = useRef(false);
  const pendingRefetchRef = useRef(false);

  useEffect(() => {
    document.title = `Layanan Pelayan | ${BRAND.name}`;
  }, []);

  const loadWaiterData = useCallback(async ({ silent = false } = {}) => {
    if (silent && inFlightRef.current) {
      pendingRefetchRef.current = true;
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
      const [readyRes, mejaRes] = await Promise.all([
        supabase
          .from('detail_pesanan')
          .select(
            'id, pesanan_id, batch_ke, jumlah, catatan, status_item, menu(nama), pesanan(id, kode_pesanan, nama_pelanggan, status_pesanan, created_at, sesi_meja(meja_id, meja(nomor_meja)))'
          )
          .eq('status_item', 'siap')
          .order('created_at', { ascending: true }),
        supabase
          .from('meja')
          .select(
            'id, nomor_meja, kapasitas, status, sesi_meja(id, waktu_buka, status, pesanan(id, kode_pesanan, nama_pelanggan, status_pesanan, status_bayar))'
          )
          .eq('is_active', true)
          .eq('status', 'terisi')
          .order('nomor_meja', { ascending: true }),
      ]);

      if (readyRes.error) throw readyRes.error;
      if (mejaRes.error) throw mejaRes.error;

      // Kelompokkan item siap berdasarkan pesanan_id agar pelayan mudah mengantar per meja.
      const orderMap = new Map();
      (readyRes.data || []).forEach((item) => {
        if (!item.pesanan) return;
        if (['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(item.pesanan.status_pesanan)) return;
        if (!orderMap.has(item.pesanan_id)) {
          orderMap.set(item.pesanan_id, {
            id: item.pesanan_id,
            kodePesanan: item.pesanan.kode_pesanan,
            namaPelanggan: item.pesanan.nama_pelanggan,
            mejaId: item.pesanan.sesi_meja?.meja_id || null,
            nomorMeja: item.pesanan.sesi_meja?.meja?.nomor_meja || '-',
            createdAt: item.pesanan.created_at,
            items: [],
          });
        }
        orderMap.get(item.pesanan_id).items.push({
          id: item.id,
          namaMenu: item.menu?.nama || 'Menu',
          jumlah: item.jumlah,
          batchKe: item.batch_ke,
          catatan: item.catatan,
        });
      });

      const normalizedTables = (mejaRes.data || []).map((meja) => {
        const activeSession = (meja.sesi_meja || []).find((s) => s.status === 'aktif') || null;
        return {
          ...meja,
          activeSession,
          orders: activeSession?.pesanan || [],
        };
      });

      setReadyOrders(Array.from(orderMap.values()));
      setOccupiedTables(normalizedTables);
      setError('');
      setLastSyncedAt(new Date());
    } catch (err) {
      if (!silent) {
        setError(translateSupabaseError(err, 'Gagal memuat data layanan pelayan.'));
      }
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
      if (pendingRefetchRef.current) {
        pendingRefetchRef.current = false;
        loadWaiterData({ silent: true });
      }
    }
  }, []);

  useEffect(() => {
    loadWaiterData({ silent: false });
  }, [loadWaiterData]);

  // Sinkronisasi instan via Realtime Broadcast saat Dapur menandai Siap atau meja terbuka/diperbarui.
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    return subscribeOrderSync(
      () => {
        loadWaiterData({ silent: true });
      },
      { onStatusChange: setRealtimeStatus }
    );
  }, [loadWaiterData]);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    const pollMs = realtimeStatus === 'SUBSCRIBED' ? 10000 : 4000;
    const pollId = window.setInterval(() => {
      if (!document.hidden) {
        loadWaiterData({ silent: true });
      }
    }, pollMs);
    const handleResume = () => {
      if (!document.hidden) {
        ensureOrderSyncConnected();
        loadWaiterData({ silent: true });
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
  }, [loadWaiterData, realtimeStatus]);

  async function handleMarkDelivered(order) {
    setBusyId(`deliver-${order.id}`);
    try {
      const { error: rpcError } = await supabase.rpc('mark_order_delivered', {
        p_pesanan_id: order.id,
      });
      if (rpcError) throw rpcError;
      void broadcastOrderSync({
        reason: 'order_delivered',
        mejaId: order.mejaId,
        pesananId: order.id,
      });
      showToast(`Pesanan Meja ${order.nomorMeja} (${order.kodePesanan}) ditandai Diantar.`, 'success');
      await loadWaiterData({ silent: true });
    } catch (err) {
      showToast(translateSupabaseError(err, 'Gagal memperbarui status antar.'), 'error');
    } finally {
      setBusyId('');
    }
  }

  async function handleCompleteTable() {
    if (!closeTableTarget) return;
    setBusyId(`table-${closeTableTarget.id}`);
    try {
      const { error: rpcError } = await supabase.rpc('complete_table_session', {
        p_meja_id: closeTableTarget.id,
      });
      if (rpcError) throw rpcError;
      void broadcastOrderSync({
        reason: 'table_closed',
        mejaId: closeTableTarget.id,
      });
      showToast(
        `Sesi Meja ${closeTableTarget.nomor_meja} telah ditutup dan meja kembali kosong.`,
        'success'
      );
      setCloseTableTarget(null);
      await loadWaiterData({ silent: true });
    } catch (err) {
      showToast(translateSupabaseError(err, 'Gagal mengosongkan meja.'), 'error');
    } finally {
      setBusyId('');
    }
  }

  return (
    <StaffLayout
      title="Layanan Pelayan"
      subtitle={`${
        realtimeStatus === 'SUBSCRIBED' ? 'Sinkronisasi real-time aktif.' : 'Pembaruan otomatis aktif.'
      } Antar hidangan siap saji ke meja tamu dan kosongkan meja saat kunjungan selesai.${
        lastSyncedAt ? ` Terakhir diperbarui ${lastSyncedAt.toLocaleTimeString('id-ID')}.` : ''
      }`}
      actions={
        <button
          type="button"
          onClick={() => loadWaiterData({ silent: false })}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Segarkan
        </button>
      }
    >
      <div
        role="tablist"
        aria-label="Tab tugas pelayan"
        className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-[#E8E1D5] bg-[#F3EDE2] p-1 sm:inline-flex"
      >
        <button
          type="button"
          role="tab"
          id="tab-waiter-ready"
          aria-selected={activeTab === 'ready'}
          aria-controls="panel-waiter-ready"
          onClick={() => setActiveTab('ready')}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'ready'
              ? 'bg-white text-[#2C1E1A] shadow-sm'
              : 'text-[#6B5B53] hover:text-[#2C1E1A]'
          }`}
        >
          <BellRing className="h-4 w-4" aria-hidden="true" />
          <span>Siap Diantar</span>
          <span className="rounded-full bg-[#B85C38] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
            {readyOrders.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-waiter-tables"
          aria-selected={activeTab === 'tables'}
          aria-controls="panel-waiter-tables"
          onClick={() => setActiveTab('tables')}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'tables'
              ? 'bg-white text-[#2C1E1A] shadow-sm'
              : 'text-[#6B5B53] hover:text-[#2C1E1A]'
          }`}
        >
          <Armchair className="h-4 w-4" aria-hidden="true" />
          <span>Meja Terisi</span>
          <span className="rounded-full bg-[#2C1E1A] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
            {occupiedTables.length}
          </span>
        </button>
      </div>

      {loading && <OrderListSkeleton count={3} />}

      {!loading && error && (
        <ErrorState
          title="Data pelayan gagal dimuat"
          message={error}
          onRetry={() => loadWaiterData({ silent: false })}
        />
      )}

      {!loading && !error && activeTab === 'ready' && (
        <div id="panel-waiter-ready" role="tabpanel" aria-labelledby="tab-waiter-ready">
          {readyOrders.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title="Belum ada hidangan siap diantar"
              description="Begitu dapur menandai pesanan sebagai Siap, kartu pengantaran akan muncul otomatis di tab ini."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {readyOrders.map((order) => {
                const isBusy = busyId === `deliver-${order.id}`;
                return (
                  <article
                    key={order.id}
                    className="flex flex-col justify-between rounded-xl border border-[#B7DFC2] bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-[#2C1E1A] px-2.5 py-1 text-sm font-bold text-white">
                              Meja {order.nomorMeja}
                            </span>
                            <StatusBadge label="Siap Diantar" tone="success" />
                          </div>
                          <p className="mt-1.5 text-xs font-semibold text-[#6B5B53] tabular-nums">
                            {order.kodePesanan} &bull; {order.namaPelanggan}
                          </p>
                        </div>
                      </div>

                      <ul className="mt-4 space-y-2 border-t border-[#E8E1D5] pt-3 text-sm">
                        {order.items.map((item) => (
                          <li key={item.id} className="rounded-lg bg-[#FAF7F2] px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#2C1E1A]">
                                <span className="tabular-nums">{item.jumlah}x</span> {item.namaMenu}
                              </span>
                              {item.batchKe > 1 && (
                                <StatusBadge label={`Batch ${item.batchKe}`} tone="gold" />
                              )}
                            </div>
                            {item.catatan && (
                              <p className="mt-0.5 text-xs text-[#6B5B53]">
                                Catatan: {item.catatan}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkDelivered(order)}
                      className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#B85C38] px-4 text-sm font-semibold text-white hover:bg-[#9A4929] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {isBusy ? 'Memperbarui...' : 'Tandai Diantar'}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!loading && !error && activeTab === 'tables' && (
        <div id="panel-waiter-tables" role="tabpanel" aria-labelledby="tab-waiter-tables">
          {occupiedTables.length === 0 ? (
            <EmptyState
              icon={Armchair}
              title="Semua meja dalam keadaan kosong"
              description="Meja yang sedang memiliki sesi tamu aktif akan tampil di sini beserta tombol untuk menutup sesi."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {occupiedTables.map((meja) => {
                const hasUnpaid = meja.orders.some(
                  (o) =>
                    o.status_pesanan === 'Menunggu Pembayaran' || o.status_bayar === 'sebagian'
                );
                const hasInProgressKitchen = meja.orders.some((o) =>
                  ['Dibayar', 'Diproses', 'Siap'].includes(o.status_pesanan)
                );
                return (
                  <article
                    key={meja.id}
                    className="flex flex-col justify-between rounded-xl border border-[#FCA5A5] bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-bold text-[#2C1E1A]">
                            Meja {meja.nomor_meja}
                          </h2>
                          <p className="text-xs text-[#6B5B53] tabular-nums">
                            Kapasitas {meja.kapasitas} orang
                            {meja.activeSession?.waktu_buka
                              ? ` • Buka ${formatShortTime(meja.activeSession.waktu_buka)}`
                              : ''}
                          </p>
                        </div>
                        <StatusBadge label="Terisi" tone="danger" />
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-[#E8E1D5] pt-3">
                        {meja.orders.length === 0 ? (
                          <p className="text-xs text-[#6B5B53]">
                            Tamu baru memindai QR, belum mengirim pesanan.
                          </p>
                        ) : (
                          meja.orders.map((order) => {
                            const statusMeta = getPesananStatusMeta(order.status_pesanan);
                            const bayarMeta = getBayarStatusMeta(order.status_bayar);
                            return (
                              <div
                                key={order.id}
                                className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-[#FAF7F2] px-2.5 py-2 text-xs"
                              >
                                <span className="font-bold text-[#2C1E1A] tabular-nums">
                                  {order.kode_pesanan}
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                                  <StatusBadge label={bayarMeta.label} tone={bayarMeta.tone} />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {hasInProgressKitchen && (
                        <p className="mt-3 rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-2 text-xs font-medium text-[#075985]">
                          Info: masih ada pesanan berstatus Dibayar/Diproses/Siap yang belum
                          ditandai Diantar. Mengosongkan meja akan otomatis menyelesaikan pesanan
                          tersebut dan membersihkannya dari papan Dapur.
                        </p>
                      )}

                      {hasUnpaid && (
                        <p className="mt-3 rounded-lg border border-[#FCD34D] bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#92400E]">
                          Perhatian: masih ada tagihan belum dibayar di meja ini. Pastikan tamu
                          sudah melunasi sebelum mengosongkan meja.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busyId === `table-${meja.id}`}
                      onClick={() => setCloseTableTarget(meja)}
                      className="mt-4 min-h-[48px] w-full rounded-xl bg-[#1E5631] px-4 text-sm font-semibold text-white hover:bg-[#164225] disabled:opacity-60"
                    >
                      Selesai / Kosongkan Meja
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(closeTableTarget)}
        title={`Kosongkan Meja ${closeTableTarget?.nomor_meja || ''}?`}
        description={
          closeTableTarget?.orders?.some((o) =>
            ['Dibayar', 'Diproses', 'Siap'].includes(o.status_pesanan)
          )
            ? 'Masih ada hidangan yang belum ditandai Diantar di meja ini. Jika dilanjutkan, pesanan berbayar akan otomatis ditandai Selesai, tiket dapur/siap dibersihkan, sesi meja ditutup, dan meja kembali Kosong.'
            : 'Pesanan aktif yang sudah dibayar akan ditandai Selesai, sesi meja ditutup, dan meja kembali berstatus Kosong agar siap menerima tamu berikutnya.'
        }
        confirmLabel="Ya, Selesai & Kosongkan"
        variant="primary"
        loading={busyId === `table-${closeTableTarget?.id}`}
        onCancel={() => setCloseTableTarget(null)}
        onConfirm={handleCompleteTable}
      />
    </StaffLayout>
  );
}
