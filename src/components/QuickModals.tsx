import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createCustomer, createProduct, createVendor, createWorker } from '../services/erpService';
import { todayISO } from '../utils/format';

export type QuickModalKind = 'vendor' | 'customer' | 'product' | 'worker' | null;

interface QuickModalProps {
  kind: QuickModalKind;
  onClose: () => void;
  onCreated?: (id: string) => void;
}

export const QuickMasterModal: React.FC<QuickModalProps> = ({ kind, onClose, onCreated }) => {
  const { t, mastersConfig, notify } = useApp();
  const [saving, setSaving] = useState(false);

  // Shared fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('0');
  const [notes, setNotes] = useState('');

  // Product fields
  const [sku, setSku] = useState(`SKU-${Math.floor(1000 + Math.random() * 9000)}`);
  const [hsn, setHsn] = useState('');
  const [category, setCategory] = useState(mastersConfig.categories[0] || 'General');
  const [unit, setUnit] = useState(mastersConfig.units[0] || 'KG');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [gstRate, setGstRate] = useState('18');
  const [openingStock, setOpeningStock] = useState('0');
  const [minStock, setMinStock] = useState('10');

  // Worker fields
  const [workerCode, setWorkerCode] = useState(`WRK-${Math.floor(100 + Math.random() * 899)}`);
  const [wageType, setWageType] = useState<'piece' | 'daily' | 'hourly'>('piece');
  const [defaultRate, setDefaultRate] = useState('1');
  const [skillLevel, setSkillLevel] = useState('Skilled');

  if (!kind) return null;

  const titleMap: Record<Exclude<QuickModalKind, null>, string> = {
    vendor: t('addVendor'),
    customer: t('addCustomer'),
    product: t('addProduct'),
    worker: t('addWorker'),
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let id = '';
      if (kind === 'vendor') {
        id = await createVendor({
          name,
          phone,
          email,
          address,
          gstin,
          openingBalance: Number(openingBalance || 0),
          notes,
        });
      } else if (kind === 'customer') {
        id = await createCustomer({
          name,
          phone,
          email,
          address,
          gstin,
          openingBalance: Number(openingBalance || 0),
          creditLimit: Number(creditLimit || 0),
          notes,
        });
      } else if (kind === 'product') {
        id = await createProduct({
          name,
          sku,
          hsn,
          category,
          unit,
          purchasePrice: Number(purchasePrice || 0),
          sellingPrice: Number(sellingPrice || 0),
          gstRate: Number(gstRate || 0),
          openingStock: Number(openingStock || 0),
          minStock: Number(minStock || 0),
        });
      } else if (kind === 'worker') {
        id = await createWorker({
          code: workerCode,
          name,
          phone,
          address,
          joiningDate: todayISO(),
          wageType,
          defaultRate: Number(defaultRate || 0),
          skillLevel,
          notes,
        });
      }
      notify('success', t('savedSuccess'));
      onCreated?.(id);
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full h-11 sm:h-9 px-3 text-sm rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15';
  const labelCls = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg shadow-xl max-h-[92vh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">{titleMap[kind]}</h3>
          <button
            type="button"
            onClick={onClose}
            className="h-10 w-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          {(kind === 'vendor' || kind === 'customer') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className={labelCls}>{kind === 'vendor' ? t('vendor') : t('customer')} *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('phone')} *</label>
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('email')}</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('gstin')}</label>
                <input value={gstin} onChange={(e) => setGstin(e.target.value)} className={inputCls} placeholder="24AAAAA0000A1Z5" />
              </div>
              <div>
                <label className={labelCls}>{t('openingBalance')} (₹)</label>
                <input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className={inputCls} />
              </div>
              {kind === 'customer' && (
                <div>
                  <label className={labelCls}>{t('creditLimit')} (₹)</label>
                  <input type="number" step="0.01" min="0" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className={inputCls} />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className={labelCls}>{t('address')}</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {kind === 'product' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className={labelCls}>{t('product')} *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('sku')} *</label>
                <input required value={sku} onChange={(e) => setSku(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('hsn')}</label>
                <input value={hsn} onChange={(e) => setHsn(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('category')}</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                  {mastersConfig.categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>{t('unit')}</label>
                <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
                  {mastersConfig.units.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>{t('purchasePrice')} (₹)</label>
                <input type="number" step="0.01" min="0" required value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('sellingPrice')} (₹)</label>
                <input type="number" step="0.01" min="0" required value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('gstPercent')}</label>
                <input type="number" step="0.1" min="0" max="100" value={gstRate} onChange={(e) => setGstRate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('openingStock')}</label>
                <input type="number" step="0.01" min="0" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('minStock')}</label>
                <input type="number" step="0.01" min="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {kind === 'worker' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Worker Code *</label>
                <input required value={workerCode} onChange={(e) => setWorkerCode(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('worker')} *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('phone')}</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('wageType')}</label>
                <select value={wageType} onChange={(e) => setWageType(e.target.value as 'piece' | 'daily' | 'hourly')} className={inputCls}>
                  <option value="piece">{t('pieceRate')}</option>
                  <option value="daily">{t('dailyWage')}</option>
                  <option value="hourly">{t('hourlyWage')}</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>{t('defaultRate')} (₹)</label>
                <input type="number" step="0.01" min="0" required value={defaultRate} onChange={(e) => setDefaultRate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Skill / Role</label>
                <input value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold rounded-lg sm:rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold rounded-lg sm:rounded bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-60"
            >
              {saving ? t('saving') : t('save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
