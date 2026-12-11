import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { Layout } from '@/components/Layout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { PatientsPage } from '@/pages/patients/PatientsPage';
import { PatientDetailPage } from '@/pages/patients/PatientDetailPage';
import { DoctorsPage } from '@/pages/doctors/DoctorsPage';
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage';
import { AdmissionsPage } from '@/pages/admissions/AdmissionsPage';
import { PharmacyPage } from '@/pages/pharmacy/PharmacyPage';
import { LaboratoryPage } from '@/pages/laboratory/LaboratoryPage';
import { ImagingPage } from '@/pages/imaging/ImagingPage';
import { BillingPage } from '@/pages/billing/BillingPage';
import { InventoryPage } from '@/pages/inventory/InventoryPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { WardsPage } from '@/pages/wards/WardsPage';
import { ClinicalNotesPage } from '@/pages/clinical-notes/ClinicalNotesPage';
import { MedicalRecordsPage } from '@/pages/medical-records/MedicalRecordsPage';
import { ImmunizationsPage } from '@/pages/immunizations/ImmunizationsPage';
import { ReferralsPage } from '@/pages/referrals/ReferralsPage';
import { TelemedicinePage } from '@/pages/telemedicine/TelemedicinePage';
import { FamilyHistoryPage } from '@/pages/family-history/FamilyHistoryPage';
import { HealthcareProvidersPage } from '@/pages/healthcare-providers/HealthcareProvidersPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { LoadingSpinner } from '@/components/ui/loading-spinner';

const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const PublicRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />
      <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
      <Route path="/reset-password" element={<PublicRoute><ResetPasswordPage /></PublicRoute>} />

      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/patients" element={<PatientsPage />} />
        <Route path="/patients/:id" element={<PatientDetailPage />} />
        <Route path="/doctors" element={<DoctorsPage />} />
        <Route path="/appointments" element={<AppointmentsPage />} />
        <Route path="/admissions" element={<AdmissionsPage />} />
        <Route path="/pharmacy" element={<PharmacyPage />} />
        <Route path="/laboratory" element={<LaboratoryPage />} />
        <Route path="/imaging" element={<ImagingPage />} />
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/wards" element={<WardsPage />} />
        <Route path="/clinical-notes" element={<ClinicalNotesPage />} />
        <Route path="/medical-records" element={<MedicalRecordsPage />} />
        <Route path="/immunizations" element={<ImmunizationsPage />} />
        <Route path="/referrals" element={<ReferralsPage />} />
        <Route path="/telemedicine" element={<TelemedicinePage />} />
        <Route path="/family-history" element={<FamilyHistoryPage />} />
        <Route path="/healthcare-providers" element={<HealthcareProvidersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

import { useAuth } from '@/hooks/useAuth';

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}