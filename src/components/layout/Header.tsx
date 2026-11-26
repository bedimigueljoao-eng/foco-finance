import React from 'react';
import { Menu, TrendingUp, AlertCircle, Sun, Moon, Lock } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { MonthSelector } from '../common/MonthSelector';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { formatKwanza } from '../../utils/formatters';

interface HeaderProps {
  onToggleMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu }) => {
  const {
    selectedMonth,
    setSelectedMonth,
    executiveSummary,
    currentMonthBreakdown,
    theme,
    toggleTheme,
    state,
    lockApp,
  } = useFinance();

  const hasDeficit = executiveSummary.personalCashAvailable < 0 || currentMonthBreakdown.isDeficit;

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-4 lg:px-8 py-2.5 sm:py-3 pt-[max(0.625rem,env(safe-area-inset-top))] transition-all">
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile Menu button & Month Selector */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer shrink-0"
            aria-label="Abrir menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <MonthSelector currentMonth={selectedMonth} onChangeMonth={setSelectedMonth} />
        </div>

        {/* Right: Quick KPIs, Theme Toggle, PIN Lock & PWA Install */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div
            className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
              hasDeficit
                ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
            }`}
          >
            {hasDeficit ? (
              <AlertCircle className="w-3.5 h-3.5 text-red-600" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span className="tabular-nums">
              Caixa Real:{' '}
              <strong className="font-bold">
                {formatKwanza(executiveSummary.personalCashAvailable)}
              </strong>
            </span>
          </div>

          <button
            onClick={toggleTheme}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
            title={theme === 'dark' ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
            aria-label={theme === 'dark' ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {state.security?.pinEnabled && (
            <button
              onClick={lockApp}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              title="Bloquear aplicação com PIN"
              aria-label="Bloquear aplicação com PIN"
            >
              <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </button>
          )}

          <div className="hidden sm:flex">
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </header>
  );
};
