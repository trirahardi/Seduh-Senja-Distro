export const STAFF_ROLES = ['admin', 'kasir', 'dapur', 'pelayan'];

export function getDefaultRouteForRole(role) {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'kasir':
      return '/kasir';
    case 'dapur':
      return '/dapur';
    case 'pelayan':
      return '/pelayan';
    default:
      return '/login';
  }
}

export function getRoleLabel(role) {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'kasir':
      return 'Kasir';
    case 'dapur':
      return 'Dapur';
    case 'pelayan':
      return 'Pelayan';
    default:
      return role || 'Staf';
  }
}

export function formatRupiah(value) {
  const num = Number(value) || 0;
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
}

export function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString.includes('T') ? dateString : `${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return `${new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)} WIB`;
}

export function formatShortTime(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return `${new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)} WIB`;
}

export function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatCountdown(expiredAt, nowMs) {
  if (!expiredAt) return null;
  const targetMs = new Date(expiredAt).getTime();
  if (Number.isNaN(targetMs)) return null;
  const remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');
  return { remainingSec, formatted: `${mins}:${secs}` };
}

export function formatElapsedDuration(startDateString, nowMs = Date.now()) {
  if (!startDateString) return null;
  const startMs = new Date(startDateString).getTime();
  if (Number.isNaN(startMs)) return null;

  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const totalMinutes = Math.floor(elapsedSec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const secs = elapsedSec % 60;

  const label =
    hours > 0
      ? `${hours} jam ${String(mins).padStart(2, '0')} mnt`
      : `${String(mins).padStart(2, '0')} mnt ${String(secs).padStart(2, '0')} dtk`;

  let urgency = 'normal';
  if (totalMinutes >= 20) {
    urgency = 'danger';
  } else if (totalMinutes >= 10) {
    urgency = 'warning';
  }

  return { elapsedSec, totalMinutes, label, urgency };
}

export function getPesananStatusMeta(status) {
  switch (status) {
    case 'Menunggu Pembayaran':
      return { label: 'Menunggu Pembayaran', tone: 'warning' };
    case 'Dibayar':
      return { label: 'Dibayar', tone: 'success' };
    case 'Diproses':
      return { label: 'Diproses Dapur', tone: 'warning' };
    case 'Siap':
      return { label: 'Siap Diantar', tone: 'success' };
    case 'Diantar':
      return { label: 'Sudah Diantar', tone: 'info' };
    case 'Selesai':
      return { label: 'Selesai', tone: 'success' };
    case 'Dibatalkan':
      return { label: 'Dibatalkan', tone: 'danger' };
    case 'Kedaluwarsa':
      return { label: 'Kedaluwarsa', tone: 'danger' };
    default:
      return { label: status || '-', tone: 'neutral' };
  }
}

export function getBayarStatusMeta(status) {
  switch (status) {
    case 'belum_bayar':
      return { label: 'Belum Bayar', tone: 'warning' };
    case 'sebagian':
      return { label: 'Perlu Bayar Tambahan', tone: 'warning' };
    case 'lunas':
      return { label: 'Lunas', tone: 'success' };
    case 'refund':
      return { label: 'Refund', tone: 'danger' };
    default:
      return { label: status || '-', tone: 'neutral' };
  }
}

export function getItemStatusMeta(status) {
  switch (status) {
    case 'menunggu_bayar':
      return { label: 'Menunggu Bayar', tone: 'warning' };
    case 'antre_dapur':
      return { label: 'Antre Dapur', tone: 'info' };
    case 'diproses':
      return { label: 'Dimasak', tone: 'warning' };
    case 'siap':
      return { label: 'Siap Diantar', tone: 'success' };
    case 'diantar':
      return { label: 'Diantar', tone: 'info' };
    case 'dibatalkan':
      return { label: 'Dibatalkan', tone: 'danger' };
    case 'kedaluwarsa':
      return { label: 'Kedaluwarsa', tone: 'danger' };
    default:
      return { label: status || '-', tone: 'neutral' };
  }
}

export function getMejaStatusMeta(status) {
  if (status === 'terisi') {
    return { label: 'Terisi', tone: 'danger' };
  }
  return { label: 'Kosong', tone: 'success' };
}

export function translateSupabaseError(error, fallback = 'Terjadi kendala saat memproses permintaan.') {
  if (!error) return fallback;
  const raw = typeof error === 'string' ? error : error.message || '';
  const msg = raw.toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return 'Email atau kata sandi belum sesuai. Periksa kembali lalu coba lagi.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email akun ini belum terverifikasi di Supabase.';
  }
  if (msg.includes('access_denied') || msg.includes('user cancelled') || msg.includes('canceled')) {
    return 'Proses masuk dengan Google dibatalkan. Silakan coba lagi.';
  }
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) {
    return 'Login Google belum diaktifkan di pengaturan Authentication dashboard Supabase.';
  }
  if (msg.includes('bad_oauth_state') || msg.includes('invalid_grant') || msg.includes('oauth')) {
    return 'Sesi autentikasi Google tidak valid atau telah kedaluwarsa. Silakan ulangi.';
  }
  if (msg.includes('row-level security')) {
    return 'Peran akun Anda tidak memiliki izin untuk melakukan aksi ini.';
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror')) {
    return 'Tidak dapat terhubung ke server Supabase. Periksa koneksi internet dan konfigurasi .env Anda.';
  }
  if (msg.includes('duplicate key')) {
    return 'Data yang sama sudah terdaftar di database. Gunakan nilai yang berbeda.';
  }
  if (msg.includes('foreign key') || msg.includes('violates foreign key')) {
    return 'Data masih digunakan oleh transaksi lain. Gunakan status nonaktif (soft delete) sebagai gantinya.';
  }

  return raw || fallback;
}
