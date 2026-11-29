import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  User,
  MapPin,
  Briefcase,
  LogIn,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import {
  ACTIVE_REGIONS,
  ALL_REGIONS,
  DEFAULT_REGION_CODE,
  RegionCode,
} from '../config/regions';
import { useLanguage } from '../context/LanguageContext';
import { SUPER_ADMIN_EMAIL } from '../hooks/useSuperAdmin';
import { submitUserLogin, submitUserSignup } from '../utils/authClient';
import {
  activateOrResetAdminCloudPassword,
  sendUnifiedPasswordReset,
  signInAdminWithEmailPassword,
  signInUnifiedWithGoogle,
} from '../utils/firebaseAdminAdapter';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AuthUser } from './RegionBlockedScreen';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'signup';
  onClose: () => void;
  onAuthSuccess: (user: AuthUser) => void;
  onRouteToAdmin?: () => void;
  autoRouteToAdmin?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialTab = 'login',
  onClose,
  onAuthSuccess,
  onRouteToAdmin,
  autoRouteToAdmin = true,
}) => {
  const { lang } = useLanguage();
  const [tab, setTab] = useState<'login' | 'signup'>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [profile, setProfile] = useState('autonome');
  const [region, setRegion] = useState<RegionCode>(DEFAULT_REGION_CODE);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showResetUsersHint, setShowResetUsersHint] = useState(false);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const resetFeedback = () => {
    setError(null);
    setInfo(null);
    setShowResetUsersHint(false);
    setUnauthorizedDomain(null);
    setEmailProviderDisabled(false);
  };

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      resetFeedback();
      setPassword('');
      setShowPassword(false);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchTab = (nextTab: 'login' | 'signup') => {
    setTab(nextTab);
    resetFeedback();
    setPassword('');
    setShowPassword(false);
  };

  const completeAdminAuth = (fbUser: {
    uid: string;
    displayName: string | null;
    email: string | null;
  }) => {
    onAuthSuccess({
      id: fbUser.uid,
      fullName: fbUser.displayName || 'Ferline Zogni — Admin STARTBILL',
      email: fbUser.email || SUPER_ADMIN_EMAIL,
      role: 'super_admin',
      region: 'CA',
      currency: 'CAD',
      regionActive: true,
    });
    onClose();
    if (autoRouteToAdmin) {
      onRouteToAdmin?.();
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        const fbRes = await signInAdminWithEmailPassword(cleanEmail, password);
        if (fbRes.ok && fbRes.user) {
          completeAdminAuth(fbRes.user);
          return;
        }
        if (fbRes.emailProviderDisabled) {
          setEmailProviderDisabled(true);
        } else {
          setError(
            fbRes.error ||
              (lang === 'fr'
                ? 'Adresse courriel ou mot de passe incorrect.'
                : 'Invalid email or password.')
          );
        }
        return;
      }

      const result = await submitUserLogin({ email, password });
      if (!result.ok || !result.user) {
        setError(
          result.error ||
            (lang === 'fr' ? 'Impossible de se connecter.' : 'Unable to sign in.')
        );
        return;
      }
      onAuthSuccess(result.user);
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    resetFeedback();
    setIsLoading(true);
    try {
      const res = await signInUnifiedWithGoogle();
      if (!res.ok || !res.user) {
        if (res.unauthorizedDomain) {
          setUnauthorizedDomain(res.unauthorizedDomain);
        } else {
          setError(
            res.error ||
              (lang === 'fr'
                ? 'Erreur lors de la connexion Google.'
                : 'Google sign-in failed.')
          );
        }
        return;
      }

      if (res.isSuperAdmin) {
        completeAdminAuth(res.user);
        return;
      }

      onAuthSuccess({
        id: res.user.uid,
        fullName:
          res.user.displayName ||
          (res.user.email ? res.user.email.split('@')[0] : 'Utilisateur STARTBILL'),
        email: res.user.email || '',
        role: 'user',
        region: 'CA',
        profile: 'autonome',
        currency: 'CAD',
        regionActive: true,
      });
      onClose();
    } catch {
      setError(
        lang === 'fr'
          ? 'Erreur lors de la connexion Google.'
          : 'Error signing in with Google.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    resetFeedback();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(
        lang === 'fr'
          ? 'Saisissez d’abord votre adresse courriel ci-dessus pour recevoir le lien de réinitialisation.'
          : 'Enter your email address above first to receive a password reset link.'
      );
      return;
    }

    setIsLoading(true);
    try {
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        const res = await activateOrResetAdminCloudPassword();
        if (res.emailProviderDisabled) {
          setEmailProviderDisabled(true);
          return;
        }
        if (!res.ok) {
          setError(
            res.error ||
              (lang === 'fr'
                ? 'Impossible d’envoyer le courriel de réinitialisation.'
                : 'Unable to send reset email.')
          );
          return;
        }
        setShowResetUsersHint(true);
        setInfo(
          res.message ||
            `Un lien de réinitialisation a été envoyé à ${SUPER_ADMIN_EMAIL}.`
        );
        return;
      }

      const res = await sendUnifiedPasswordReset(cleanEmail);
      if (res.emailProviderDisabled) {
        setEmailProviderDisabled(true);
        return;
      }
      if (!res.ok) {
        setError(
          res.error ||
            (lang === 'fr'
              ? 'Impossible d’envoyer le courriel de réinitialisation.'
              : 'Unable to send reset email.')
        );
        return;
      }
      setInfo(res.message || null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        const res = await activateOrResetAdminCloudPassword(password);
        if (res.emailProviderDisabled) {
          setEmailProviderDisabled(true);
          return;
        }
        if (!res.ok) {
          setError(
            res.error ||
              (lang === 'fr'
                ? 'Impossible d’initialiser le compte.'
                : 'Unable to initialize account.')
          );
          return;
        }
        setPassword('');
        setTab('login');
        if (res.mode === 'reset_sent') {
          setShowResetUsersHint(true);
        }
        setInfo(
          res.message ||
            `Un lien de confirmation a été envoyé à ${SUPER_ADMIN_EMAIL}.`
        );
        return;
      }

      const result = await submitUserSignup({
        fullName,
        email,
        password,
        profile,
        region,
      });
      if (!result.ok || !result.user) {
        setError(
          result.error ||
            "StartBill n'est pas encore disponible dans votre région."
        );
        return;
      }
      onAuthSuccess(result.user);
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickTestAccount = async (testEmail: string) => {
    setTab('login');
    resetFeedback();
    setEmail(testEmail);
    setPassword('');
    setIsLoading(true);
    try {
      const result = await submitUserLogin({
        email: testEmail,
        isDemoQuickLogin: true,
      });
      if (result.ok && result.user) {
        onAuthSuccess(result.user);
        onClose();
        return;
      }
      setError(result.error || 'Connexion test indisponible.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyDomain = async () => {
    const domainToCopy = unauthorizedDomain || 'startbill.app';
    try {
      await navigator.clipboard.writeText(domainToCopy);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
  const firebaseAuthProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
  const firebaseAuthUsersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md bg-white dark:bg-[#0c1e3d] border border-blue-100 dark:border-blue-900 rounded-2xl p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
          className="absolute top-5 right-5 text-slate-400 hover:text-blue-950 dark:hover:text-white p-1 rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Onglets Connexion / Inscription */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-blue-50 dark:bg-blue-950/70 border border-blue-100 dark:border-blue-900 mb-6 mr-8">
          <button
            type="button"
            onClick={() => switchTab('login')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              tab === 'login'
                ? 'bg-white dark:bg-blue-600 text-blue-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-blue-300'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Connexion' : 'Log in'}</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('signup')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              tab === 'signup'
                ? 'bg-white dark:bg-blue-600 text-blue-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-blue-300'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Inscription' : 'Sign up'}</span>
          </button>
        </div>

        {unauthorizedDomain && (
          <div className="mb-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-2.5">
            <p className="font-semibold">
              {lang === 'fr'
                ? `Domaine « ${unauthorizedDomain} » à autoriser pour Google Sign-In`
                : `Authorize domain "${unauthorizedDomain}" for Google Sign-In`}
            </p>
            <p className="text-[11px] text-amber-900/90 dark:text-amber-200 leading-relaxed">
              {lang === 'fr' ? (
                <>
                  Ajoutez{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono">
                    {unauthorizedDomain}
                  </code>{' '}
                  dans <strong>Firebase Authentication → Settings → Authorized domains</strong>.
                </>
              ) : (
                <>
                  Add{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono">
                    {unauthorizedDomain}
                  </code>{' '}
                  in <strong>Firebase Authentication → Settings → Authorized domains</strong>.
                </>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyDomain}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700"
              >
                {copiedDomain ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'fr' ? 'Copié' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'fr'
                        ? `Copier ${unauthorizedDomain}`
                        : `Copy ${unauthorizedDomain}`}
                    </span>
                  </>
                )}
              </button>
              <a
                href={firebaseAuthSettingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white"
              >
                <span>{lang === 'fr' ? 'Ouvrir Firebase Auth' : 'Open Firebase Auth'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        {emailProviderDisabled && (
          <div className="mb-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-2.5">
            <p className="font-semibold">
              {lang === 'fr'
                ? 'Activez la méthode « E-mail/Mot de passe » dans Firebase'
                : 'Enable Email/Password in Firebase Authentication'}
            </p>
            <p className="text-[11px] text-amber-900/90 dark:text-amber-200 leading-relaxed">
              {lang === 'fr' ? (
                <>
                  Dans Firebase Console → Authentication → Sign-in method, activez{' '}
                  <strong>Email/Password</strong> puis enregistrez.
                </>
              ) : (
                <>
                  In Firebase Console → Authentication → Sign-in method, enable{' '}
                  <strong>Email/Password</strong> and save.
                </>
              )}
            </p>
            <a
              href={firebaseAuthProvidersUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white"
            >
              <span>
                {lang === 'fr' ? 'Ouvrir Sign-in method' : 'Open Sign-in method'}
              </span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-lg text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {info && (
          <div className="mb-4 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
              <span className="leading-relaxed">{info}</span>
            </div>
            {showResetUsersHint && (
              <a
                href={firebaseAuthUsersUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline pl-6"
              >
                <span>
                  {lang === 'fr'
                    ? 'Gérer l’utilisateur dans Firebase Console → Users'
                    : 'Manage user in Firebase Console → Users'}
                </span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {tab === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h3 className="text-xl font-bold text-blue-950 dark:text-white">
                {lang === 'fr' ? 'Accéder à votre espace' : 'Sign in to STARTBILL'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-blue-200 mt-1">
                {lang === 'fr'
                  ? 'Connectez-vous avec votre courriel, votre mot de passe ou Google.'
                  : 'Sign in with your email, password, or Google.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-blue-200 mb-1">
                {lang === 'fr' ? 'Adresse courriel *' : 'Email address *'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@entreprise.ca"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-blue-200">
                  {lang === 'fr' ? 'Mot de passe *' : 'Password *'}
                </label>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleForgotPassword}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                >
                  {lang === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors shadow-xs"
            >
              {isLoading
                ? lang === 'fr'
                  ? 'Connexion...'
                  : 'Signing in...'
                : lang === 'fr'
                ? 'Se connecter'
                : 'Sign in'}
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-blue-100 dark:border-blue-900" />
              <span className="mx-3 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-blue-400">
                {lang === 'fr' ? 'ou' : 'or'}
              </span>
              <div className="flex-grow border-t border-blue-100 dark:border-blue-900" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading}
              className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg text-sm font-semibold border border-slate-300 dark:border-blue-700 bg-white dark:bg-blue-950/60 text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-blue-900/60 disabled:opacity-60 transition-colors shadow-xs"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {lang === 'fr' ? 'Continuer avec Google' : 'Continue with Google'}
              </span>
            </button>

            <p className="text-center text-xs text-slate-600 dark:text-blue-200">
              {lang === 'fr' ? 'Pas encore de compte ?' : "Don't have an account yet?"}{' '}
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                {lang === 'fr' ? 'Créer un compte Canada' : 'Create an account'}
              </button>
            </p>

            {/* Comptes de test pour vérifier le verrouillage CA vs blocage AF/HT en 1 clic */}
            <div className="pt-3 border-t border-blue-100 dark:border-blue-900/60 space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-blue-300 block">
                {lang === 'fr'
                  ? 'Accès rapide (comptes de test MVP) :'
                  : 'Quick access (MVP test accounts):'}
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleQuickTestAccount('demo@startbill.ca')}
                  className="text-left px-3 py-1.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs text-blue-900 dark:text-blue-100 flex items-center justify-between transition-colors"
                >
                  <span>🇨🇦 demo@startbill.ca</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                    CA (Actif)
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleQuickTestAccount('test-af@startbill.ca')}
                  className="text-left px-3 py-1.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between transition-colors"
                >
                  <span>🌍 test-af@startbill.ca</span>
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                    AF (Bientôt)
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleQuickTestAccount('test-ht@startbill.ca')}
                  className="text-left px-3 py-1.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between transition-colors"
                >
                  <span>🇭🇹 test-ht@startbill.ca</span>
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                    HT (Bientôt)
                  </span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <h3 className="text-xl font-bold text-blue-950 dark:text-white">
                {lang === 'fr' ? 'Créer un compte STARTBILL' : 'Create a STARTBILL account'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-blue-200 mt-1">
                {lang === 'fr'
                  ? 'Ouvert exclusivement aux entrepreneurs du Canada (CAD) pour la V1.'
                  : 'Exclusively open to Canadian businesses (CAD) for V1 launch.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-blue-200 mb-1">
                {lang === 'fr' ? 'Nom complet / Entreprise *' : 'Full name / Company *'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required={email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Sophie Tremblay"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-blue-200 mb-1">
                {lang === 'fr' ? 'Adresse courriel professionnelle *' : 'Work email *'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@entreprise.ca"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-blue-200 mb-1">
                {lang === 'fr'
                  ? 'Mot de passe * (minimum 8 caractères)'
                  : 'Password * (minimum 8 characters)'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 caractères"
                  className="w-full pl-9 pr-10 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-blue-200 mb-1">
                  {lang === 'fr' ? 'Profil' : 'Profile'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <select
                    value={profile}
                    onChange={(e) => setProfile(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                  >
                    <option value="autonome">
                      {lang === 'fr' ? 'Travailleur autonome' : 'Freelancer'}
                    </option>
                    <option value="commercant">
                      {lang === 'fr' ? 'Commerçant' : 'Merchant'}
                    </option>
                    <option value="pme">PME / SMB</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-blue-200 mb-1">
                  {lang === 'fr' ? 'Région *' : 'Region *'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value as RegionCode)}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-blue-50/30 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-blue-950 dark:text-white"
                  >
                    {ALL_REGIONS.map((r) => {
                      const active = ACTIVE_REGIONS.includes(r.code);
                      return (
                        <option key={r.code} value={r.code} disabled={!active}>
                          {r.flag} {lang === 'fr' ? r.label : r.labelEn} ({r.devise})
                          {!active
                            ? lang === 'fr'
                              ? ' — Bientôt disponible'
                              : ' — Coming soon'
                            : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors shadow-xs"
            >
              {isLoading
                ? lang === 'fr'
                  ? 'Création...'
                  : 'Creating...'
                : lang === 'fr'
                ? 'Créer mon compte Canada'
                : 'Create Canada account'}
            </button>

            <p className="text-center text-xs text-slate-600 dark:text-blue-200">
              {lang === 'fr' ? 'Déjà inscrit ?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => switchTab('login')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                {lang === 'fr' ? 'Se connecter' : 'Sign in'}
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
