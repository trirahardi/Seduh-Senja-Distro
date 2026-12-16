import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Armchair,
  Ban,
  ChefHat,
  CreditCard,
  ReceiptText,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../../lib/supabase';
import {
  formatDateTime,
  formatRupiah,
  getBayarStatusMeta,
  getPesananStatusMeta,
  getTodayDateString,
  translateSupabaseError,
} from '../../utils/format';
import StaffLayout from '../../components/layout/StaffLayout';
import StatusBadge from '../../components/ui/StatusBadge';
import { KpiSkeletonGrid, TableSkeleton } from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import { ensureOrderSyncConnected, subscribeOrderSync } from '../../utils/realtimeSync';

export default function AdminDashboardPage() {
  const [kpi, setKpi] = useState({
    omzetHariIni: 0,
    transaksiHariIni: 0,
    pesananAktif: 0,
    mejaTerisi: 0,
    totalMejaAktif: 0,
    batalHariIni: 0,
  });
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const inFlightRef = useRef(false);
  const pendingRefetchRef = useRef(false);

  useEffect(() => {
    document.title = `Dashboard Admin | ${BRAND.name}`;
  }, []);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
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

    const today = getTodayDateString();

    try {
      await supabase.rpc('check_lazy_expiration');

      const [salesRes, activeRes, mejaRes, cancelRes, recentRes] = await Promise.all([
        supabase
          .from('v_laporan_penjualan_harian')
          .select('tanggal, jumlah_transaksi, omzet_bersih')
          .eq('tanggal', today)
          .maybeSingle(),
        supabase
          .from('pesanan')
          .select('id', { count: 'exact', head: true })
          .in('status_pesanan', ['Menunggu Pembayaran', 'Dibayar', 'Diproses', 'Siap', 'Diantar']),
        supabase.from('meja').select('id, status').eq('is_active', true),
        supabase
          .from('pesanan')
          .select('id', { count: 'exact', head: true })
          .eq('tanggal', today)
          .eq('status_pesanan', 'Dibatalkan'),
        supabase
          .from('pesanan')
          .select(
            'id, kode_pesanan, nama_pelanggan, total, status_pesanan, status_bayar, created_at, sesi_meja(meja(nomor_meja))'
          )
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      if (salesRes.error) throw salesRes.error;
      if (activeRes.error) throw activeRes.error;
      if (mejaRes.error) throw mejaRes.error;
      if (cancelRes.error) throw cancelRes.error;
      if (recentRes.error) throw recentRes.error;

      const mejaList = mejaRes.data || [];
      setKpi({
        omzetHariIni: Number(salesRes.data?.omzet_bersih || 0),
        transaksiHariIni: Number(salesRes.data?.jumlah_transaksi || 0),
        pesananAktif: Number(activeRes.count || 0),
        mejaTerisi: mejaList.filter((m) => m.status === 'terisi').length,
        totalMejaAktif: mejaList.length,
        batalHariIni: Number(cancelRes.count || 0),
      });
      setRecentOrders(recentRes.data || []);
      setError('');
    } catch (err) {
      if (!silent) {
        setError(translateSupabaseError(err, 'Gagal memuat ringkasan operasional bistro.'));
      }
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
      if (pendingRefetchRef.current) {
        pendingRefetchRef.current = false;
        loadDashboard({ silent: true });
      }
    }
  }, []);

  useEffect(() => {
    loadDashboard({ silent: false });
  }, [loadDashboard]);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    const unsubscribe = subscribeOrderSync(() => {
      loadDashboard({ silent: true });
    });
    const handleResume = () => {
      if (!document.hidden) {
        ensureOrderSyncConnected();
        loadDashboard({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [loadDashboard]);

  return (
    <StaffLayout
      title="Ringkasan Operasional Admin"
      subtitle="Pantau omzet bersih hari ini (tanpa refund), antrean pesanan aktif, keterisian meja, dan akses cepat seluruh divisi."
      actions={
        <button
          type="button"
          onClick={() => loadDashboard({ silent: false })}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Segarkan
        </button>
      }
    >
      {loading && (
        <div className="space-y-6">
          <KpiSkeletonGrid count={4} />
          <TableSkeleton rows={5} columns={5} />
        </div>
      )}

      {!loading && error && (
        <ErrorState
          title="Ringkasan admin gagal dimuat"
          message={error}
          onRetry={() => loadDashboard({ silent: false })}
        />
      )}

      {!loading && !error && (
        <div className="space-y-6">
          <section
            aria-label="Indikator operasional hari ini"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Link
              to="/admin/reports"
              className="block rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm transition-colors hover:bg-[#FAF7F2]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#6B5B53]">Omzet Bersih Hari Ini</p>
                <Wallet className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-[#2C1E1A] tabular-nums">
                {formatRupiah(kpi.omzetHariIni)}
              </p>
              <p className="mt-1.5 text-xs text-[#6B5B53] tabular-nums">
                {kpi.transaksiHariIni} pembayaran lunas (tanpa refund)
              </p>
            </Link>

            <Link
              to="/kasir"
              className="block rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm transition-colors hover:bg-[#FAF7F2]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#6B5B53]">Pesanan Aktif</p>
                <CreditCard className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-[#2C1E1A] tabular-nums">
                {kpi.pesananAktif}
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#9A4929]">
                Buka antrean Kasir &amp; Dapur
              </p>
            </Link>

            <Link
              to="/admin/tables"
              className="block rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm transition-colors hover:bg-[#FAF7F2]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#6B5B53]">Meja Terisi</p>
                <Armchair className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-[#2C1E1A] tabular-nums">
                {kpi.mejaTerisi} / {kpi.totalMejaAktif}
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#9A4929]">Kelola Meja &amp; QR Code</p>
            </Link>

            <Link
              to="/admin/reports"
              className="block rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm transition-colors hover:bg-[#FAF7F2]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#6B5B53]">Pembatalan Hari Ini</p>
                <Ban className="h-4 w-4 text-[#991B1B]" aria-hidden="true" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-[#2C1E1A] tabular-nums">
                {kpi.batalHariIni}
              </p>
              <p className="mt-1.5 text-xs text-[#6B5B53]">Lihat rekap batal &amp; refund</p>
            </Link>
          </section>

          <section className="rounded-xl border border-[#E8E1D5] bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E1D5] px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-[#2C1E1A]">Pesanan Terbaru</h2>
                <p className="text-xs text-[#6B5B53]">
                  6 pesanan terakhir yang masuk melalui QR Code meja.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/dapur"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-3.5 text-xs font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
                >
                  <ChefHat className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
                  Layar Dapur
                </Link>
                <Link
                  to="/kasir"
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-[#B85C38] px-4 text-xs font-semibold text-white hover:bg-[#9A4929]"
                >
                  Buka Kasir
                </Link>
              </div>
            </div>

            {recentOrders.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={ReceiptText}
                  title="Belum ada pesanan tercatat"
                  description="Pesanan tamu yang masuk melalui QR Code meja akan tampil otomatis di sini."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E8E1D5] bg-[#F3EDE2] text-xs font-semibold text-[#6B5B53]">
                      <th className="px-5 py-3">Kode &amp; Waktu</th>
                      <th className="px-5 py-3">Meja &amp; Pelanggan</th>
                      <th className="px-5 py-3">Status Pesanan</th>
                      <th className="px-5 py-3">Pembayaran</th>
                      <th className="px-5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E1D5]">
                    {recentOrders.map((order) => {
                      const statusMeta = getPesananStatusMeta(order.status_pesanan);
                      const bayarMeta = getBayarStatusMeta(order.status_bayar);
                      return (
                        <tr key={order.id} className="hover:bg-[#FAF7F2]">
                          <td className="px-5 py-3.5 tabular-nums">
                            <p className="font-bold text-[#2C1E1A]">{order.kode_pesanan}</p>
                            <p className="text-xs text-[#6B5B53]">
                              {formatDateTime(order.created_at)}
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-[#2C1E1A]">
                              Meja {order.sesi_meja?.meja?.nomor_meja || '-'}
                            </p>
                            <p className="text-xs text-[#6B5B53]">{order.nama_pelanggan}</p>
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusBadge label={bayarMeta.label} tone={bayarMeta.tone} />
                          </td>
                          <td className="px-5 py-3.5 text-right font-bold text-[#2C1E1A] tabular-nums">
                            {formatRupiah(order.total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </StaffLayout>
  );
}
