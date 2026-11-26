import React, { useEffect, useState } from 'react';
import { WifiOff, X } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      setDismissed(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline || dismissed) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-30 flex items-center justify-between gap-2.5 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-amber-500/40 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="truncate">Modo Offline — Dados guardados localmente</span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0"
        aria-label="Ocultar aviso offline"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
