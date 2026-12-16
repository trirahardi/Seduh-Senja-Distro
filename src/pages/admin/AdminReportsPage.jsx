import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../../lib/supabase';
import { useToast } from '../../contexts/ToastContext';
import {
  formatDate,
  formatRupiah,
  getDateDaysAgo,
  getTodayDateString,
  translateSupabaseError,
} from '../../utils/format';
import { downloadSalesReportExcel, downloadSalesReportPdf } from '../../utils/pdfExport';
import StaffLayout from '../../components/layout/StaffLayout';
import StatusBadge from '../../components/ui/StatusBadge';
import { KpiSkeletonGrid, TableSkeleton } from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

function buildLastSevenDaysList() {
  const list = [];
  for (let i = 6; i >= 0; i -= 1) {
    list.push(getDateDaysAgo(i));
  }
  return list;
}

async function fetchBestSellersFallback(startDate, endDate, limit = 8) {
  let query = supabase
    .from('detail_pesanan')
    .select(
      'menu_id, jumlah, subtotal, status_item, menu(nama, harga, kategori(nama_kategori)), pesanan!inner(status_pesanan), pembayaran!inner(status_pembayaran, waktu_bayar)'
    )
    .eq('pembayaran.status_pembayaran', 'lunas')
    .in('status_item', ['antre_dapur', 'diproses', 'siap', 'diantar'])
    .in('pesanan.status_pesanan', ['Dibayar', 'Diproses', 'Siap', 'Diantar', 'Selesai']);

  if (startDate) query = query.gte('pembayaran.waktu_bayar', `${startDate}T00:00:00+07:00`);
  if (endDate) query = query.lte('pembayaran.waktu_bayar', `${endDate}T23:59:59.999+07:00`);

  const { data, error } = await query;
  if (error) throw error;

  const grouped = new Map();
  (data || []).forEach((row) => {
    const key = row.menu_id;
    const prev = grouped.get(key) || {
      menu_id: row.menu_id,
      nama_menu: row.menu?.nama || `Menu #${row.menu_id}`,
      nama_kategori: row.menu?.kategori?.nama_kategori || '-',
      harga: Number(row.menu?.harga || 0),
      total_terjual: 0,
      total_omzet: 0,
    };
    prev.total_terjual += Number(row.jumlah || 0);
    prev.total_omzet += Number(row.subtotal || 0);
    grouped.set(key, prev);
  });

  return Array.from(grouped.values())
    .sort((a, b) => {
      if (b.total_terjual !== a.total_terjual) return b.total_terjual - a.total_terjual;
      if (b.total_omzet !== a.total_omzet) return b.total_omzet - a.total_omzet;
      return a.nama_menu.localeCompare(b.nama_menu, 'id');
    })
    .slice(0, limit);
}

export default function AdminReportsPage() {
  const { showToast } = useToast();
  const today = getTodayDateString();

  const [startDate, setStartDate] = useState(getDateDaysAgo(29));
  const [endDate, setEndDate] = useState(today);

  const [dailySales, setDailySales] = useState([]);
  const [sevenDayRaw, setSevenDayRaw] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [cancelledOrders, setCancelledOrders] = useState([]);
  const [refundTotal, setRefundTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = `Laporan Penjualan | ${BRAND.name}`;
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');

    if (!isSupabaseConfigured) {
      setError(SUPABASE_CONFIG_ERROR);
      setLoading(false);
      return;
    }

    const sevenDaysStart = getDateDaysAgo(6);

    try {
      let salesQuery = supabase
        .from('v_laporan_penjualan_harian')
        .select('tanggal, jumlah_pesanan, jumlah_transaksi, omzet_bersih, total_tunai, total_non_tunai')
        .order('tanggal', { ascending: false });

      if (startDate) salesQuery = salesQuery.gte('tanggal', startDate);
      if (endDate) salesQuery = salesQuery.lte('tanggal', endDate);

      let cancelQuery = supabase
        .from('pesanan')
        .select('id, kode_pesanan, nama_pelanggan, tanggal, total, status_bayar, alasan_batal')
        .eq('status_pesanan', 'Dibatalkan')
        .order('created_at', { ascending: false });

      if (startDate) cancelQuery = cancelQuery.gte('tanggal', startDate);
      if (endDate) cancelQuery = cancelQuery.lte('tanggal', endDate);

      let refundQuery = supabase
        .from('pembayaran')
        .select('total_tagihan, waktu_bayar')
        .eq('status_pembayaran', 'refund');

      if (startDate) refundQuery = refundQuery.gte('waktu_bayar', `${startDate}T00:00:00+07:00`);
      if (endDate) refundQuery = refundQuery.lte('waktu_bayar', `${endDate}T23:59:59.999+07:00`);

      const [salesRes, sevenRes, bestRes, cancelRes, refundRes] = await Promise.all([
        salesQuery,
        supabase
          .from('v_laporan_penjualan_harian')
          .select('tanggal, omzet_bersih')
          .gte('tanggal', sevenDaysStart)
          .lte('tanggal', today),
        supabase.rpc('get_best_selling_menus', {
          p_start_date: startDate || null,
          p_end_date: endDate || null,
          p_limit: 8,
        }),
        cancelQuery,
        refundQuery,
      ]);

      if (salesRes.error) throw salesRes.error;
      if (sevenRes.error) throw sevenRes.error;
      if (cancelRes.error) throw cancelRes.error;
      if (refundRes.error) throw refundRes.error;

      let resolvedBestSellers = [];
      if (bestRes.error) {
        const isMissingRpc =
          bestRes.error.code === 'PGRST202' ||
          String(bestRes.error.message || '').includes('get_best_selling_menus');
        if (isMissingRpc) {
          resolvedBestSellers = await fetchBestSellersFallback(startDate, endDate, 8);
        } else {
          throw bestRes.error;
        }
      } else {
        resolvedBestSellers = bestRes.data || [];
      }

      setDailySales(salesRes.data || []);
      setSevenDayRaw(sevenRes.data || []);
      setBestSellers(resolvedBestSellers);
      setCancelledOrders(cancelRes.data || []);
      setRefundTotal(
        (refundRes.data || []).reduce((sum, row) => sum + Number(row.total_tagihan || 0), 0)
      );
    } catch (err) {
      setError(translateSupabaseError(err, 'Gagal memuat laporan penjualan.'));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, today]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const summary = useMemo(() => {
    const omzetBersih = dailySales.reduce((sum, r) => sum + Number(r.omzet_bersih || 0), 0);
    const jumlahTransaksi = dailySales.reduce(
      (sum, r) => sum + Number(r.jumlah_transaksi || 0),
      0
    );
    const totalTunai = dailySales.reduce((sum, r) => sum + Number(r.total_tunai || 0), 0);
    const totalNonTunai = dailySales.reduce((sum, r) => sum + Number(r.total_non_tunai || 0), 0);
    return {
      omzetBersih,
      jumlahTransaksi,
      totalTunai,
      totalNonTunai,
      jumlahBatal: cancelledOrders.length,
      totalRefund: refundTotal,
    };
  }, [dailySales, cancelledOrders.length, refundTotal]);

  const chartData = useMemo(() => {
    const dateList = buildLastSevenDaysList();
    const revenueByDate = new Map(
      sevenDayRaw.map((row) => [row.tanggal, Number(row.omzet_bersih || 0)])
    );

    return {
      labels: dateList.map((d) => formatDate(d)),
      datasets: [
        {
          label: 'Omzet Bersih (Rp)',
          data: dateList.map((d) => revenueByDate.get(d) || 0),
          backgroundColor: '#B85C38',
          hoverBackgroundColor: '#9A4929',
          borderRadius: 6,
          maxBarThickness: 40,
        },
      ],
    };
  }, [sevenDayRaw]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#2C1E1A',
          titleColor: '#FAF7F2',
          bodyColor: '#FAF7F2',
          callbacks: {
            label: (ctx) => ` ${formatRupiah(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#6B5B53', font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: '#E8E1D5' },
          ticks: {
            color: '#6B5B53',
            font: { size: 11 },
            callback: (val) => formatRupiah(val),
          },
        },
      },
    }),
    []
  );

  function handleExportPdf() {
    downloadSalesReportPdf({
      startDate,
      endDate,
      summary,
      dailyRows: dailySales,
      bestSellers,
      cancelledRows: cancelledOrders,
    });
    showToast('Laporan penjualan PDF berhasil diunduh.', 'success');
  }

  function handleExportExcel() {
    downloadSalesReportExcel({
      startDate,
      endDate,
      summary,
      dailyRows: dailySales,
      bestSellers,
      cancelledRows: cancelledOrders,
    });
    showToast('Laporan penjualan Excel (.xlsx) berhasil diunduh.', 'success');
  }

  return (
    <StaffLayout
      title="Laporan Penjualan"
      subtitle="Omzet bersih mengecualikan transaksi refund, dilengkapi tren 7 hari terakhir, menu terlaris, serta ekspor PDF & Excel."
      actions={
        <>
          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Segarkan
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2] disabled:opacity-50"
          >
            <FileText className="h-4 w-4 text-[#9A4929]" aria-hidden="true" />
            Ekspor PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B85C38] px-4 text-sm font-semibold text-white hover:bg-[#9A4929] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Ekspor Excel (.xlsx)
          </button>
        </>
      }
    >
      <section className="mb-6 rounded-xl border border-[#E8E1D5] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rep-start" className="block text-xs font-semibold text-[#2C1E1A]">
                Dari Tanggal
              </label>
              <input
                id="rep-start"
                type="date"
                value={startDate}
                max={endDate || today}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white px-3 text-sm text-[#2C1E1A]"
              />
            </div>
            <div>
              <label htmlFor="rep-end" className="block text-xs font-semibold text-[#2C1E1A]">
                Sampai Tanggal
              </label>
              <input
                id="rep-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                max={today}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#E8E1D5] bg-white px-3 text-sm text-[#2C1E1A]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Hari Ini', start: today, end: today },
              { label: '7 Hari', start: getDateDaysAgo(6), end: today },
              { label: '30 Hari', start: getDateDaysAgo(29), end: today },
              { label: 'Semua', start: '', end: '' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setStartDate(preset.start);
                  setEndDate(preset.end);
                }}
                className="min-h-[44px] rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] px-3.5 text-xs font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {loading && (
        <div className="space-y-6">
          <KpiSkeletonGrid count={4} />
          <TableSkeleton rows={5} columns={4} />
        </div>
      )}

      {!loading && error && (
        <ErrorState
          title="Laporan penjualan gagal dimuat"
          message={error}
          onRetry={loadReports}
        />
      )}

      {!loading && !error && (
        <div className="space-y-6">
          <section
            aria-label="Ringkasan omzet dan refund"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-[#6B5B53]">Omzet Bersih (Tanpa Refund)</p>
              <p className="mt-2 text-2xl font-bold text-[#2C1E1A] tabular-nums">
                {formatRupiah(summary.omzetBersih)}
              </p>
              <p className="mt-1 text-xs text-[#6B5B53] tabular-nums">
                {summary.jumlahTransaksi} pembayaran lunas
              </p>
            </div>

            <div className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-[#6B5B53]">Tunai vs Non-Tunai</p>
              <p className="mt-2 text-sm font-bold text-[#2C1E1A] tabular-nums">
                Tunai: {formatRupiah(summary.totalTunai)}
              </p>
              <p className="mt-1 text-sm font-bold text-[#2C1E1A] tabular-nums">
                Non-Tunai: {formatRupiah(summary.totalNonTunai)}
              </p>
            </div>

            <div className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-[#6B5B53]">Pesanan Dibatalkan</p>
              <p className="mt-2 text-2xl font-bold text-[#991B1B] tabular-nums">
                {summary.jumlahBatal}
              </p>
              <p className="mt-1 text-xs text-[#6B5B53]">Pada rentang tanggal dipilih</p>
            </div>

            <div className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-[#6B5B53]">Total Nominal Refund</p>
              <p className="mt-2 text-2xl font-bold text-[#991B1B] tabular-nums">
                {formatRupiah(summary.totalRefund)}
              </p>
              <p className="mt-1 text-xs text-[#6B5B53]">Dikecualikan dari omzet bersih</p>
            </div>
          </section>

          <section className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-base font-bold text-[#2C1E1A]">
                Tren Omzet Bersih 7 Hari Terakhir (Tanpa Refund)
              </h2>
              <p className="text-xs text-[#6B5B53]">
                Akumulasi pembayaran lunas harian dalam 7 hari kalender terakhir.
              </p>
            </div>
            <div className="h-64 w-full">
              <Bar data={chartData} options={chartOptions} />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-[#E8E1D5] bg-white shadow-sm lg:col-span-7">
              <div className="border-b border-[#E8E1D5] px-5 py-4">
                <h2 className="text-base font-bold text-[#2C1E1A]">Rekap Penjualan Harian</h2>
                <p className="text-xs text-[#6B5B53]">
                  Sumber: view v_laporan_penjualan_harian (pembayaran lunas).
                </p>
              </div>
              {dailySales.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={BarChart3}
                    title="Belum ada penjualan lunas pada rentang ini"
                    description="Transaksi pembayaran yang dikonfirmasi kasir akan muncul di tabel ini."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E1D5] bg-[#F3EDE2] text-xs font-semibold text-[#6B5B53]">
                        <th className="px-5 py-3">Tanggal</th>
                        <th className="px-5 py-3 text-right">Transaksi</th>
                        <th className="px-5 py-3 text-right">Tunai</th>
                        <th className="px-5 py-3 text-right">Non-Tunai</th>
                        <th className="px-5 py-3 text-right">Omzet Bersih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E1D5]">
                      {dailySales.map((row) => (
                        <tr key={row.tanggal} className="hover:bg-[#FAF7F2]">
                          <td className="px-5 py-3 font-semibold text-[#2C1E1A]">
                            {formatDate(row.tanggal)}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums">
                            {row.jumlah_transaksi}
                          </td>
                          <td className="px-5 py-3 text-right text-xs text-[#6B5B53] tabular-nums">
                            {formatRupiah(row.total_tunai)}
                          </td>
                          <td className="px-5 py-3 text-right text-xs text-[#6B5B53] tabular-nums">
                            {formatRupiah(row.total_non_tunai)}
                          </td>
                          <td className="px-5 py-3 text-right font-bold text-[#2C1E1A] tabular-nums">
                            {formatRupiah(row.omzet_bersih)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#E8E1D5] bg-white p-5 shadow-sm lg:col-span-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#E8E1D5] pb-4">
                <div>
                  <h2 className="text-base font-bold text-[#2C1E1A]">Menu Terlaris</h2>
                  <p className="text-xs text-[#6B5B53]">
                    Mengikuti rentang tanggal dipilih (pembayaran lunas, tanpa refund).
                  </p>
                </div>
                <TrendingUp className="h-5 w-5 text-[#9A4929]" aria-hidden="true" />
              </div>

              {bestSellers.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={TrendingUp}
                    title="Belum ada data menu terlaris"
                    description="Peringkat akan terisi otomatis setelah ada transaksi dibayar."
                  />
                </div>
              ) : (
                <ol className="mt-4 space-y-3">
                  {bestSellers.map((item, idx) => (
                    <li
                      key={item.menu_id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#FAF7F2] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F3EDE2] text-xs font-bold text-[#2C1E1A] tabular-nums">
                            {idx + 1}
                          </span>
                          <p className="truncate text-sm font-bold text-[#2C1E1A]">
                            {item.nama_menu}
                          </p>
                          {idx === 0 && <StatusBadge label="Terlaris" tone="gold" />}
                        </div>
                        <p className="pl-8 text-xs text-[#6B5B53]">{item.nama_kategori}</p>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-sm font-bold text-[#2C1E1A]">
                          {item.total_terjual} porsi
                        </p>
                        <p className="text-xs text-[#6B5B53]">{formatRupiah(item.total_omzet)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-[#E8E1D5] bg-white shadow-sm">
            <div className="border-b border-[#E8E1D5] px-5 py-4">
              <h2 className="text-base font-bold text-[#2C1E1A]">Rekap Pembatalan &amp; Refund</h2>
              <p className="text-xs text-[#6B5B53]">
                Daftar pesanan yang dibatalkan kasir beserta alasan dan status refund.
              </p>
            </div>
            {cancelledOrders.length === 0 ? (
              <p className="p-5 text-sm text-[#6B5B53]">
                Tidak ada pembatalan atau refund pada rentang tanggal ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E8E1D5] bg-[#F3EDE2] text-xs font-semibold text-[#6B5B53]">
                      <th className="px-5 py-3">Kode &amp; Tanggal</th>
                      <th className="px-5 py-3">Pelanggan</th>
                      <th className="px-5 py-3">Status Bayar</th>
                      <th className="px-5 py-3">Alasan Batal</th>
                      <th className="px-5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E1D5]">
                    {cancelledOrders.map((row) => (
                      <tr key={row.id} className="hover:bg-[#FAF7F2]">
                        <td className="px-5 py-3 tabular-nums">
                          <p className="font-bold text-[#2C1E1A]">{row.kode_pesanan}</p>
                          <p className="text-xs text-[#6B5B53]">{formatDate(row.tanggal)}</p>
                        </td>
                        <td className="px-5 py-3 text-[#2C1E1A]">{row.nama_pelanggan}</td>
                        <td className="px-5 py-3">
                          <StatusBadge
                            label={row.status_bayar === 'refund' ? 'Refund' : 'Belum Bayar'}
                            tone={row.status_bayar === 'refund' ? 'danger' : 'neutral'}
                          />
                        </td>
                        <td className="max-w-xs px-5 py-3 text-xs text-[#6B5B53]">
                          {row.alasan_batal || '-'}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold text-[#2C1E1A] tabular-nums">
                          {formatRupiah(row.total)}
                        </td>
                      </tr>
                    ))}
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
