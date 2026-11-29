import React from 'react';
import { ShieldAlert, Lock, ArrowLeft } from 'lucide-react';
import { SUPER_ADMIN_EMAIL } from '../../hooks/useSuperAdmin';
import { AuthModal } from '../../components/AuthModal';

export interface AdminSessionState {
  authenticated: boolean;
  setupRequired?: boolean;
  envManaged?: boolean;
  staticHostDetected?: boolean;
  authMode?: 'node' | 'firebase';
  backendError?: string | null;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    region: string;
  } | null;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  totpVerified: boolean;
  csrfToken: string;
}

interface AdminAuthGateProps {
  sessionState: AdminSessionState;
  nonAdminLoggedInEmail?: string | null;
  onClearStandardSession?: () => Promise<void> | void;
  onSessionUpdated: (next: AdminSessionState) => void;
  onRetrySession?: () => void;
  onExitAdmin: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  sessionState,
  nonAdminLoggedInEmail,
  onClearStandardSession,
  onSessionUpdated,
  onExitAdmin,
}) => {
  const isForbiddenStandardUser =
    Boolean(nonAdminLoggedInEmail) &&
    nonAdminLoggedInEmail?.toLowerCase() !== SUPER_ADMIN_EMAIL;

  if (isForbiddenStandardUser && !sessionState.authenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#071328] p-4">
        <div className="w-full max-w-md bg-white dark:bg-[#0c1e3d] border border-red-200 dark:border-red-900 rounded-2xl p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center justify-center text-red-600 dark:text-red-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Accès refusé
            </h1>
            <p className="text-sm text-slate-600 dark:text-blue-200">
              Le compte <span className="font-semibold">{nonAdminLoggedInEmail}</span> ne dispose pas des privilèges Super Administrateur.
            </p>
          </div>
          <div className="space-y-2.5">
            {onClearStandardSession && (
              <button
                type="button"
                onClick={() => onClearStandardSession()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
              >
                <Lock className="w-4 h-4" />
                <span>Déconnecter ce compte et me connecter en Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExitAdmin}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold text-slate-700 dark:text-blue-200 border border-slate-200 dark:border-blue-800 hover:bg-slate-50 dark:hover:bg-blue-950 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retourner à l’accueil</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#071328]">
      <AuthModal
        isOpen={true}
        initialTab="login"
        onClose={onExitAdmin}
        autoRouteToAdmin={false}
        onAuthSuccess={(user) => {
          if (user.role === 'super_admin') {
            onSessionUpdated({
              authenticated: true,
              setupRequired: false,
              staticHostDetected: true,
              authMode: 'firebase',
              backendError: null,
              user: {
                id: user.id,
                fullName: user.fullName,
                email: user.email,
                role: 'super_admin',
                region: 'CA',
              },
              mustChangePassword: false,
              totpEnabled: false,
              totpVerified: true,
              csrfToken: 'firebase-auth',
            });
          } else {
            try {
              localStorage.setItem('startbill_user', JSON.stringify(user));
            } catch {
              // Ignore storage errors
            }
            onExitAdmin();
          }
        }}
      />
    </div>
  );
};
