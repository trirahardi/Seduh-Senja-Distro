export const SESSION_STORAGE_KEY = 'senja_seduh_qr_session_v2';
export const TABLE_SESSION_EVENT = 'senja-table-session-change';

function emitTableSessionChange() {
  try {
    window.dispatchEvent(new Event(TABLE_SESSION_EVENT));
  } catch {
    // Abaikan di lingkungan non-browser.
  }
}

export function readStoredTableSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.session_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredTableSession(sessionData) {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
    emitTableSessionChange();
  } catch {
    // Abaikan jika localStorage dibatasi browser.
  }
}

export function clearStoredTableSession() {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    emitTableSessionChange();
  } catch {
    // Abaikan jika localStorage dibatasi browser.
  }
}
