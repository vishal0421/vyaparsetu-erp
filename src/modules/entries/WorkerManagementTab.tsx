import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  IndianRupee,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Users,
  Zap,
} from 'lucide-react';
import { AccessDeniedBanner } from '../../components/AuthScreen';
import { QuickMasterModal, type QuickModalKind } from '../../components/QuickModals';
import { useApp } from '../../context/AppContext';
import { createWorkerEntry, recordWorkerPayment, reverseWorkerEntry } from '../../services/erpService';
import { downloadCSV, formatINR, formatNumber, todayISO } from '../../utils/format';

export const WorkerManagementTab: React.FC = () => {
  const {
    t,
    can,
    workers,
    workerEntries,
    workerPayments,
    mastersConfig,
    businessProfile,
    notify,
  } = useApp();

  const [entryDate, setEntryDate] = useState(todayISO());
  const [shift, setShift] = useState('Shift A (Day: 08:00 - 17:00)');
  const [workerId, setWorkerId] = useState('');
  const [wageType, setWageType] = useState<'piece' | 'daily' | 'hourly'>('piece');
  const [machine, setMachine] = useState(mastersConfig.machines[0] || 'Corrugation Line 01');
  const [workDescription, setWorkDescription] = useState('5-Ply Master Carton Pasting');
  const [quantity, setQuantity] = useState('1000');
  const [unit, setUnit] = useState('Pieces');
  const [rate, setRate] = useState('0.85');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [amountPaid, setAmountPaid] = useState('0');
  const [attendance, setAttendance] = useState<'P' | 'A' | 'HD' | 'OT'>('P');
  const [remarks, setRemarks] = useState('');

  // Instant Khoraki / Advance OR Wage Settlement Slip state
  const [slipWorkerId, setSlipWorkerId] = useState('');
  const [slipType, setSlipType] = useState<'advance' | 'wage_settlement'>('advance');
  const [slipAmount, setSlipAmount] = useState('200');
  const [slipPurpose, setSlipPurpose] = useState('Khoraki / Lunch Advance');
  const [slipMethod, setSlipMethod] = useState('Cash');
  const [slipIdem, setSlipIdem] = useState(() => `wslp_${Date.now()}`);

  const [search, setSearch] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [savingSlip, setSavingSlip] = useState(false);
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);

  if (!can('workers', 'view')) {
    return <AccessDeniedBanner />;
  }

  const activeWorkers = useMemo(() => workers.filter((w) => w.active), [workers]);
  const selectedSlipWorker = workers.find((w) => w.id === slipWorkerId);

  const grossAmount = useMemo(() => Number((Number(quantity || 0) * Number(rate || 0)).toFixed(2)), [quantity, rate]);
  const netPayable = useMemo(
    () => Number((grossAmount - Number(advancePaid || 0) - Number(amountPaid || 0)).toFixed(2)),
    [grossAmount, advancePaid, amountPaid]
  );

  // Live daily shift KPIs matching Stitch Worker Console (screen_62db76bb.png & screen_d03b1909.png)
  const dayEntries = useMemo(
    () => workerEntries.filter((e) => e.entryDate === entryDate && e.status === 'active'),
    [workerEntries, entryDate]
  );
  const dayPayments = useMemo(
    () => workerPayments.filter((p) => p.paymentDate === entryDate),
    [workerPayments, entryDate]
  );

  const shiftStats = useMemo(() => {
    const presentIds = new Set(dayEntries.map((e) => e.workerId));
    const totalOutput = dayEntries.reduce((a, e) => a + Number(e.quantity || 0), 0);
    const earned = dayEntries.reduce((a, e) => a + Number(e.grossAmount || 0), 0);
    const entryAdvances = dayEntries.reduce((a, e) => a + Number(e.advancePaid || 0), 0);
    const slipAdvances = dayPayments.filter((p) => p.paymentType === 'advance').reduce((a, p) => a + Number(p.amount || 0), 0);
    const totalAdvances = entryAdvances + slipAdvances;
    const netWage = dayEntries.reduce((a, e) => a + Number(e.remainingWages || 0), 0);
    return {
      presentCount: presentIds.size,
      totalWorkers: activeWorkers.length,
      totalOutput,
      earned,
      totalAdvances,
      netWage,
    };
  }, [dayEntries, dayPayments, activeWorkers.length]);

  const handleWorkerChange = (id: string) => {
    setWorkerId(id);
    const w = workers.find((x) => x.id === id);
    if (w) {
      setWageType(w.wageType);
      setRate(String(w.defaultRate || 0));
      setUnit(w.wageType === 'daily' ? 'Day' : w.wageType === 'hourly' ? 'Hours' : 'Pieces');
      if (w.wageType === 'daily') setQuantity('1');
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('workers', 'add')) {
      notify('error', t('accessDeniedBody'));
      return;
    }
    if (!workerId) {
      notify('error', 'Select a worker first.');
      return;
    }
    setSavingEntry(true);
    try {
      await createWorkerEntry({
        entryDate,
        shift,
        workerId,
        wageType,
        workDescription,
        machine,
        quantity: Number(quantity || 0),
        unit,
        rate: Number(rate || 0),
        advancePaid: Number(advancePaid || 0),
        amountPaid: Number(amountPaid || 0),
        attendance,
        remarks,
      });
      notify('success', 'Worker entry saved & wage ledger updated (advance offset once).');
      setAdvancePaid('0');
      setAmountPaid('0');
      setRemarks('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleSaveSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('workers', 'add')) {
      notify('error', t('accessDeniedBody'));
      return;
    }
    if (!slipWorkerId || Number(slipAmount) <= 0) {
      notify('error', 'Select a worker and enter a positive amount.');
      return;
    }
    setSavingSlip(true);
    try {
      const res = await recordWorkerPayment({
        workerId: slipWorkerId,
        paymentDate: entryDate,
        amount: Number(slipAmount),
        paymentType: slipType,
        paymentMethod: slipMethod,
        purpose: slipPurpose,
        idempotencyKey: slipIdem,
      });
      notify('success', `Recorded slip ${res.slipNumber} (${formatINR(Number(slipAmount))}).`);
      setSlipAmount('200');
      setSlipIdem(`wslp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record slip.');
    } finally {
      setSavingSlip(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workerEntries.filter(
      (e) =>
        !q ||
        e.workerName.toLowerCase().includes(q) ||
        e.workerCode.toLowerCase().includes(q) ||
        e.workDescription.toLowerCase().includes(q) ||
        (e.machine || '').toLowerCase().includes(q)
    );
  }, [workerEntries, search]);

  const inputCls =
    'w-full h-11 sm:h-9 px-3 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15';

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Top Date & Shift Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg p-3.5">
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500 shrink-0">{t('date')}:</span>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="flex-1 sm:flex-none h-11 sm:h-8 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <select
            value={shift}
            onChange={(e) => setShift(e.target.value)}
            className="h-11 sm:h-8 px-2.5 text-sm sm:text-xs rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option>Shift A (Day: 08:00 - 17:00)</option>
            <option>Shift B (Evening: 17:00 - 01:00)</option>
            <option>General Shift</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => setQuickModal('worker')}
          className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg sm:rounded bg-[#0F172A] text-white hover:bg-slate-800"
        >
          <Plus className="w-3.5 h-3.5" />
          {t('addWorker')}
        </button>
      </div>

      {/* 5-Column Shift KPI Strip (Matching Stitch Worker Console) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center justify-between">
            <span>{t('workforcePresent')}</span>
            <Users className="w-3.5 h-3.5 text-[#2563EB]" />
          </div>
          <div className="mt-1.5 text-xl font-bold font-display tabular-nums">
            {shiftStats.presentCount} <span className="text-xs font-normal text-slate-400">/ {shiftStats.totalWorkers}</span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">{t('totalOutput')}</div>
          <div className="mt-1.5 text-xl font-bold font-display tabular-nums">{formatNumber(shiftStats.totalOutput, 0)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">{t('earnedWages')}</div>
          <div className="mt-1.5 text-xl font-bold font-display tabular-nums">{formatINR(shiftStats.earned)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">{t('cashAdvances')}</div>
          <div className="mt-1.5 text-xl font-bold font-display tabular-nums text-red-600 dark:text-red-400">
            {formatINR(shiftStats.totalAdvances)}
          </div>
        </div>
        <div className="col-span-2 md:col-span-1 bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase text-[#2563EB]">{t('netWagePayable')}</div>
          <div className="mt-1.5 text-xl font-bold font-display tabular-nums text-[#2563EB]">
            {formatINR(shiftStats.netWage)}
          </div>
        </div>
      </div>

      {/* Main Split: Fast Wage Entry Console + Instant Khoraki/Advance Slip */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 space-y-5">
          {/* Fast Worker Wage Entry Console */}
          <form onSubmit={handleSaveEntry} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold font-display">{t('workerConsoleTitle')}</h2>
              </div>
              <button type="button" onClick={() => setQuickModal('worker')} className="text-xs font-semibold text-[#2563EB] hover:underline">
                + {t('addWorker')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('worker')} *</label>
                <select required value={workerId} onChange={(e) => handleWorkerChange(e.target.value)} className={inputCls}>
                  <option value="">-- Select Worker --</option>
                  {activeWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name} ({w.wageType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('wageType')}</label>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 min-h-[44px] sm:min-h-0 sm:h-9">
                  {(['piece', 'daily', 'hourly'] as const).map((wt) => (
                    <button
                      key={wt}
                      type="button"
                      onClick={() => {
                        setWageType(wt);
                        setUnit(wt === 'daily' ? 'Day' : wt === 'hourly' ? 'Hours' : 'Pieces');
                      }}
                      className={`text-[11px] font-semibold rounded-md transition-colors ${
                        wageType === wt ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {wt === 'piece' ? t('pieceRate') : wt === 'daily' ? t('dailyWage') : t('hourlyWage')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('attendance')}</label>
                <select value={attendance} onChange={(e) => setAttendance(e.target.value as 'P' | 'A' | 'HD' | 'OT')} className={inputCls}>
                  <option value="P">Present (P)</option>
                  <option value="OT">Present + OT</option>
                  <option value="HD">Half-Day (HD)</option>
                  <option value="A">Absent (A)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('machine')}</label>
                <select value={machine} onChange={(e) => setMachine(e.target.value)} className={inputCls}>
                  {mastersConfig.machines.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">{t('workDescription')} *</label>
                <input required value={workDescription} onChange={(e) => setWorkDescription(e.target.value)} className={inputCls} />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('quantity')} ({unit})</label>
                <input type="number" step="0.01" min="0" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className={`${inputCls} tabular-nums`} />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('rate')}</label>
                <input type="number" step="0.01" min="0" required value={rate} onChange={(e) => setRate(e.target.value)} className={`${inputCls} tabular-nums`} />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">{t('advanceDeduct')} (₹)</label>
                <input type="number" step="0.01" min="0" value={advancePaid} onChange={(e) => setAdvancePaid(e.target.value)} className={`${inputCls} tabular-nums text-red-600`} />
              </div>
            </div>

            {/* Live Calculation Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-5 text-xs">
                <div>
                  <span className="text-slate-500">{t('grossWage')}: </span>
                  <strong className="tabular-nums">{formatINR(grossAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('advanceDeduct')}: </span>
                  <strong className="tabular-nums text-red-600">- {formatINR(Number(advancePaid || 0))}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('netPay')}: </span>
                  <strong className="tabular-nums text-emerald-700 dark:text-emerald-400 text-sm">{formatINR(netPayable)}</strong>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingEntry || !can('workers', 'add')}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-bold rounded-lg sm:rounded bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60"
              >
                {savingEntry ? t('saving') : `+ ${t('save')}`}
              </button>
            </div>
          </form>

          {/* Daily Floor Wage Sheet */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <h3 className="text-sm font-bold font-display">{t('dailyWageSheet')} ({filteredEntries.length})</h3>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 sm:top-2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search worker..."
                    className="w-full sm:w-44 h-10 sm:h-8 pl-8 pr-2.5 text-xs rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCSV(
                      `worker_wages_${entryDate}.csv`,
                      ['Date', 'Code', 'Worker', 'Attendance', 'Operation', 'Qty', 'Unit', 'Rate', 'Gross', 'Advance', 'Net Pending'],
                      filteredEntries.map((e) => [
                        e.entryDate,
                        e.workerCode,
                        e.workerName,
                        e.attendance,
                        e.workDescription,
                        e.quantity,
                        e.unit,
                        e.rate,
                        e.grossAmount,
                        e.advancePaid,
                        e.remainingWages,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 h-10 sm:h-8 px-3 text-xs font-semibold rounded-lg sm:rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">{t('worker')}</th>
                    <th className="px-4 py-2.5 text-left">{t('date')} / Att</th>
                    <th className="px-4 py-2.5 text-left">{t('workDescription')}</th>
                    <th className="px-4 py-2.5 text-right">{t('quantity')}</th>
                    <th className="px-4 py-2.5 text-right">{t('grossWage')}</th>
                    <th className="px-4 py-2.5 text-right">Advance</th>
                    <th className="px-4 py-2.5 text-right">{t('netPay')}</th>
                    <th className="px-4 py-2.5 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEntries.slice(0, 40).map((e) => (
                    <tr key={e.id} className={e.status === 'reversed' ? 'opacity-50' : ''}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-white">{e.workerName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{e.workerCode}</div>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        <div>{e.entryDate}</div>
                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">{e.attendance}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{e.workDescription}</div>
                        <div className="text-[11px] text-slate-500">{e.machine || '—'}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatNumber(e.quantity)} {e.unit} @ {formatINR(e.rate)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatINR(e.grossAmount)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-red-600">{formatINR(e.advancePaid)}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatINR(e.remainingWages)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {e.status === 'active' && can('workers', 'delete') && (
                          <button
                            onClick={() =>
                              reverseWorkerEntry(e.id, 'Authorized reversal').then(() => notify('success', 'Entry reversed.'))
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline"
                          >
                            <RotateCcw className="w-3 h-3" /> {t('reverse')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredEntries.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">{t('noRecords')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEntries.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500">{t('noRecords')}</div>
              ) : (
                filteredEntries.slice(0, 25).map((e) => (
                  <div key={e.id} className={`p-3.5 space-y-2 ${e.status === 'reversed' ? 'opacity-50' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{e.workerName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{e.workerCode} · {e.entryDate}</div>
                      </div>
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">{e.attendance}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-xs flex justify-between gap-2">
                      <span className="truncate">{e.workDescription}</span>
                      <span className="font-semibold tabular-nums shrink-0">
                        {formatNumber(e.quantity)} {e.unit} @ ₹{e.rate}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                      <div>
                        <span className="text-slate-500">{t('grossWage')}: </span>
                        <strong className="tabular-nums">{formatINR(e.grossAmount)}</strong>
                        {e.advancePaid > 0 && (
                          <span className="text-red-600 ml-1.5 tabular-nums">(-{formatINR(e.advancePaid)})</span>
                        )}
                      </div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {t('netPay')}: {formatINR(e.remainingWages)}
                      </div>
                    </div>
                    {e.status === 'active' && can('workers', 'delete') && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            reverseWorkerEntry(e.id, 'Authorized reversal').then(() => notify('success', 'Entry reversed.'))
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 hover:bg-red-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> {t('reverse')}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Instant Khoraki / Advance & Wage Settlement Slip (Matching Stitch right rail) */}
        <div className="space-y-4">
          <form onSubmit={handleSaveSlip} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-red-600" />
                <h3 className="text-sm font-bold font-display">{t('instantAdvanceTitle')}</h3>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSlipType('advance');
                  setSlipPurpose('Khoraki / Cash Advance');
                }}
                className={`py-1.5 rounded font-semibold ${
                  slipType === 'advance' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Advance / Upad
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlipType('wage_settlement');
                  setSlipPurpose('Weekly / Monthly Wage Payout');
                }}
                className={`py-1.5 rounded font-semibold ${
                  slipType === 'wage_settlement' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('settleWages')}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t('worker')} *</label>
              <select required value={slipWorkerId} onChange={(e) => setSlipWorkerId(e.target.value)} className={inputCls}>
                <option value="">-- Select Worker --</option>
                {activeWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name} (Pending: {formatINR(w.pendingWages)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={slipAmount}
                  onChange={(e) => setSlipAmount(e.target.value)}
                  className={`${inputCls} tabular-nums font-bold`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('paymentMethod')}</label>
                <select value={slipMethod} onChange={(e) => setSlipMethod(e.target.value)} className={inputCls}>
                  {mastersConfig.paymentMethods.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t('purpose')}</label>
              <input value={slipPurpose} onChange={(e) => setSlipPurpose(e.target.value)} className={inputCls} />
            </div>

            {/* Live Slip Preview matching Stitch Voucher Box */}
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-300 dark:border-slate-700 font-mono text-[11px] space-y-1">
              <div className="text-center font-bold text-slate-900 dark:text-white uppercase">
                {businessProfile.businessName}
              </div>
              <div className="flex justify-between pt-1">
                <span>Date: {entryDate}</span>
                <span>{slipType === 'advance' ? 'ADVANCE' : 'SETTLEMENT'}</span>
              </div>
              <div className="flex justify-between">
                <span>Worker:</span>
                <span className="font-bold">{selectedSlipWorker ? `${selectedSlipWorker.code} ${selectedSlipWorker.name}` : '—'}</span>
              </div>
              <div className="flex justify-between">
                <span>Amount:</span>
                <span className="font-bold text-red-600">{formatINR(Number(slipAmount || 0))} {slipMethod}</span>
              </div>
              {selectedSlipWorker && (
                <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700">
                  <span>Pending Bal:</span>
                  <span>{formatINR(selectedSlipWorker.pendingWages)}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] sm:min-h-0 py-2 px-3 text-xs font-semibold rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> {t('print')}
              </button>
              <button
                type="submit"
                disabled={savingSlip || !can('workers', 'add')}
                className="min-h-[44px] sm:min-h-0 py-2 px-3 text-xs font-bold rounded-lg sm:rounded bg-[#0F172A] hover:bg-slate-800 text-white flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {savingSlip ? '...' : t('postAdvance')}
              </button>
            </div>
          </form>

          {/* Recent Worker Slips */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">Recent Worker Payouts & Advances</h4>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {workerPayments.slice(0, 12).map((wp) => (
                <div key={wp.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{wp.workerName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {wp.slipNumber} · {wp.paymentDate} · {wp.paymentType}
                    </div>
                  </div>
                  <div className="font-bold tabular-nums text-red-600 shrink-0">{formatINR(wp.amount)}</div>
                </div>
              ))}
              {workerPayments.length === 0 && <div className="text-xs text-slate-500 text-center py-4">{t('noRecords')}</div>}
            </div>
          </div>
        </div>
      </div>

      <QuickMasterModal
        kind={quickModal}
        onClose={() => setQuickModal(null)}
        onCreated={(id) => {
          if (quickModal === 'worker') handleWorkerChange(id);
        }}
      />
    </div>
  );
};
