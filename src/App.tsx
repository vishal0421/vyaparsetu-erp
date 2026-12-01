import React from 'react';
import { Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { DashboardModule } from './modules/DashboardModule';
import { EntriesModule } from './modules/EntriesModule';
import { MastersModule } from './modules/MastersModule';
import { ReportsModule } from './modules/ReportsModule';
import { SettingsAdminModule } from './modules/SettingsAdminModule';

const AppShell: React.FC = () => {
  const { firebaseUser, authLoading, userProfile, activeNav } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 text-slate-600 dark:text-slate-300 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#2563EB]" />
        <p className="text-xs font-semibold tracking-wide uppercase">Connecting to VyaparSetu ERP...</p>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !userProfile?.active) {
    return <AuthScreen />;
  }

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
