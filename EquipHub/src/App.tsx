import React from 'react';
import { DesktopSignInPage } from './pages/auth/DesktopSignInPage.tsx';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.tsx';
import { DesktopChrome } from './components/layout/DesktopChrome.tsx';
import { AccountSettingsPage, SettingsLayout, SettingsIndex } from './pages/shared/SettingsPages.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import {
  AdminBookingsPage,
  AdminApprovalsPage,
} from './pages/admin/AdminBookingsPages.tsx';
import {
  AdminDamagePage,
  AdminUsersPage,
} from './pages/admin/AdminDamageUsersPages.tsx';
import { AdminDashboard } from './pages/admin/AdminDashboard.tsx';
import {
  AdminCategoriesPage,
  AdminEquipmentFormPage,
  AdminEquipmentPage,
} from './pages/admin/AdminEquipmentPages.tsx';
import {
  AdminIssuePage,
  AdminReturnPage,
} from './pages/admin/AdminIssueReturnPages.tsx';
import {
  AdminLogsPage,
  AdminReportsPage,
  AdminSettingsPage,
} from './pages/admin/AdminReportsLogsSettingsPages.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/auth/AuthPages.tsx';
import { BookEquipmentPage } from './pages/borrower/BookEquipmentPage.tsx';
import { BorrowerDashboard } from './pages/borrower/BorrowerDashboard.tsx';
import { EquipmentCatalogPage } from './pages/borrower/EquipmentCatalogPage.tsx';
import { EquipmentDetailPage } from './pages/borrower/EquipmentDetailPage.tsx';
import { MyBookingsPage } from './pages/borrower/MyBookingsPage.tsx';
import { BookingCalendarPage } from './pages/shared/BookingCalendarPage.tsx';
import { NotificationsPage } from './pages/shared/NotificationsPage.tsx';
import { ProfilePage } from './pages/shared/ProfilePage.tsx';

function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm font-medium text-slate-600">
      Loading EquipHub...
    </div>
  );
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (profile) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }
  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/login" replace />;
  if (profile.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function RootRedirect() {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/login" replace />;
  return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <DesktopChrome>
          <Routes>
            <Route path="/" element={<RootRedirect />} />

            {/* Public Authentication Routes */}
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />
            <Route path="/desktop-sign-in" element={<DesktopSignInPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Authenticated Workspace Shell */}
            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              {/* Student & Lecturer Routes */}
              <Route path="/dashboard" element={<BorrowerDashboard />} />
              <Route path="/equipment" element={<EquipmentCatalogPage />} />
              <Route path="/equipment/:id" element={<EquipmentDetailPage />} />
              <Route path="/book" element={<BookEquipmentPage />} />
              <Route path="/book/:equipmentId" element={<BookEquipmentPage />} />
              <Route path="/bookings" element={<MyBookingsPage />} />
              <Route path="/calendar" element={<BookingCalendarPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsLayout />}>
                <Route index element={<SettingsIndex />} />
                <Route path="account" element={<AccountSettingsPage />} />
                <Route path="laboratory" element={<AdminRoute><AdminSettingsPage /></AdminRoute>} />
              </Route>

              {/* Administrator Routes */}
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboard />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/equipment"
                element={
                  <AdminRoute>
                    <AdminEquipmentPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/equipment/new"
                element={
                  <AdminRoute>
                    <AdminEquipmentFormPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/equipment/:id/edit"
                element={
                  <AdminRoute>
                    <AdminEquipmentFormPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/categories"
                element={
                  <AdminRoute>
                    <AdminCategoriesPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/bookings"
                element={
                  <AdminRoute>
                    <AdminBookingsPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/calendar"
                element={
                  <AdminRoute>
                    <BookingCalendarPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/approvals"
                element={
                  <AdminRoute>
                    <AdminApprovalsPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/issues"
                element={
                  <AdminRoute>
                    <AdminIssuePage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/returns"
                element={
                  <AdminRoute>
                    <AdminReturnPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/damage"
                element={
                  <AdminRoute>
                    <AdminDamagePage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <AdminRoute>
                    <AdminUsersPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/reports"
                element={
                  <AdminRoute>
                    <AdminReportsPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/logs"
                element={
                  <AdminRoute>
                    <AdminLogsPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <AdminRoute>
                    <Navigate to="/settings/laboratory" replace />
                  </AdminRoute>
                }
              />
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
          </DesktopChrome>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
