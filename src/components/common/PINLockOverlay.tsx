import React, { useState } from 'react';
import { Lock, ShieldCheck, Delete, AlertCircle } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';

export const PINLockOverlay: React.FC = () => {
  const { isLocked, unlockApp } = useFinance();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  if (!isLocked) return null;

  const handleDigit = (digit: string) => {
    if (pin.length >= 6) return;
    setError(null);
    setPin((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pin.length < 4 || checking) return;
    setChecking(true);
    const ok = await unlockApp(pin);
    setChecking(false);
    if (!ok) {
      setError('PIN incorrecto. Tente novamente.');
      setPin('');
    } else {
      setPin('');
      setError(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-7 text-white shadow-2xl space-y-5 sm:space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">FocoFinance Protegido</h2>
          <p className="text-xs text-slate-400">
            Introduza o seu PIN local para aceder aos seus dados financeiros
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* PIN dots */}
          <div className="flex items-center justify-center gap-3 py-2">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full transition ${
                  idx < pin.length
                    ? 'bg-blue-500 scale-110 shadow-sm shadow-blue-500/50'
                    : idx < 4
                    ? 'bg-slate-700'
                    : 'bg-slate-800/60'
                }`}
              />
            ))}
          </div>

          {error && (
            <div className="flex items-center justify-center gap-1.5 text-xs text-red-400 bg-red-950/50 border border-red-900/60 py-2 px-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-lg font-bold transition cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={handleBackspace}
              className="py-3.5 rounded-2xl bg-slate-800/60 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
              title="Apagar"
            >
              <Delete className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-lg font-bold transition cursor-pointer"
            >
              0
            </button>
            <button
              type="submit"
              disabled={pin.length < 4 || checking}
              className="py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
            >
              Entrar
            </button>
          </div>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Autenticação local offline (SHA-256)</span>
        </div>
      </div>
    </div>
  );
};
