import React, { useState } from 'react';
import { AlertTriangle, AlertCircle, Info, ChevronDown, ChevronUp } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatMonthYear } from '../../utils/formatters';

export const AlertBanner: React.FC = () => {
  const { alerts, selectedMonth } = useFinance();
  const [expanded, setExpanded] = useState(true);

  if (alerts.length === 0) return null;

  const criticalAlerts = alerts.filter((a) => a.type === 'error');
  const warningAlerts = alerts.filter((a) => a.type === 'warning');

  const mainAlert = criticalAlerts[0] || warningAlerts[0] || alerts[0];
  const isCritical = criticalAlerts.length > 0;

  return (
    <div
      className={`rounded-2xl border p-3.5 sm:p-4 shadow-xs transition-all duration-200 ${
        isCritical
          ? 'bg-red-50/95 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-100'
          : 'bg-amber-50/95 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-100'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
          <div
            className={`p-2 rounded-xl flex-shrink-0 ${
              isCritical
                ? 'bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-300'
                : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
            }`}
          >
            {isCritical ? (
              <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : (
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70">
                  {isCritical ? 'Atenção Crítica' : 'Aviso'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatMonthYear(selectedMonth)}
                </span>
              </div>

              {alerts.length > 1 && (
                <button
                  onClick={() => setExpanded(!expanded)}
                  className="flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white/75 dark:bg-slate-900/60 hover:bg-white text-slate-700 dark:text-slate-200 transition cursor-pointer shrink-0"
                >
                  <span>{alerts.length} avisos</span>
                  {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            <h4 className="text-sm font-bold mt-1.5 text-slate-900 dark:text-white leading-snug">
              {mainAlert.title}
            </h4>
            <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
              {mainAlert.message}
            </p>
          </div>
        </div>
      </div>

      {expanded && alerts.length > 1 && (
        <div className="mt-3 pt-3 border-t border-black/10 dark:border-white/10 space-y-2">
          {alerts.slice(1).map((a) => (
            <div
              key={a.id}
              className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 bg-white/65 dark:bg-slate-900/60 p-2.5 rounded-xl border border-black/5 dark:border-white/5"
            >
              {a.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white">{a.title}</p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">{a.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
