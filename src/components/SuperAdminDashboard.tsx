import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  LogOut,
  Moon,
  Plus,
  Shield,
  Sun,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCurrentFiscalYearLabel } from '../services/defaults';
import {
  createBusinessRecord,
  deleteUserInvite,
  inviteUserByEmail,
  updateBusinessStatus,
  updateUserAccount,
} from '../services/erpService';
import type { PlatformRole } from '../types';

type SuperTab = 'businesses' | 'users' | 'audit';

export const SuperAdminDashboard: React.FC = () => {
  const {
    userProfile,
    businesses,
    invites,
    users,
    auditLogs,
    legacyMainDetected,
    selectBusiness,
    lang,
    setLang,
    theme,
    toggleTheme,
    logout,
    notify,
  } = useApp();

  const [tab, setTab] = useState<SuperTab>('businesses');
  const [busy, setBusy] = useState(false);

  // Create business modal / form
  const [showNewBiz, setShowNewBiz] = useState(false);
  const [bizName, setBizName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [hasGstin, setHasGstin] = useState(false);
  const [gstin, setGstin] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [fiscalYear, setFiscalYear] = useState(getCurrentFiscalYearLabel());

  // Invite Admin / Staff form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invPlatformRole, setInvPlatformRole] = useState<'business_admin' | 'staff'>('business_admin');
  const [invRoleId, setInvRoleId] = useState('admin');
  const [invBizId, setInvBizId] = useState('');

  const pendingUsersCount = useMemo(() => users.filter((u) => !u.active || u.roleId === 'pending').length, [users]);
  const activeBusinessesCount = useMemo(() => businesses.filter((b) => b.status === 'active').length, [businesses]);

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createBusinessRecord({
        businessName: bizName,
        legalName,
        hasGstin,
        gstin,
        email: bizEmail,
        phone: bizPhone,
        address: bizAddress,
        fiscalYear,
        setupCompleted: true,
      });
      notify('success', `Business "${bizName.trim()}" created.`);
      setShowNewBiz(false);
      setBizName('');
      setLegalName('');
      setHasGstin(false);
      setGstin('');
      setBizEmail('');
      setBizPhone('');
      setBizAddress('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create business.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterLegacyMain = async () => {
    setBusy(true);
    try {
      await createBusinessRecord({
        id: 'main',
        businessName: 'Primary Workspace (Legacy)',
        hasGstin: false,
        setupCompleted: true,
      });
      notify('success', 'Existing main workspace registered in Businesses directory.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not register legacy workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const targetRoleId = invPlatformRole === 'business_admin' ? 'admin' : invRoleId;
      await inviteUserByEmail({
        email: invEmail,
        displayName: invName,
        platformRole: invPlatformRole,
        roleId: targetRoleId,
        roleName: invPlatformRole === 'business_admin' ? 'Business Admin' : invRoleId,
        businessId: invBizId,
        callerPlatformRole: 'super_admin',
        callerBusinessId: '',
      });
      notify('success', `Invitation saved for ${invEmail.trim().toLowerCase()}.`);
      setInvEmail('');
      setInvName('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create invite.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/vyaparsetu-logo.png" alt="VyaparSetu" className="w-9 h-9 rounded-lg object-contain shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold font-display">VyaparSetu Platform</h1>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                  Super Admin
                </span>
              </div>
              <p className="text-xs text-slate-500">{userProfile?.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 p-0.5">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 text-[11px] font-semibold rounded ${
                  lang === 'en' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ENG
              </button>
              <button
                type="button"
                onClick={() => setLang('gu')}
                className={`px-2 py-1 text-[11px] font-semibold rounded ${
                  lang === 'gu' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ગુજરાતી
              </button>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              {lang === 'gu' ? 'લોગઆઉટ' : 'Sign Out'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-500">Total Businesses</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{businesses.length}</div>
            <div className="text-[11px] text-emerald-600 mt-1">{activeBusinessesCount} active</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-500">Registered Users</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{users.length}</div>
            <div className="text-[11px] text-amber-600 mt-1">{pendingUsersCount} pending approval</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-500">Pending Invites</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">
              {invites.filter((i) => i.status === 'pending').length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Email-verified auto-provisioning</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-500">Platform Audit Logs</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{auditLogs.length}</div>
            <div className="text-[11px] text-slate-500 mt-1">Immutable security trail</div>
          </div>
        </div>

        {/* Legacy 'main' detection notice */}
        {legacyMainDetected && (
          <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200">
              <strong>Legacy workspace detected (`orgId: main`):</strong> Existing data was found under `main`. You can inspect it directly or register it as a managed business.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectBusiness('main')}
                className="px-3 py-1.5 text-xs font-semibold rounded border border-amber-400 bg-white dark:bg-slate-900 hover:bg-amber-100"
              >
                Inspect `main` ERP
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleRegisterLegacyMain}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white hover:bg-slate-800"
              >
                Register `main` Business
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('businesses')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border ${
              tab === 'businesses'
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <Building2 className="w-4 h-4" />
            Businesses ({businesses.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border ${
              tab === 'users'
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            Admins & Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border ${
              tab === 'audit'
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <Activity className="w-4 h-4" />
            Audit Logs ({auditLogs.length})
          </button>
        </div>

        {/* TAB 1: BUSINESSES */}
        {tab === 'businesses' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold font-display">Registered Businesses</h2>
              <button
                type="button"
                onClick={() => setShowNewBiz((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#2563EB] hover:bg-blue-700 text-white"
              >
                <Plus className="w-4 h-4" />
                Create Business
              </button>
            </div>

            {showNewBiz && (
              <form
                onSubmit={handleCreateBusiness}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Business Name *</label>
                  <input
                    type="text"
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    placeholder="Business display name"
                    className="w-full h-9 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Legal Name (Optional)</label>
                  <input
                    type="text"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasGstin}
                      onChange={(e) => {
                        setHasGstin(e.target.checked);
                        if (!e.target.checked) setGstin('');
                      }}
                    />
                    Has GSTIN
                  </label>
                  {hasGstin && (
                    <input
                      type="text"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="GSTIN"
                      className="flex-1 h-9 px-3 text-sm font-mono uppercase rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Financial Year</label>
                  <input
                    type="text"
                    value={fiscalYear}
                    onChange={(e) => setFiscalYear(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={bizEmail}
                    onChange={(e) => setBizEmail(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone</label>
                  <input
                    type="text"
                    value={bizPhone}
                    onChange={(e) => setBizPhone(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Address</label>
                  <input
                    type="text"
                    value={bizAddress}
                    onChange={(e) => setBizAddress(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewBiz(false)}
                    className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-1.5 text-xs font-semibold rounded bg-[#2563EB] text-white"
                  >
                    Save Business
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
              {/* Mobile Business Cards */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {businesses.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    No businesses created yet. Create a business or invite an Admin to set up their own business.
                  </div>
                ) : (
                  businesses.map((biz) => (
                    <div key={biz.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{biz.businessName}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {biz.gstin || 'Not Registered'} · {biz.fiscalYear}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                            biz.status === 'active' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {biz.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateBusinessStatus(biz.id, {
                              status: biz.status === 'active' ? 'inactive' : 'active',
                            })
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                        >
                          {biz.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => selectBusiness(biz.id)}
                          className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-semibold"
                        >
                          Open ERP
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Business</th>
                      <th className="px-4 py-3">GSTIN</th>
                      <th className="px-4 py-3">Fiscal Year</th>
                      <th className="px-4 py-3">Setup</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {businesses.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          No businesses created yet. Create a business or invite an Admin to set up their own business.
                        </td>
                      </tr>
                    ) : (
                      businesses.map((biz) => (
                        <tr key={biz.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">{biz.businessName}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{biz.id}</div>
                          </td>
                          <td className="px-4 py-3 font-mono">{biz.gstin || 'Not Registered'}</td>
                          <td className="px-4 py-3">{biz.fiscalYear}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                biz.setupCompleted
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {biz.setupCompleted ? 'Complete' : 'Wizard Pending'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                biz.status === 'active'
                                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {biz.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateBusinessStatus(biz.id, {
                                  status: biz.status === 'active' ? 'inactive' : 'active',
                                })
                              }
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold"
                            >
                              {biz.status === 'active' ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => selectBusiness(biz.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-semibold"
                            >
                              Open ERP
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ADMINS, INVITES & USERS */}
        {tab === 'users' && (
          <div className="space-y-6">
            {/* Invite / Provision Admin or Staff */}
            <form
              onSubmit={handleInviteSubmit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold font-display">Invite / Provision Business Admin or Staff</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="email"
                  required
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="User Google/Email address"
                  className="h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="Display Name"
                  className="h-9 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={invPlatformRole}
                  onChange={(e) => setInvPlatformRole(e.target.value as 'business_admin' | 'staff')}
                  className="h-9 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="business_admin">Business Admin</option>
                  <option value="staff">Staff User</option>
                </select>
                <select
                  value={invBizId}
                  onChange={(e) => setInvBizId(e.target.value)}
                  className="h-9 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">
                    {invPlatformRole === 'business_admin' ? 'Unassigned (Shows Setup Wizard)' : 'Select Business...'}
                  </option>
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.businessName}
                    </option>
                  ))}
                </select>
                {invPlatformRole === 'staff' ? (
                  <select
                    value={invRoleId}
                    onChange={(e) => setInvRoleId(e.target.value)}
                    className="h-9 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="accountant">Accountant</option>
                    <option value="sales_rep">Sales Executive</option>
                    <option value="supervisor">Factory Supervisor</option>
                    <option value="worker_clerk">Worker Clerk</option>
                  </select>
                ) : (
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 px-4 text-xs font-semibold rounded bg-[#2563EB] hover:bg-blue-700 text-white"
                  >
                    Save Admin Invite
                  </button>
                )}
              </div>
              {invPlatformRole === 'staff' && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 px-4 text-xs font-semibold rounded bg-[#2563EB] hover:bg-blue-700 text-white"
                  >
                    Save Staff Invite
                  </button>
                </div>
              )}

              {invites.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Invitations ({invites.length})</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {invites.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between px-3 py-2 rounded border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div>
                          <div className="font-semibold">{inv.email}</div>
                          <div className="text-[11px] text-slate-500">
                            {inv.platformRole} · {inv.roleId} ·{' '}
                            {inv.businessId
                              ? businesses.find((b) => b.id === inv.businessId)?.businessName || inv.businessId
                              : 'Setup Wizard'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase">
                            {inv.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteUserInvite(inv.id)}
                            className="text-red-500 hover:text-red-700 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* Existing Registered Users */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold font-display">All Platform Accounts ({users.length})</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Platform Role</th>
                      <th className="px-4 py-3">Assigned Business</th>
                      <th className="px-4 py-3">ERP Role</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {users.map((u) => {
                      const isSelf = u.uid === userProfile?.uid;
                      const pRole: PlatformRole =
                        u.platformRole ||
                        (u.roleId === 'super_admin'
                          ? 'super_admin'
                          : u.roleId === 'admin'
                          ? 'business_admin'
                          : 'staff');
                      return (
                        <tr key={u.uid}>
                          <td className="px-4 py-3">
                            <div className="font-semibold">
                              {u.displayName} {isSelf && <span className="text-[10px] text-[#2563EB]">(You)</span>}
                            </div>
                            <div className="text-[11px] text-slate-500">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              disabled={isSelf}
                              value={pRole}
                              onChange={async (e) => {
                                const nextPRole = e.target.value as PlatformRole;
                                const nextRoleId =
                                  nextPRole === 'super_admin'
                                    ? 'super_admin'
                                    : nextPRole === 'business_admin'
                                    ? 'admin'
                                    : u.roleId === 'admin' || u.roleId === 'super_admin' || u.roleId === 'pending'
                                    ? 'sales_rep'
                                    : u.roleId;
                                try {
                                  await updateUserAccount(
                                    u.uid,
                                    { platformRole: nextPRole, roleId: nextRoleId },
                                    true,
                                    { callerPlatformRole: 'super_admin' }
                                  );
                                  notify('success', `Updated platform role for ${u.displayName}.`);
                                } catch (err) {
                                  notify('error', err instanceof Error ? err.message : 'Update failed.');
                                }
                              }}
                              className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                            >
                              <option value="super_admin">Super Admin</option>
                              <option value="business_admin">Business Admin</option>
                              <option value="staff">Staff</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              disabled={pRole === 'super_admin'}
                              value={u.businessId || ''}
                              onChange={async (e) => {
                                const nextBiz = e.target.value;
                                try {
                                  await updateUserAccount(
                                    u.uid,
                                    { businessId: nextBiz, orgId: nextBiz || 'pending' },
                                    true,
                                    { callerPlatformRole: 'super_admin' }
                                  );
                                  notify('success', `Assigned business updated for ${u.displayName}.`);
                                } catch (err) {
                                  notify('error', err instanceof Error ? err.message : 'Assignment failed.');
                                }
                              }}
                              className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                            >
                              <option value="">
                                {pRole === 'business_admin' ? 'Unassigned (Setup Wizard)' : 'No Business'}
                              </option>
                              {businesses.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.businessName}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              disabled={isSelf || pRole === 'super_admin'}
                              value={u.roleId}
                              onChange={async (e) => {
                                try {
                                  await updateUserAccount(
                                    u.uid,
                                    { roleId: e.target.value, roleName: e.target.value },
                                    true,
                                    { callerPlatformRole: 'super_admin' }
                                  );
                                  notify('success', `Role updated for ${u.displayName}.`);
                                } catch (err) {
                                  notify('error', err instanceof Error ? err.message : 'Role update failed.');
                                }
                              }}
                              className="h-8 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                            >
                              <option value="pending">Pending</option>
                              <option value="admin">Business Admin</option>
                              <option value="accountant">Accountant</option>
                              <option value="sales_rep">Sales Executive</option>
                              <option value="supervisor">Factory Supervisor</option>
                              <option value="worker_clerk">Worker Clerk</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={async () => {
                                const nextActive = !u.active;
                                const nextRoleId = nextActive && u.roleId === 'pending' ? 'sales_rep' : u.roleId;
                                try {
                                  await updateUserAccount(
                                    u.uid,
                                    { active: nextActive, roleId: nextRoleId },
                                    true,
                                    { callerPlatformRole: 'super_admin' }
                                  );
                                  notify('success', `${u.displayName} is now ${nextActive ? 'Active' : 'Disabled'}.`);
                                } catch (err) {
                                  notify('error', err instanceof Error ? err.message : 'Failed to update status.');
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold disabled:opacity-40 ${
                                u.active
                                  ? 'border border-red-200 text-red-600 hover:bg-red-50'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {u.active ? 'Deactivate' : 'Approve'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PLATFORM AUDIT LOGS */}
        {tab === 'audit' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.slice(0, 100).map((log) => (
                <div key={log.id} className="p-3.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#2563EB] uppercase">{log.module}</span>
                    <span className="font-mono text-[11px] text-slate-500">{log.orgId}</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">{log.summary}</div>
                  <div className="text-[11px] text-slate-500">{log.userEmail} · {log.action}</div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Business / Scope</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs.slice(0, 100).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{log.orgId}</td>
                      <td className="px-4 py-2.5">{log.userEmail}</td>
                      <td className="px-4 py-2.5 font-semibold">{log.module}</td>
                      <td className="px-4 py-2.5">{log.action}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
