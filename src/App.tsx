import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.tsx';
import { DashboardPage } from './modules/dashboard/DashboardPage.tsx';
import { InfrastructureListPage } from './modules/infrastructure/InfrastructureListPage.tsx';
import { AssetDetailPage } from './modules/infrastructure/AssetDetailPage.tsx';
import { InspectionsPage } from './modules/inspections/InspectionsPage.tsx';
import { RiskPredictionPage } from './modules/risk-prediction/RiskPredictionPage.tsx';
import { WeatherTrafficPage } from './modules/environment/WeatherTrafficPage.tsx';
import { GisMapPage } from './modules/gis-map/GisMapPage.tsx';
import { MaintenancePage } from './modules/maintenance/MaintenancePage.tsx';
import { AnalyticsPage } from './modules/analytics/AnalyticsPage.tsx';
import { AdminUsersPage } from './modules/users/AdminUsersPage.tsx';
import { SettingsPage } from './modules/settings/SettingsPage.tsx';
import type { UserRole } from './types/infrawatch.ts';

function ProtectedRoute({
  roles,
  children,
}: {
  roles?: UserRole[];
  children: ReactNode;
}) {
  const { firebaseUser, profile, loading, error } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-slate-200 px-6 py-4 text-sm text-[#142C45] font-medium">
          Loading InfraWatch workspace...
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-[#DC2626]/30 max-w-md p-6 space-y-3 text-center">
          <h2 className="text-base font-bold text-[#142C45]">
            Account Access Issue
          </h2>
          <p className="text-xs text-[#B91C1C]">
            {error || 'Unable to verify department permissions.'}
          </p>
        </div>
      </div>
    );
  }

  if (roles && !roles.includes(profile.role)) {
    return <Navigate to="/app/dashboard" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        path="/app/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/infrastructure"
        element={
          <ProtectedRoute>
            <InfrastructureListPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/infrastructure/:id"
        element={
          <ProtectedRoute>
            <AssetDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/inspections"
        element={
          <ProtectedRoute roles={['super_admin', 'engineer', 'inspector']}>
            <InspectionsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/risk-engine"
        element={
          <ProtectedRoute roles={['super_admin', 'engineer', 'analyst']}>
            <RiskPredictionPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/environment"
        element={
          <ProtectedRoute roles={['super_admin', 'engineer', 'analyst']}>
            <WeatherTrafficPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/map"
        element={
          <ProtectedRoute>
            <GisMapPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/maintenance"
        element={
          <ProtectedRoute roles={['super_admin', 'engineer', 'inspector']}>
            <MaintenancePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/analytics"
        element={
          <ProtectedRoute roles={['super_admin', 'engineer', 'analyst']}>
            <AnalyticsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/admin"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <AdminUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
