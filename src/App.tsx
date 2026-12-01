import React from 'react';
import { Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BusinessSetupWizard } from './components/BusinessSetupWizard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { AppProvider, useApp } from './context/AppContext';
import { DashboardModule } from './modules/DashboardModule';
import { EntriesModule } from './modules/EntriesModule';
import { MastersModule } from './modules/MastersModule';
import { ReportsModule } from './modules/ReportsModule';
import { SettingsAdminModule } from './modules/SettingsAdminModule';

const AppShell: React.FC = () => {
  const {
    firebaseUser,
    authLoading,
    profileError,
    userProfile,
    isSuperAdmin,
    isBusinessAdmin,
    activeBusinessId,
    activeBusiness,
    businessLoading,
    activeNav,
  } = useApp();

  if (authLoading || businessLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 text-slate-600 dark:text-slate-300 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#2563EB]" />
        <p className="text-xs font-semibold tracking-wide uppercase">Connecting to VyaparSetu ERP...</p>
      </div>
    );
  }

  // 1. Unauthenticated, unverified, bootstrap failure, or pending approval
  if (
    !firebaseUser ||
    !firebaseUser.emailVerified ||
    profileError ||
    !userProfile?.active ||
    userProfile.roleId === 'pending'
  ) {
    return <AuthScreen />;
  }

  // 2. Platform Super Admin lands on Platform Administration Dashboard (never auto-opens a customer business)
  if (isSuperAdmin && !activeBusinessId) {
    return <SuperAdminDashboard />;
  }

  // 3. Business Admin without an assigned/completed business sees the Setup Wizard
  if (isBusinessAdmin && (!activeBusinessId || !activeBusiness?.setupCompleted)) {
    return <BusinessSetupWizard />;
  }

  // 4. Staff without an assigned active business sees Awaiting Assignment screen
  if (!activeBusinessId || !activeBusiness) {
    return <AuthScreen />;
  }

  // 5. Authorized Business ERP Workspace
  return (
    <Layout>
      {activeNav === 'dashboard' && <DashboardModule />}
      {activeNav === 'entries' && <EntriesModule />}
      {activeNav === 'masters' && <MastersModule />}
      {activeNav === 'reports' && <ReportsModule />}
      {activeNav === 'settings' && <SettingsAdminModule />}
    </Layout>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
