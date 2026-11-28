import React, { useState } from 'react';
import {
  LineChart as LineChartIcon,
  Sliders,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import { useFinance } from '../../context/FinanceContext';
import {
  formatKwanza,
  formatMonthShort,
  formatMonthYear,
  roundKz,
} from '../../utils/formatters';
import { exportSimulationToCSV, ExportResult } from '../../services/storage';

export const SimulatorView: React.FC = () => {
  const { selectedMonth, currentMonthBreakdown, getSimulation } = useFinance();

  const [horizonMonths, setHorizonMonths] = useState<number>(12);
  const [extraIncomeBonus, setExtraIncomeBonus] = useState<number>(0);
  const [expenseReductionPercent, setExpenseReductionPercent] = useState<number>(0);
  const [extraMonthlySavings, setExtraMonthlySavings] = useState<number>(0);
  const [exportFeedback, setExportFeedback] = useState<ExportResult | null>(null);

  // Generate baseline simulation
  const baselineSimulation = getSimulation(horizonMonths, selectedMonth);

  // Apply scenario adjustments if sliders are moved
  const simulation = baselineSimulation.map((monthData) => {
    const baseExpenses =
      monthData.totalRealizedExpenses > 0
        ? monthData.totalRealizedExpenses
        : monthData.totalPlannedExpenses;
    const baseGoals =
      monthData.totalRealizedGoalsContribution > 0
        ? monthData.totalRealizedGoalsContribution
        : monthData.totalPlannedGoalsContribution;
    const baseDebts =
      monthData.totalRealizedDebtPayments > 0
        ? monthData.totalRealizedDebtPayments
        : monthData.totalPlannedDebtPayments;

    const adjustedIncome = roundKz(monthData.totalIncome + extraIncomeBonus);
    const adjustedExpenses = roundKz(baseExpenses * (1 - expenseReductionPercent / 100));
    const adjustedGoals = roundKz(baseGoals + extraMonthlySavings);
    const netFlow =
      adjustedIncome -
      adjustedExpenses -
      adjustedGoals -
      baseDebts -
      monthData.emergencyFundContribution;

    return {
      ...monthData,
      totalIncome: adjustedIncome,
      totalExpenses: adjustedExpenses,
      totalPlannedExpenses: adjustedExpenses,
      totalRealizedExpenses: adjustedExpenses,
      totalGoalsContribution: adjustedGoals,
      totalPlannedGoalsContribution: adjustedGoals,
      totalRealizedGoalsContribution: adjustedGoals,
      netCashFlow: netFlow,
    };
  });

  // Re-chain balances for scenario starting from currentMonthBreakdown.initialBalance
  let runningBal = currentMonthBreakdown.initialBalance;
  const simulatedMonths = simulation.map((m) => {
    const finalBal = runningBal + m.netCashFlow;
    const item = {
      ...m,
      initialBalance: runningBal,
      finalBalance: finalBal,
      isDeficit: finalBal < 0,
    };
    runningBal = finalBal;
    return item;
  });

  // Chart data
  const chartData = simulatedMonths.map((m) => ({
    name: formatMonthShort(m.month),
    monthKey: m.month,
    saldoAcumulado: m.finalBalance,
    rendimentos: m.totalIncome,
    despesas: m.totalExpenses,
    poupanca: m.totalGoalsContribution + m.emergencyFundContribution,
    fundoEmergencia: m.emergencyFundBalanceAfter,
  }));

  const finalAccumulatedBalance = simulatedMonths[simulatedMonths.length - 1]?.finalBalance ?? 0;
  const totalSavedAcrossPeriod = simulatedMonths.reduce(
    (acc, m) => acc + m.totalGoalsContribution + m.emergencyFundContribution,
    0
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
              <LineChartIcon className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">Simulador Financeiro de Futuro</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Projecte o seu património, metas e saldos a 3, 6, 12, 24 ou 36 meses
          </p>
        </div>

        {/* Horizon Picker */}
        <div className="grid grid-cols-5 sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl w-full sm:w-auto">
          {[3, 6, 12, 24, 36].map((h) => (
            <button
              key={h}
              onClick={() => setHorizonMonths(h)}
              className={`px-2 sm:px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                horizonMonths === h
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
            >
              {h}m
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Scenario Tester Sliders */}
      <div className="bg-gradient-to-r from-blue-900 via-slate-900 to-indigo-950 text-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-lg border border-slate-800">
        <div className="flex items-center gap-2 mb-4">
          <Sliders className="w-5 h-5 text-blue-400 shrink-0" />
          <h3 className="text-sm sm:text-base font-bold">Simular Cenários Alternativos («E se...?»)</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-6 text-xs">
          {/* Slider 1: Renda extra mensal */}
          <div className="space-y-2 bg-white/5 p-3.5 sm:p-4 rounded-2xl border border-white/10">
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-300 font-medium">Aumento Mensal:</span>
              <span className="font-extrabold text-emerald-400 tabular-nums shrink-0">
                +{formatKwanza(extraIncomeBonus)}/mês
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="200000"
              step="10000"
              value={extraIncomeBonus}
              onChange={(e) => setExtraIncomeBonus(Number(e.target.value))}
              className="w-full h-6 accent-emerald-500 cursor-pointer"
            />
            <span className="text-[10px] text-slate-400 block">
              Simule novo salário, promoções ou negócios extras.
            </span>
          </div>

          {/* Slider 2: Redução de Despesas */}
          <div className="space-y-2 bg-white/5 p-3.5 sm:p-4 rounded-2xl border border-white/10">
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-300 font-medium">Corte de Gastos:</span>
              <span className="font-extrabold text-blue-400 tabular-nums shrink-0">
                {expenseReductionPercent}% de redução
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="40"
              step="5"
              value={expenseReductionPercent}
              onChange={(e) => setExpenseReductionPercent(Number(e.target.value))}
              className="w-full h-6 accent-blue-500 cursor-pointer"
            />
            <span className="text-[10px] text-slate-400 block">
              Simule a disciplina de cortar despesas de lazer e gastos pontuais.
            </span>
          </div>

          {/* Slider 3: Poupança Adicional */}
          <div className="space-y-2 bg-white/5 p-3.5 sm:p-4 rounded-2xl border border-white/10">
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-300 font-medium">Aporte Extra Metas:</span>
              <span className="font-extrabold text-purple-400 tabular-nums shrink-0">
                +{formatKwanza(extraMonthlySavings)}/mês
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100000"
              step="5000"
              value={extraMonthlySavings}
              onChange={(e) => setExtraMonthlySavings(Number(e.target.value))}
              className="w-full h-6 accent-purple-500 cursor-pointer"
            />
            <span className="text-[10px] text-slate-400 block">
              Acelere a conclusão das suas metas de vida.
            </span>
          </div>
        </div>

        {(extraIncomeBonus > 0 || expenseReductionPercent > 0 || extraMonthlySavings > 0) && (
          <div className="mt-4 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs text-blue-300">
              Cenário personalizado activo — resultados recalculados dinamicamente.
            </span>
            <button
              onClick={() => {
                setExtraIncomeBonus(0);
                setExpenseReductionPercent(0);
                setExtraMonthlySavings(0);
              }}
              className="self-start sm:self-auto text-xs text-white underline hover:text-blue-300 cursor-pointer py-1"
            >
              Repor valores originais
            </button>
          </div>
        )}
      </div>

      {/* Resultados do Horizonte */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Saldo em {horizonMonths} Meses
          </span>
          <p
            className={`text-lg sm:text-2xl font-black mt-1 tabular-nums ${
              finalAccumulatedBalance < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatKwanza(finalAccumulatedBalance)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">Património líquido em conta</span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Total Poupado
          </span>
          <p className="text-lg sm:text-2xl font-black text-purple-800 dark:text-purple-400 mt-1 tabular-nums">
            {formatKwanza(totalSavedAcrossPeriod)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">Metas + Emergência</span>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Exportar Projecção</span>
            <p className="text-xs text-slate-700 dark:text-slate-200 font-semibold mt-0.5">
              Guarde a simulação em CSV
            </p>
          </div>
          <button
            onClick={async () => {
              const res = await exportSimulationToCSV(simulatedMonths);
              setExportFeedback(res);
              setTimeout(() => setExportFeedback(null), 6000);
            }}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {exportFeedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            exportFeedback.success
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span>
            {exportFeedback.success
              ? exportFeedback.savedLocation
                ? `CSV guardado em ${exportFeedback.savedLocation}`
                : `Ficheiro ${exportFeedback.filename} exportado com sucesso.`
              : exportFeedback.error}
          </span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(exportFeedback.content);
            }}
            className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800 border border-current/20 text-[11px] font-bold cursor-pointer"
          >
            Copiar CSV
          </button>
        </div>
      )}

      {/* Main Simulation Chart: Evolução do Saldo Acumulado ao longo do tempo */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Evolução Temporal do Saldo e das Poupanças
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Projecção contínua mês a mês para o horizonte de {horizonMonths} meses
            </p>
          </div>
        </div>

        <div className="h-64 sm:h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="simSaldoGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="simEFGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                tickFormatter={(val) => `${Math.round(val / 1000)}k`}
              />
              <Tooltip
                formatter={(val: any) => [formatKwanza(Number(val)), '']}
                contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Area
                type="monotone"
                name="Saldo Final Previsto"
                dataKey="saldoAcumulado"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#simSaldoGrad)"
              />
              <Area
                type="monotone"
                name="Fundo de Emergência"
                dataKey="fundoEmergencia"
                stroke="#0284c7"
                strokeWidth={2}
                fill="url(#simEFGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly Timeline Table (Section 10 Requirements: rendimento, despesas, metas que começam/terminam, saldo acumulado) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Quadro Mensal de Simulação ({horizonMonths} Meses)
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            De {formatMonthShort(selectedMonth)} até{' '}
            {formatMonthShort(simulatedMonths[simulatedMonths.length - 1]?.month || '')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="p-3 sm:p-3.5 pl-4 sm:pl-6">Mês</th>
                <th className="p-3 sm:p-3.5">Rendimento</th>
                <th className="p-3 sm:p-3.5">Despesas</th>
                <th className="p-3 sm:p-3.5">Alocação Metas</th>
                <th className="p-3 sm:p-3.5">Fundo Emergência</th>
                <th className="p-3 sm:p-3.5">Saldo Acumulado</th>
                <th className="p-3 sm:p-3.5 pr-4 sm:pr-6">Marcos das Metas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {simulatedMonths.map((m) => (
                <tr
                  key={m.month}
                  className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition ${
                    m.isDeficit ? 'bg-red-50/40 dark:bg-red-950/20' : ''
                  }`}
                >
                  <td className="p-3 sm:p-3.5 pl-4 sm:pl-6 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {formatMonthYear(m.month)}
                  </td>
                  <td className="p-3 sm:p-3.5 text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap tabular-nums">
                    +{formatKwanza(m.totalIncome)}
                  </td>
                  <td className="p-3 sm:p-3.5 text-slate-800 dark:text-slate-200 font-semibold whitespace-nowrap tabular-nums">
                    -{formatKwanza(m.totalExpenses)}
                  </td>
                  <td className="p-3 sm:p-3.5 text-purple-700 dark:text-purple-400 font-semibold whitespace-nowrap tabular-nums">
                    {m.totalGoalsContribution > 0 ? `-${formatKwanza(m.totalGoalsContribution)}` : '0 Kz'}
                  </td>
                  <td className="p-3 sm:p-3.5 text-teal-700 dark:text-teal-400 font-semibold whitespace-nowrap tabular-nums">
                    {m.emergencyFundContribution > 0 ? `-${formatKwanza(m.emergencyFundContribution)}` : '0 Kz'}
                  </td>
                  <td className="p-3 sm:p-3.5 whitespace-nowrap tabular-nums">
                    <span
                      className={`font-black ${
                        m.finalBalance < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatKwanza(m.finalBalance)}
                    </span>
                  </td>
                  <td className="p-3 sm:p-3.5 pr-4 sm:pr-6">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {m.goalsStarted.map((g) => (
                        <span
                          key={`st-${g.id}`}
                          className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
                        >
                          Inicia: {g.name}
                        </span>
                      ))}
                      {m.goalsCompleted.map((g) => (
                        <span
                          key={`cp-${g.id}`}
                          className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold"
                        >
                          Concluída: {g.name} 🎉
                        </span>
                      ))}
                      {m.goalsStarted.length === 0 && m.goalsCompleted.length === 0 && (
                        <span className="text-slate-400 text-[11px]">—</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
