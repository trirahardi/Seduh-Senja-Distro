import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import GuestLayout from './components/layout/GuestLayout';

import HomePage from './pages/HomePage';
import OrderQrPage from './pages/OrderQrPage';
import OrderStatusPage from './pages/OrderStatusPage';
import LoginPage from './pages/LoginPage';
import AuthCallbackPage from './pages/AuthCallbackPage';

const CashierPage = lazy(() => import('./pages/staff/CashierPage'));
const KitchenPage = lazy(() => import('./pages/staff/KitchenPage'));
const WaiterPage = lazy(() => import('./pages/staff/WaiterPage'));

const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminMenusPage = lazy(() => import('./pages/admin/AdminMenusPage'));
const AdminTablesQrPage = lazy(() => import('./pages/admin/AdminTablesQrPage'));
const AdminStaffPage = lazy(() => import('./pages/admin/AdminStaffPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-label="Memuat halaman"
      className="flex min-h-[60dvh] items-center justify-center bg-[#FAF7F2] px-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#E8E1D5] bg-white p-6 text-center">
        <div className="mx-auto h-5 w-40 animate-pulse rounded bg-[#F3EDE2]" />
        <p className="mt-3 text-sm text-[#6B5B53]">Memuat halaman...</p>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <GuestLayout>
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <p className="text-sm font-bold text-[#9A4929] tabular-nums">404</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#2C1E1A]">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 text-sm text-[#6B5B53]">
          Alamat yang Anda buka tidak tersedia di aplikasi ini.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-[#B85C38] px-5 text-sm font-semibold text-white hover:bg-[#9A4929]"
          >
            Kembali ke Beranda
          </Link>
          <Link
            to="/login"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E8E1D5] bg-white px-5 text-sm font-semibold text-[#2C1E1A] hover:bg-[#F3EDE2]"
          >
            Masuk Staf
          </Link>
        </div>
      </div>
    </GuestLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/pesan" element={<OrderQrPage />} />
              <Route path="/status" element={<OrderStatusPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />

              <Route
                path="/kasir"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'kasir']}>
                    <CashierPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dapur"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'dapur']}>
                    <KitchenPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pelayan"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'pelayan']}>
                    <WaiterPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/menus"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminMenusPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/tables"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminTablesQrPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/staff"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminStaffPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/reports"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminReportsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
