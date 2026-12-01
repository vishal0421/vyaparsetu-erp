import React, { useState } from 'react';
import { Lock, Mail, ShieldAlert, ShieldCheck, User as UserIcon, LogOut, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AccessDeniedBanner: React.FC<{ title?: string; body?: string }> = ({ title, body }) => {
  const { t } = useApp();
  return (
    <div className="max-w-xl mx-auto my-12 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 rounded-lg p-8 text-center">
      <div className="w-12 h-12 mx-auto rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mb-4">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white font-display">
        {title || t('accessDeniedTitle')}
      </h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {body || t('accessDeniedBody')}
      </p>
    </div>
  );
};

export const AuthScreen: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    lang,
    setLang,
    t,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendResetEmail,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    notify,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // State 1: Signed in via email/password, waiting for email verification
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 shadow-sm">
          <div className="w-12 h-12 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white font-display">{t('verifyEmailTitle')}</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('verifyEmailBody')}
          </p>
          <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
            Account: {firebaseUser.email}
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              onClick={async () => {
                setBusy(true);
                await refreshAuthUser();
                setBusy(false);
              }}
              disabled={busy}
              className="w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-semibold rounded transition-colors flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t('checkVerified')}
            </button>
            <button
              onClick={async () => {
                setBusy(true);
                try {
                  await resendVerificationEmail();
                  notify('success', 'Verification link sent.');
                } catch (e) {
                  notify('error', e instanceof Error ? e.message : 'Could not resend email.');
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy}
              className="w-full py-2 px-4 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium rounded hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {t('resendVerification')}
            </button>
            <button
              onClick={logout}
              className="w-full py-2 px-4 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t('logout')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // State 2: Verified user whose account is awaiting Admin activation
  if (firebaseUser && userProfile && !userProfile.active) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 shadow-sm">
          <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white font-display">{t('pendingApprovalTitle')}</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('pendingApprovalBody')}
          </p>
          <div className="mt-4 p-3 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <div><span className="font-semibold">Email:</span> {userProfile.email}</div>
            <div><span className="font-semibold">UID:</span> <span className="font-mono">{userProfile.uid}</span></div>
            <div><span className="font-semibold">Role:</span> {userProfile.roleId}</div>
          </div>
          <div className="mt-6 flex items-center gap-2">
            <button
              onClick={() => window.location.reload()}
              className="flex-1 py-2 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Check Status
            </button>
            <button
              onClick={logout}
              className="py-2 px-4 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium rounded hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t('logout')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        if (password.length < 6) throw new Error('Password must be at least 6 characters.');
        await signUpWithEmail(name, email, password);
        setInfoMsg('Account created! Please check your email inbox for the verification link.');
      } else {
        await sendResetEmail(email);
        setInfoMsg('Password reset link sent to your email.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md">
        {/* Top brand + language switch */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="VyaparSetu" className="w-9 h-9 rounded-lg" />
            <div>
              <div className="text-lg font-bold text-slate-900 dark:text-white leading-tight font-display">
                {t('appName')}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'gu' ? 'વ્યાપારસેતુ ERP' : 'VyaparSetu ERP'}
              </div>
            </div>
          </div>

          <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                lang === 'en' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ENG
            </button>
            <button
              type="button"
              onClick={() => setLang('gu')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                lang === 'gu' ? 'bg-[#0F172A] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ગુજરાતી
            </button>
          </div>
        </div>

        {/* Main Auth Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-7 shadow-sm">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white font-display">
              {mode === 'login' ? t('signInTitle') : mode === 'signup' ? t('signUp') : t('forgotPassword')}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('signInSubtitle')}</p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 p-3 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
              {infoMsg}
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-semibold rounded transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                {t('continueGoogle')}
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span>OR</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('fullName')}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rajesh Patel"
                    className="w-full h-9 pl-9 pr-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('email')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.in"
                  className="w-full h-9 pl-9 pr-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('password')}</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className="text-xs text-[#2563EB] hover:underline"
                    >
                      {t('forgotPassword')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-9 pl-9 pr-3 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded transition-colors disabled:opacity-60"
            >
              {busy
                ? '...'
                : mode === 'login'
                ? t('signIn')
                : mode === 'signup'
                ? t('signUp')
                : t('resetPassword')}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-600 dark:text-slate-400">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="text-[#2563EB] font-medium hover:underline"
              >
                {t('signUp')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="text-[#2563EB] font-medium hover:underline"
              >
                {t('backToLogin')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
