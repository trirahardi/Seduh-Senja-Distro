import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { BRAND } from '../../config/brand';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  formatDateTime,
  getRoleLabel,
  STAFF_ROLES,
  translateSupabaseError,
} from '../../utils/format';
import StaffLayout from '../../components/layout/StaffLayout';
import StatusBadge from '../../components/ui/StatusBadge';
import { TableSkeleton } from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import EmptyState from '../../components/ui/EmptyState';
import ConfirmModal from '../../components/ui/ConfirmModal';

export default function AdminStaffPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [deactivateTarget, setDeactivateTarget] = useState(null);

  useEffect(() => {
    document.title = `Manajemen Akun Staf | ${BRAND.name}`;
  }, []);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError('');

    if (!isSupabaseConfigured) {
      setError(SUPABASE_CONFIG_ERROR);
      setLoading(false);
      return;
    }

    try {
      const { data, error: fetchError } = await supabase
        .from('users')
        .select('id, nama, email, role, is_active, created_at')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setStaffList(data || []);
    } catch (err) {
      setError(translateSupabaseError(err, 'Gagal memuat daftar akun staf.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  async function handleRoleChange(staff, nextRole) {
    if (staff.role === nextRole) return;
    if (staff.id === user?.id && nextRole !== 'admin') {
      showToast('Anda tidak dapat menurunkan peran akun Admin yang sedang digunakan.', 'warning');
      return;
    }

    setBusyId(`role-${staff.id}`);
    try {
      const { error: updateError } = await supabase
        .from('users')
        .update({ role: nextRole })
        .eq('id', staff.id);

      if (updateError) throw updateError;
      showToast(`Peran ${staff.nama} diubah menjadi ${getRoleLabel(nextRole)}.`, 'success');
      await loadStaff();
    } catch (err) {
      showToast(translateSupabaseError(err, 'Gagal mengubah peran staf.'), 'error');
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleActive(staff, nextActive) {
    if (staff.id === user?.id && !nextActive) {
      showToast('Anda tidak dapat menonaktifkan akun Anda sendiri.', 'warning');
      return;
    }

    setBusyId(`active-${staff.id}`);
    try {
      const { error: updateError } = await supabase
        .from('users')
        .update({ is_active: nextActive })
        .eq('id', staff.id);

      if (updateError) throw updateError;
      showToast(
        nextActive
          ? `${staff.nama} diaktifkan sebagai ${getRoleLabel(staff.role)}.`
          : `${staff.nama} dinonaktifkan.`,
        nextActive ? 'success' : 'info'
      );
      setDeactivateTarget(null);
      await loadStaff();
    } catch (err) {
      showToast(translateSupabaseError(err, 'Gagal mengubah status aktif akun staf.'), 'error');
    } finally {
      setBusyId('');
    }
  }

  return (
    <StaffLayout
      title="Manajemen Akun Staf"
      subtitle="Atur pembagian peran Admin, Kasir, Dapur, dan Pelayan serta status aktif setiap akun staf."
      actions={
        <button
          type="button"
          onClick={loadStaff}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8E1D5] bg-white px-4 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Segarkan
        </button>
      }
    >
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] p-4 text-sm text-[#075985]">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">
          Akun staf baru yang masuk pertama kali melalui Google OAuth otomatis tercatat dengan
          status <strong>Nonaktif (Menunggu Persetujuan)</strong>. Tetapkan peran operasionalnya
          (Admin, Kasir, Dapur, atau Pelayan) lalu aktifkan saklar status di bawah ini agar akun
          tersebut dapat mengakses sistem.
        </p>
      </div>

      {loading && <TableSkeleton rows={5} columns={5} />}

      {!loading && error && (
        <ErrorState title="Daftar akun staf gagal dimuat" message={error} onRetry={loadStaff} />
      )}

      {!loading && !error && staffList.length === 0 && (
        <EmptyState
          icon={Users}
          title="Belum ada akun staf terdaftar"
          description="Akun staf yang masuk ke aplikasi akan tercatat otomatis di tabel public.users."
        />
      )}

      {!loading && !error && staffList.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#E8E1D5] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E1D5] bg-[#F3EDE2] text-xs font-semibold text-[#6B5B53]">
                  <th className="px-5 py-3">Nama &amp; Email</th>
                  <th className="px-5 py-3">Terdaftar</th>
                  <th className="px-5 py-3">Peran Operasional</th>
                  <th className="px-5 py-3">Status Akun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E1D5]">
                {staffList.map((staff) => {
                  const isSelf = staff.id === user?.id;
                  const isUpdatingRole = busyId === `role-${staff.id}`;
                  const isUpdatingActive = busyId === `active-${staff.id}`;

                  return (
                    <tr key={staff.id} className="hover:bg-[#FAF7F2]">
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-[#2C1E1A]">{staff.nama}</p>
                          {isSelf && <StatusBadge label="Akun Anda" tone="info" />}
                          {!staff.is_active && (
                            <StatusBadge label="Menunggu Aktivasi" tone="warning" />
                          )}
                        </div>
                        <p className="text-xs text-[#6B5B53]">{staff.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#6B5B53] tabular-nums">
                        {formatDateTime(staff.created_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <label htmlFor={`role-select-${staff.id}`} className="sr-only">
                          Peran untuk {staff.nama}
                        </label>
                        <select
                          id={`role-select-${staff.id}`}
                          disabled={isSelf || isUpdatingRole}
                          value={staff.role}
                          onChange={(e) => handleRoleChange(staff, e.target.value)}
                          className="min-h-[44px] rounded-lg border border-[#E8E1D5] bg-white px-3 text-sm font-semibold text-[#2C1E1A] disabled:bg-[#F3EDE2] disabled:text-[#6B5B53]"
                        >
                          {STAFF_ROLES.map((roleOpt) => (
                            <option key={roleOpt} value={roleOpt}>
                              {getRoleLabel(roleOpt)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={staff.is_active}
                          aria-label={`Ubah status aktif untuk ${staff.nama}`}
                          disabled={isSelf || isUpdatingActive}
                          onClick={() => {
                            if (staff.is_active) {
                              setDeactivateTarget(staff);
                            } else {
                              handleToggleActive(staff, true);
                            }
                          }}
                          className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                            staff.is_active
                              ? 'border-[#B7DFC2] bg-[#E6F4EA] text-[#1E5631]'
                              : 'border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                              staff.is_active ? 'bg-[#1E5631]' : 'bg-[#991B1B]/60'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 translate-y-0.5 rounded-full bg-white transition-transform ${
                                staff.is_active ? 'translate-x-4.5' : 'translate-x-0.5'
                              }`}
                            />
                          </span>
                          <span>{staff.is_active ? 'Aktif' : 'Nonaktif'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        title={`Nonaktifkan akun ${deactivateTarget?.nama || ''}?`}
        description="Staf yang dinonaktifkan langsung kehilangan akses ke halaman kasir, dapur, pelayan, dan admin hingga diaktifkan kembali."
        confirmLabel="Ya, Nonaktifkan"
        loading={busyId === `active-${deactivateTarget?.id}`}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) handleToggleActive(deactivateTarget, false);
        }}
      />
    </StaffLayout>
  );
}
