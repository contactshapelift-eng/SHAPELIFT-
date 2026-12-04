import React from 'react';
import { Leaf, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'Une petite brise inattendue est survenue. Ton jardin est en sécurité.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        friendly = 'Accès refusé pour cette action. Vérifie ta connexion ou tes droits de programme.';
      }
    } catch {
      if (error.message && !error.message.includes('{')) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FBFCF6] dark:bg-[#061810] px-6 py-12 text-[#07452C] dark:text-[#F4F7F2]">
          <div className="max-w-md w-full rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/15 p-8 text-center shadow-lg">
            <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/30 flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4]">
              <Leaf className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-semibold">Un instant de pause</h1>
            <p className="mt-2 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 py-3 text-sm font-medium min-h-[44px] hover:opacity-90 transition-opacity"
            >
              <RefreshCw className="w-4 h-4" />
              Recharger l’application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
