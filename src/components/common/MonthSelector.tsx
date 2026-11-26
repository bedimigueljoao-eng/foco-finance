import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { addMonths, formatMonthShort, formatMonthYear } from '../../utils/formatters';

interface MonthSelectorProps {
  currentMonth: string;
  onChangeMonth: (month: string) => void;
  className?: string;
}

export const MonthSelector: React.FC<MonthSelectorProps> = ({
  currentMonth,
  onChangeMonth,
  className = '',
}) => {
  const handlePrev = () => {
    onChangeMonth(addMonths(currentMonth, -1));
  };

  const handleNext = () => {
    onChangeMonth(addMonths(currentMonth, 1));
  };

  const handleQuickNov26 = () => {
    onChangeMonth('2026-11');
  };

  return (
    <div
      className={`inline-flex items-center gap-0.5 sm:gap-1 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-0.5 sm:p-1 ${className}`}
    >
      <button
        onClick={handlePrev}
        className="min-h-[36px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
        title="Mês anterior"
        aria-label="Mês anterior"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1">
        <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 dark:text-blue-400 shrink-0 hidden sm:block" />
        <span className="sm:hidden text-xs font-bold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
          {formatMonthShort(currentMonth)}
        </span>
        <span className="hidden sm:inline text-sm font-semibold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
          {formatMonthYear(currentMonth)}
        </span>
      </div>

      <button
        onClick={handleNext}
        className="min-h-[36px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
        title="Próximo mês"
        aria-label="Próximo mês"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {currentMonth !== '2026-11' && (
        <button
          onClick={handleQuickNov26}
          className="ml-0.5 px-2 py-1.5 sm:py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 dark:hover:bg-blue-900/70 rounded-lg transition cursor-pointer whitespace-nowrap"
          title="Voltar ao início (Novembro 2026)"
        >
          Início
        </button>
      )}
    </div>
  );
};
