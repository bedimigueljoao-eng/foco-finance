import React, { useState, useEffect } from 'react';
import { Sparkles, Check, Percent, Landmark } from 'lucide-react';
import { Modal } from './Modal';
import { formatKwanza } from '../../utils/formatters';
import { useFinance } from '../../context/FinanceContext';

interface PartialPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemName: string;
  itemTypeLabel?: string; // 'Despesa' | 'Meta Financeira' | 'Dívida'
  plannedAmount: number;
  initialRealizedAmount?: number;
  initialAccountId?: string;
  showAccountSelect?: boolean;
  onConfirm: (realizedAmount: number, accountId?: string) => void;
}

export const PartialPaymentModal: React.FC<PartialPaymentModalProps> = ({
  isOpen,
  onClose,
  itemName,
  itemTypeLabel = 'Despesa',
  plannedAmount,
  initialRealizedAmount,
  initialAccountId,
  showAccountSelect = false,
  onConfirm,
}) => {
  const { state } = useFinance();
  const defaultHalf = Math.round(plannedAmount * 0.5);
  const [amount, setAmount] = useState<number>(defaultHalf);
  const [accountId, setAccountId] = useState<string>(initialAccountId || '');

  useEffect(() => {
    if (isOpen) {
      if (
        initialRealizedAmount !== undefined &&
        initialRealizedAmount > 0 &&
        initialRealizedAmount < plannedAmount
      ) {
        setAmount(initialRealizedAmount);
      } else {
        setAmount(defaultHalf);
      }
      setAccountId(initialAccountId || '');
    }
  }, [isOpen, initialRealizedAmount, plannedAmount, defaultHalf, initialAccountId]);

  const unspent = Math.max(0, plannedAmount - amount);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeAmount = Math.max(0, Math.min(plannedAmount, Number(amount) || 0));
    onConfirm(safeAmount, accountId || undefined);
    onClose();
  };

  const setPreset = (percentage: number) => {
    setAmount(Math.round(plannedAmount * percentage));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registar Pagamento Parcial"
      subtitle={`Introduza o valor que foi efectivamente pago para ${itemTypeLabel.toLowerCase()}`}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Item Info Card */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {itemTypeLabel}
            </span>
            <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
              {formatKwanza(plannedAmount)} (Previsto)
            </span>
          </div>
          <h4 className="text-base font-bold text-slate-900 dark:text-white">{itemName}</h4>
        </div>

        {/* Amount Input */}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Valor Efectivamente Pago (Kz) *
          </label>
          <div className="relative">
            <input
              type="number"
              min="0"
              max={plannedAmount}
              step="1"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full pl-4 pr-14 py-3 rounded-xl border-2 border-amber-300 dark:border-amber-600 focus:border-amber-500 focus:outline-none text-lg font-black text-slate-900 dark:text-white bg-amber-50/20 dark:bg-amber-950/20 tabular-nums"
              placeholder="0"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
              Kz
            </span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            Introduza o valor pago ou seleccione um dos atalhos rápidos abaixo:
          </span>
        </div>

        {/* Quick presets */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setPreset(0.5)}
            className="flex-1 min-h-[42px] py-2 px-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-900 dark:text-amber-200 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>50% ({formatKwanza(defaultHalf)})</span>
          </button>
          <button
            type="button"
            onClick={() => setPreset(0.25)}
            className="min-h-[42px] py-2 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            25%
          </button>
          <button
            type="button"
            onClick={() => setPreset(0.75)}
            className="min-h-[42px] py-2 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            75%
          </button>
        </div>

        {/* Optional Account Selector */}
        {showAccountSelect && state.accounts.length > 0 && (
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Conta / Banco (Opcional)</span>
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="">Sem conta específica / Usar padrão</option>
              {state.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Live Calculation Preview */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-emerald-900 dark:text-emerald-200 font-semibold">Valor contabilizado como gasto:</span>
            <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">{formatKwanza(amount)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-emerald-900 dark:text-emerald-200 font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Saldo não utilizado:</span>
            </span>
            <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
              +{formatKwanza(unspent)}
            </span>
          </div>
          <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-snug pt-1.5 border-t border-emerald-200/60 dark:border-emerald-900/60">
            A diferença de <strong>{formatKwanza(unspent)}</strong> não será debitada e passa a integrar o seu saldo acumulado disponível.
          </p>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 sm:bg-transparent hover:bg-slate-200 sm:hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-sm shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>Confirmar</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
