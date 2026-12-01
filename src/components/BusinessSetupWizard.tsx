import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, FileText, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCurrentFiscalYearLabel } from '../services/defaults';
import { completeBusinessSetup } from '../services/erpService';

export const BusinessSetupWizard: React.FC = () => {
  const {
    userProfile,
    activeBusiness,
    activeBusinessId,
    lang,
    setLang,
    logout,
    notify,
    refreshAuthUser,
  } = useApp();

  const [step, setStep] = useState<1 | 2>(1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [businessName, setBusinessName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [businessNameGu, setBusinessNameGu] = useState('');
  const [hasGstin, setHasGstin] = useState(false);
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [fiscalYear, setFiscalYear] = useState(getCurrentFiscalYearLabel());

  const [invoicePrefix, setInvoicePrefix] = useState('INV-2026-');
  const [grnPrefix, setGrnPrefix] = useState('GRN-2026-');
  const [receiptPrefix, setReceiptPrefix] = useState('RCP-2026-');
  const [voucherPrefix, setVoucherPrefix] = useState('VCH-2026-');
  const [defaultGstRate, setDefaultGstRate] = useState('0');
  const [defaultPaymentTermsDays, setDefaultPaymentTermsDays] = useState('15');
  const [termsAndConditions, setTermsAndConditions] = useState(
    'Goods once sold will not be taken back. Subject to local jurisdiction.'
  );

  useEffect(() => {
    if (activeBusiness) {
      setBusinessName(activeBusiness.businessName || '');
      setLegalName(activeBusiness.legalName || '');
      setBusinessNameGu(activeBusiness.businessNameGu || '');
      setHasGstin(Boolean(activeBusiness.hasGstin || activeBusiness.gstin));
      setGstin(activeBusiness.gstin || '');
      setAddress(activeBusiness.address || '');
      setPhone(activeBusiness.phone || '');
      setEmail(activeBusiness.email || userProfile?.email || '');
      setFiscalYear(activeBusiness.fiscalYear || getCurrentFiscalYearLabel());
      setDefaultGstRate(activeBusiness.hasGstin || activeBusiness.gstin ? '18' : '0');
    } else if (userProfile?.email && !email) {
      setEmail(userProfile.email);
    }
  }, [activeBusiness, userProfile?.email]);

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!businessName.trim()) {
      setErrorMsg(lang === 'gu' ? 'કૃપા કરીને વ્યવસાયનું નામ દાખલ કરો.' : 'Please enter your business name.');
      return;
    }
    if (hasGstin && !gstin.trim()) {
      setErrorMsg(
        lang === 'gu'
          ? 'જો GST નોંધણી ચાલુ હોય તો GSTIN દાખલ કરો, નહીંતર વિકલ્પ બંધ કરો.'
          : 'Please enter your GSTIN or turn off GST registration.'
      );
      return;
    }

    setSaving(true);
    try {
      await completeBusinessSetup({
        existingBusinessId: activeBusinessId || undefined,
        businessName,
        legalName,
        businessNameGu,
        hasGstin,
        gstin,
        address,
        phone,
        email,
        fiscalYear,
        invoicePrefix,
        grnPrefix,
        receiptPrefix,
        voucherPrefix,
        defaultGstRate: Number(defaultGstRate || 0),
        defaultPaymentTermsDays: Number(defaultPaymentTermsDays || 15),
        termsAndConditions,
      });
      notify(
        'success',
        lang === 'gu'
          ? 'વ્યવસાય સેટઅપ સફળતાપૂર્વક પૂર્ણ થયું!'
          : 'Business setup completed successfully!'
      );
      await refreshAuthUser();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save business setup.';
      setErrorMsg(msg);
      notify('error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-5 py-3.5">
          <div className="flex items-center gap-3">
            <img src="/vyaparsetu-logo.png" alt="VyaparSetu" className="w-9 h-9 rounded-lg object-contain shrink-0" />
            <div>
              <div className="text-sm font-bold font-display">VyaparSetu ERP</div>
              <div className="text-[11px] text-slate-500">
                {lang === 'gu' ? 'પ્રથમ લોગિન વ્યવસાય સેટઅપ વિઝાર્ડ' : 'First-Time Business Setup Wizard'}
              </div>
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
              onClick={() => refreshAuthUser()}
              className="p-2 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Refresh Status"
            >
              <RefreshCw className="w-4 h-4" />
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

        {/* Wizard Card */}
        <form
          onSubmit={handleComplete}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 shadow-sm space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h1 className="text-xl font-bold font-display">
                {lang === 'gu' ? 'તમારો વ્યવસાય સેટ કરો' : 'Set Up Your Business Workspace'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'gu'
                  ? `સાઇન-ઇન ખાતું: ${userProfile?.email || ''} — આ વિગતો માત્ર તમારા વ્યવસાયના ઇનવોઇસ અને રિપોર્ટ્સમાં દેખાશે.`
                  : `Signed in as ${userProfile?.email || ''}. These details apply only to your authorized business.`}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ${
                  step === 1
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                1. {lang === 'gu' ? 'વ્યવસાય વિગતો' : 'Business Profile'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!businessName.trim()) {
                    setErrorMsg(lang === 'gu' ? 'પહેલા વ્યવસાયનું નામ દાખલ કરો.' : 'Enter Business Name first.');
                    return;
                  }
                  setErrorMsg('');
                  setStep(2);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ${
                  step === 2
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                2. {lang === 'gu' ? 'બિલિંગ અને નાણાકીય વર્ષ' : 'Billing & Fiscal'}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {step === 1 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'વ્યવસાયનું નામ *' : 'Business Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Shree Ambika Traders"
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'કાનૂની નામ (વૈકલ્પિક)' : 'Legal Name (Optional)'}
                </label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Registered entity name if applicable"
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'ગુજરાતી નામ (વૈકલ્પિક)' : 'Business Name in Gujarati (Optional)'}
                </label>
                <input
                  type="text"
                  value={businessNameGu}
                  onChange={(e) => setBusinessNameGu(e.target.value)}
                  placeholder="વ્યવસાયનું ગુજરાતી નામ"
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="sm:col-span-2 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold">
                      {lang === 'gu' ? 'શું વ્યવસાય પાસે GSTIN નંબર છે?' : 'Does this business have a GSTIN?'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {lang === 'gu'
                        ? 'નોંધાયેલ ન હોય તો બંધ રાખો (GSTIN ફરજિયાત નથી).'
                        : 'Leave off if your business is unregistered or composition without GSTIN.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !hasGstin;
                      setHasGstin(next);
                      if (!next) {
                        setGstin('');
                        setDefaultGstRate('0');
                      } else if (defaultGstRate === '0') {
                        setDefaultGstRate('18');
                      }
                    }}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      hasGstin ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        hasGstin ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {hasGstin && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">GSTIN *</label>
                    <input
                      type="text"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="15-character GSTIN"
                      maxLength={32}
                      className="w-full h-9 px-3 text-sm font-mono uppercase rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'ફોન નંબર' : 'Contact Phone'}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'વ્યવસાય ઈમેલ' : 'Business Email'}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="billing@yourcompany.com"
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'સરનામું' : 'Business Address'}
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Shop / Factory address, City, State, PIN"
                  className="w-full px-3 py-2 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'નાણાકીય વર્ષ' : 'Financial Year'}
                </label>
                <input
                  type="text"
                  required
                  value={fiscalYear}
                  onChange={(e) => setFiscalYear(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === 'gu' ? 'ડિફોલ્ટ GST દર (%)' : 'Default GST Rate (%)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  step="0.5"
                  value={defaultGstRate}
                  onChange={(e) => setDefaultGstRate(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Invoice Prefix</label>
                <input
                  type="text"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Purchase GRN Prefix</label>
                <input
                  type="text"
                  value={grnPrefix}
                  onChange={(e) => setGrnPrefix(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Receipt Prefix</label>
                <input
                  type="text"
                  value={receiptPrefix}
                  onChange={(e) => setReceiptPrefix(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Default Credit Terms (Days)</label>
                <input
                  type="number"
                  min={0}
                  value={defaultPaymentTermsDays}
                  onChange={(e) => setDefaultPaymentTermsDays(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Invoice Terms & Conditions</label>
                <textarea
                  rows={2}
                  value={termsAndConditions}
                  onChange={(e) => setTermsAndConditions(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>
                {lang === 'gu'
                  ? 'ડેટા તમારા અધિકૃત વ્યવસાય પૂરતો સુરક્ષિત રહેશે.'
                  : 'Your data stays strictly isolated to your business.'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {lang === 'gu' ? 'પાછળ' : 'Back'}
                </button>
              )}
              {step === 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!businessName.trim()) {
                      setErrorMsg(lang === 'gu' ? 'કૃપા કરીને વ્યવસાયનું નામ દાખલ કરો.' : 'Please enter business name.');
                      return;
                    }
                    setErrorMsg('');
                    setStep(2);
                  }}
                  className="px-5 py-2 text-xs font-semibold rounded bg-[#0F172A] hover:bg-slate-800 text-white"
                >
                  {lang === 'gu' ? 'આગળ વધો' : 'Continue'}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving
                    ? lang === 'gu'
                      ? 'સેવ થઈ રહ્યું છે...'
                      : 'Saving...'
                    : lang === 'gu'
                    ? 'સેટઅપ પૂર્ણ કરો અને ERP ખોલો'
                    : 'Complete Setup & Open ERP'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
