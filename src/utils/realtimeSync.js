import { isSupabaseConfigured, supabase } from '../lib/supabase';

const SYNC_CHANNEL_NAME = 'bistro-live-sync';
const SYNC_EVENT = 'order_sync';

const eventListeners = new Set();
const statusListeners = new Set();

let sharedChannel = null;
let currentStatus = 'CLOSED';
let hasConnectedOnce = false;
let cleanupTimer = null;

function notifyStatus(status) {
  currentStatus = status;
  statusListeners.forEach((listener) => {
    try {
      listener(status);
    } catch {
      // Abaikan error dari listener status individual.
    }
  });
}

function notifyEvent(payload) {
  eventListeners.forEach((listener) => {
    try {
      listener(payload);
    } catch {
      // Abaikan error dari listener event individual.
    }
  });
}

function ensureSubscribedChannel() {
  if (!isSupabaseConfigured) return null;

  if (cleanupTimer) {
    window.clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }

  if (sharedChannel) {
    return sharedChannel;
  }

  hasConnectedOnce = false;
  notifyStatus('JOINING');

  const channel = supabase.channel(SYNC_CHANNEL_NAME, {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });

  channel
    .on('broadcast', { event: SYNC_EVENT }, ({ payload }) => {
      notifyEvent(payload || {});
    })
    .subscribe((status) => {
      if (sharedChannel !== channel) return;
      const isReconnect = status === 'SUBSCRIBED' && hasConnectedOnce;
      if (status === 'SUBSCRIBED') {
        hasConnectedOnce = true;
      }
      notifyStatus(status);
      if (isReconnect) {
        notifyEvent({ reason: 'reconnected', ts: Date.now() });
      }
    });

  sharedChannel = channel;
  return channel;
}

function scheduleChannelCleanup() {
  if (eventListeners.size > 0 || statusListeners.size > 0) return;
  if (cleanupTimer) window.clearTimeout(cleanupTimer);

  // Tunda sejenak agar transisi rute atau React StrictMode tidak memutus-sambung WebSocket berulang kali.
  cleanupTimer = window.setTimeout(() => {
    cleanupTimer = null;
    if (eventListeners.size > 0 || statusListeners.size > 0) return;
    if (!sharedChannel) return;

    const toRemove = sharedChannel;
    sharedChannel = null;
    hasConnectedOnce = false;
    notifyStatus('CLOSED');
    supabase.removeChannel(toRemove).catch(() => {});
  }, 500);
}

/**
 * Berlangganan sinyal sinkronisasi real-time lintas perangkat (Pelanggan, Kasir, Dapur, Pelayan, Admin).
 * Hanya membawa sinyal invalidasi ringan tanpa data sensitif maupun token sesi.
 */
export function subscribeOrderSync(onEvent, { onStatusChange } = {}) {
  if (!isSupabaseConfigured) {
    onStatusChange?.('UNCONFIGURED');
    return () => {};
  }

  if (typeof onEvent === 'function') {
    eventListeners.add(onEvent);
  }
  if (typeof onStatusChange === 'function') {
    statusListeners.add(onStatusChange);
    onStatusChange(currentStatus);
  }

  ensureSubscribedChannel();

  return () => {
    if (typeof onEvent === 'function') {
      eventListeners.delete(onEvent);
    }
    if (typeof onStatusChange === 'function') {
      statusListeners.delete(onStatusChange);
    }
    scheduleChannelCleanup();
  };
}

/**
 * Pastikan saluran Realtime tersambung kembali saat ponsel kembali online atau layar aktif lagi.
 */
export function ensureOrderSyncConnected() {
  if (!isSupabaseConfigured || eventListeners.size === 0) return;
  if (
    sharedChannel &&
    (currentStatus === 'CHANNEL_ERROR' || currentStatus === 'TIMED_OUT' || currentStatus === 'CLOSED')
  ) {
    const stale = sharedChannel;
    sharedChannel = null;
    supabase.removeChannel(stale).catch(() => {});
    ensureSubscribedChannel();
  }
}

/**
 * Kirim sinyal pembaruan instan setelah RPC database berhasil.
 * Menggunakan WebSocket jika sudah tersambung, atau HTTP Broadcast jika dipanggil dari halaman tanpa langganan aktif.
 */
export async function broadcastOrderSync({ reason, mejaId = null, pesananId = null } = {}) {
  if (!isSupabaseConfigured) return;

  const payload = {
    reason: reason || 'order_updated',
    mejaId: mejaId != null ? Number(mejaId) : null,
    pesananId: pesananId != null ? Number(pesananId) : null,
    ts: Date.now(),
  };

  try {
    const channel = ensureSubscribedChannel();
    if (!channel) return;

    if (currentStatus === 'SUBSCRIBED') {
      await channel.send({
        type: 'broadcast',
        event: SYNC_EVENT,
        payload,
      });
    } else if (typeof channel.httpSend === 'function') {
      await channel.httpSend(SYNC_EVENT, payload);
    } else {
      await channel.send({
        type: 'broadcast',
        event: SYNC_EVENT,
        payload,
      });
    }

    scheduleChannelCleanup();
  } catch {
    // Jangan gagalkan alur transaksi utama jika sinyal broadcast gagal; fallback polling tetap berjalan.
  }
}
