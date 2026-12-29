import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth, isAdminRole } from './contexts/AuthContext';
import { RealtimeProvider } from './contexts/RealtimeContext';

// Layouts
import PublicLayout from './layouts/PublicLayout';
import AdminLayout from './layouts/AdminLayout';

// Public Pages
import LandingPage from './pages/LandingPage';
import SchedulePage from './pages/SchedulePage';
import CheckReservationPage from './pages/CheckReservationPage';
import CheckoutPaymentPage from './pages/CheckoutPaymentPage';

// Admin Pages
import AdminLoginPage from './pages/admin/AdminLoginPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminReservationsPage from './pages/admin/AdminReservationsPage';
import AdminSchedulesPage from './pages/admin/AdminSchedulesPage';
import AdminGroupingPage from './pages/admin/AdminGroupingPage';
import AdminGuidesPage from './pages/admin/AdminGuidesPage';
import AdminExpensesPage from './pages/admin/AdminExpensesPage';
import AdminConfirmationPage from './pages/admin/AdminConfirmationPage';
import AdminPaymentsPage from './pages/admin/AdminPaymentsPage';
import AdminReportsPage from './pages/admin/AdminReportsPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';

function ProtectedRoute({ children }) {
  const { admin, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f7f4]">
        <div className="w-8 h-8 border-4 border-[#247844] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAuthenticated || !isAdminRole(admin?.role)) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <RealtimeProvider>
        <HashRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<PublicLayout><LandingPage /></PublicLayout>} />
          <Route path="/jadwal" element={<PublicLayout><SchedulePage /></PublicLayout>} />
          <Route path="/kapasitas" element={<PublicLayout><SchedulePage /></PublicLayout>} />
          <Route path="/cek-reservasi" element={<PublicLayout><CheckReservationPage /></PublicLayout>} />
          <Route path="/pembayaran/:code" element={<CheckoutPaymentPage />} />

          {/* Admin Login */}
          <Route path="/admin/login" element={<AdminLoginPage />} />

          {/* Admin Protected Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminDashboardPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminDashboardPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reservasi"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminReservationsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/jadwal"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminSchedulesPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/kapasitas"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminSchedulesPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pengelompokan"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminGroupingPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pemandu"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminGuidesPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pengeluaran"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminExpensesPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/honor-pemandu"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminExpensesPage initialTab="payroll" /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/konfirmasi"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminConfirmationPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pembayaran"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminPaymentsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/laporan"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminReportsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pengaturan"
            element={
              <ProtectedRoute>
                <AdminLayout><AdminSettingsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </HashRouter>
      </RealtimeProvider>
    </AuthProvider>
  );
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
