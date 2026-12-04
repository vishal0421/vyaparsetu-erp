import React from 'react';
import { ArrowDownLeft, ArrowUpRight, FileText, ShoppingBag, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { EntriesSubTab } from '../types';
import { PaymentsTab } from './entries/PaymentsTab';
import { PurchaseEntryTab } from './entries/PurchaseEntryTab';
import { SalesEntryTab } from './entries/SalesEntryTab';
import { WorkerManagementTab } from './entries/WorkerManagementTab';

export const EntriesModule: React.FC = () => {
  const { t, entriesTab, setEntriesTab, can } = useApp();

  const tabs: Array<{ id: EntriesSubTab; label: string; icon: React.ReactNode; visible: boolean }> = [
    { id: 'sales', label: t('tab_sales'), icon: <FileText className="w-3.5 h-3.5" />, visible: can('sales', 'view') },
    { id: 'purchase', label: t('tab_purchase'), icon: <ShoppingBag className="w-3.5 h-3.5" />, visible: can('purchases', 'view') },
    { id: 'customer_payments', label: t('tab_customer_payments'), icon: <ArrowDownLeft className="w-3.5 h-3.5" />, visible: can('customer_payments', 'view') },
    { id: 'vendor_payments', label: t('tab_vendor_payments'), icon: <ArrowUpRight className="w-3.5 h-3.5" />, visible: can('vendor_payments', 'view') },
    { id: 'workers', label: t('tab_workers'), icon: <Users className="w-3.5 h-3.5" />, visible: can('workers', 'view') },
  ];

  const allowedTabs = tabs.filter((tb) => tb.visible);
  const currentTab = allowedTabs.some((tb) => tb.id === entriesTab)
    ? entriesTab
    : allowedTabs[0]?.id || 'sales';

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-display">{t('nav_entries')}</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('nav_entries_sub')}</p>
      </div>

      {/* Sub-module navigation tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {tabs.map((tb) => {
          const active = currentTab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setEntriesTab(tb.id)}
              disabled={!tb.visible}
              className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                !tb.visible
                  ? 'opacity-40 cursor-not-allowed bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                  : active
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tb.icon}
              {tb.label}
            </button>
          );
        })}
      </div>

      {currentTab === 'purchase' && <PurchaseEntryTab />}
      {currentTab === 'sales' && <SalesEntryTab />}
      {currentTab === 'customer_payments' && <PaymentsTab mode="customer" />}
      {currentTab === 'vendor_payments' && <PaymentsTab mode="vendor" />}
      {currentTab === 'workers' && <WorkerManagementTab />}
    </div>
  );
};
