import React, { useState } from 'react';
import {
  TrendingUp,
  Receipt,
  PiggyBank,
  ShieldCheck,
  CreditCard,
  Wallet,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Users,
  HandCoins,
  Info,
  X,
  Landmark,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { useFinance } from '../../context/FinanceContext';
import {
  ACCOUNT_TYPE_LABELS,
  formatKwanza,
  formatMonthShort,
  formatMonthYear,
  EXPENSE_CATEGORY_LABELS,
  roundKz,
} from '../../utils/formatters';
import { AlertBanner } from '../common/AlertBanner';
import { UnspentFundsModal } from '../common/UnspentFundsModal';
import { NavTab } from '../layout/Sidebar';

interface DashboardViewProps {
  onNavigateTab: (tab: NavTab, accountId?: string) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  family: '#3b82f6',
  transport: '#0284c7',
  education: '#6366f1',
  food: '#10b981',
  personal: '#8b5cf6',
  communication: '#06b6d4',
  housing: '#f59e0b',
  debt: '#ef4444',
  investments: '#14b8a6',
  leisure: '#ec4899',
  health: '#f43f5e',
  other: '#64748b',
};

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigateTab }) => {
  const {
    currentMonthBreakdown,
    simulatedYear,
    state,
    executiveSummary,
    thirdPartySummary,
    loansSummary,
    accountsSummary,
    dismissMigrationReport,
  } = useFinance();
  const [isUnspentModalOpen, setIsUnspentModalOpen] = useState(false);

  // 1. Category Breakdown for Pie Chart (uses realized outflows when present, otherwise planned view)
  const categoryMap = new Map<string, number>();
  currentMonthBreakdown.expenses.forEach((e) => {
    const val = e.realizedAmount > 0 ? e.realizedAmount : e.status === 'prevista' ? e.plannedAmount : 0;
    if (val > 0) {
      const cat = e.item.category;
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + val);
    }
  });

  const categoryPieData = Array.from(categoryMap.entries()).map(([cat, amount]) => ({
    name: EXPENSE_CATEGORY_LABELS[cat as keyof typeof EXPENSE_CATEGORY_LABELS] || cat,
    categoryKey: cat,
    value: amount,
  }));

  if (currentMonthBreakdown.totalRealizedGoalsContribution > 0) {
    categoryPieData.push({
      name: 'Metas (Poupança Real)',
      categoryKey: 'investments',
      value: currentMonthBreakdown.totalRealizedGoalsContribution,
    });
  }
  if (currentMonthBreakdown.totalRealizedDebtPayments > 0) {
    categoryPieData.push({
      name: 'Dívidas Pagas',
      categoryKey: 'debt',
      value: currentMonthBreakdown.totalRealizedDebtPayments,
    });
  }
  if (currentMonthBreakdown.emergencyFundContribution > 0) {
    categoryPieData.push({
      name: 'Fundo de Emergência',
      categoryKey: 'food',
      value: currentMonthBreakdown.emergencyFundContribution,
    });
  }

  // 2. Timeline chart data (12 months) with accurate cumulative Goals & Emergency Fund trajectories
  const simStartMonth = simulatedYear[0]?.month || state.selectedMonth;
  const simEndMonth = simulatedYear[simulatedYear.length - 1]?.month || state.selectedMonth;
  const goalsRunningMap = new Map<string, number>();
  for (const g of state.goals) {
    let appliedInWindow = 0;
    if (g.monthExecutions) {
      for (const [m, exec] of Object.entries(g.monthExecutions)) {
        if (
          m >= simStartMonth &&
          m <= simEndMonth &&
          exec.ledgerEntryId &&
          (exec.status === 'realizada' || exec.status === 'parcial')
        ) {
          appliedInWindow += roundKz(exec.realizedAmount);
        }
      }
    }
    goalsRunningMap.set(g.id, Math.max(0, roundKz(g.currentAmount) - appliedInWindow));
  }

  const timelineData = simulatedYear.map((m) => {
    for (const gc of m.goalsContributions) {
      goalsRunningMap.set(gc.goal.id, gc.accumulatedAfter);
    }
    const cumulativeGoalsTotal = Array.from(goalsRunningMap.values()).reduce(
      (sum, v) => sum + v,
      0
    );

    return {
      name: formatMonthShort(m.month),
      monthKey: m.month,
      rendimento: m.totalIncome,
      despesasRealizadas: m.totalRealizedExpenses,
      aporteMetasMes: m.totalPlannedGoalsContribution,
      metasAcumulado: cumulativeGoalsTotal,
      saldoAcumulado: m.finalBalance,
      fundoEmergencia: m.emergencyFundBalanceAfter,
    };
  });

  // 3. Planned vs Realized comparison
  const expensesWithRealized = currentMonthBreakdown.expenses.map((e) => ({
    name: e.item.name.length > 14 ? e.item.name.slice(0, 14) + '...' : e.item.name,
    previsto: e.plannedAmount,
    realizado: e.realizedAmount,
  }));

  const mr = state.migrationReport;

  return (
    <div className="space-y-7">
      {/* Migration Diagnostics Notice (if migrated from v1/v2) */}
      {mr && (
        <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-950 dark:text-blue-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block">
                Dados migrados da versão v{mr.migratedFromVersion} para FocoFinance 2.0 (Snapshot guardado: {mr.snapshotKey})
              </strong>
              <p className="mt-0.5 text-blue-800 dark:text-blue-200">
                Preservados: {mr.preservedCounts.incomes} rendimento(s), {mr.preservedCounts.expenses} despesa(s), {mr.preservedCounts.goals} meta(s), {mr.preservedCounts.debts} dívida(s).
              </p>
              {mr.fixedInconsistencies.length > 0 && (
                <ul className="mt-1 list-disc list-inside text-amber-800 dark:text-amber-300">
                  {mr.fixedInconsistencies.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
              {mr.warnings.length > 0 && (
                <ul className="mt-1 list-disc list-inside text-red-700 dark:text-red-300">
                  {mr.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <button
            onClick={dismissMigrationReport}
            className="p-1 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900 cursor-pointer"
            title="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Alerts Banner */}
      <AlertBanner />

      {/* Executive Hero Summary */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-6 md:p-8 shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold border border-blue-500/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Dashboard Executivo • {formatMonthYear(state.selectedMonth)}</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Património Líquido Pessoal: {formatKwanza(executiveSummary.personalNetWorth)}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Caixa Pessoal Real:{' '}
              <strong className={executiveSummary.personalCashAvailable < 0 ? 'text-red-400' : 'text-emerald-400'}>
                {formatKwanza(executiveSummary.personalCashAvailable)}
              </strong>{' '}
              • Previsão Orçamentada Fim do Mês:{' '}
              <strong className="text-blue-300">{formatKwanza(currentMonthBreakdown.finalBalance)}</strong>{' '}
              • Custódia de Terceiros (Separada):{' '}
              <strong className="text-amber-300">{formatKwanza(executiveSummary.thirdPartyCustodyTotal)}</strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <span className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold block">
                Caixa Pessoal Real
              </span>
              <span
                className={`text-xl font-black tracking-tight block mt-0.5 ${
                  executiveSummary.personalCashAvailable < 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {formatKwanza(executiveSummary.personalCashAvailable)}
              </span>
              <span className="text-[10px] text-slate-400">Sem valores previstos</span>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <span className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold block">
                Dinheiro Sob Gestão
              </span>
              <span className="text-xl font-black tracking-tight text-white block mt-0.5">
                {formatKwanza(executiveSummary.physicalCashUnderManagement)}
              </span>
              <span className="text-[10px] text-amber-300">Pessoal + Terceiros disp.</span>
            </div>
          </div>
        </div>
      </div>

      {/* SECÇÃO 1: FINANÇAS PESSOAIS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            1. Finanças Pessoais (Património Próprio)
          </h3>
          <span className="text-[11px] text-slate-400">
            Folga livre após obrigações previstas: <strong className="text-slate-700 dark:text-slate-200">{formatKwanza(currentMonthBreakdown.availablePersonalMoney)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
          <div
            onClick={() => onNavigateTab('incomes')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-emerald-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Rendimento do Mês</span>
              <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight tabular-nums">
              {formatKwanza(currentMonthBreakdown.totalRealizedIncome)}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Recebido real (Previsto: {formatKwanza(currentMonthBreakdown.totalIncome)})
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('expenses')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Saídas Previstas</span>
              <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600">
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
              {formatKwanza(currentMonthBreakdown.totalPlannedOutflows)}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Despesas + Metas + Dívidas + Reserva
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('expenses')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-indigo-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Despesas Realizadas</span>
              <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-indigo-900 dark:text-indigo-300 tracking-tight tabular-nums">
              {formatKwanza(currentMonthBreakdown.totalRealizedExpenses)}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Confirmadas pagas em consumo
            </span>
          </div>

          <div
            onClick={() => setIsUnspentModalOpen(true)}
            className="bg-emerald-50/30 dark:bg-emerald-950/20 p-4.5 rounded-2xl border border-emerald-200/90 dark:border-emerald-900/60 shadow-xs hover:border-emerald-400 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 mb-2">
              <span className="text-xs font-bold">Saldo Não Utilizado</span>
              <div className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 tracking-tight tabular-nums">
              {formatKwanza(currentMonthBreakdown.netMonthUnspentAvailable)}
            </p>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1 flex items-center justify-between">
              <span>Libertado no mês</span>
              <span className="underline">Alocar &rarr;</span>
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('planning')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Saldo Previsto Fim Mês</span>
              <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <p
              className={`text-xl font-black tracking-tight tabular-nums ${
                currentMonthBreakdown.finalBalance < 0 ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatKwanza(currentMonthBreakdown.finalBalance)}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Se todo o orçamento ocorrer
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('subaccounts')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-indigo-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Subcontas (Objetivos)</span>
              <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-indigo-700 dark:text-indigo-400 tracking-tight tabular-nums">
              {formatKwanza(executiveSummary.subAccountsTotal)}
            </p>
            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium mt-1 block">
              {(state.subAccounts || []).length} subconta(s) pessoais
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('emergency')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-teal-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Fundo de Emergência</span>
              <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-teal-800 dark:text-teal-400 tracking-tight tabular-nums">
              {formatKwanza(executiveSummary.emergencyFundBalance)}
            </p>
            <span className="text-[11px] text-teal-600 dark:text-teal-400 font-medium mt-1 block">
              Reserva própria (transferência interna)
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('goals')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-purple-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Metas Financeiras</span>
              <div className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600">
                <PiggyBank className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-purple-800 dark:text-purple-400 tracking-tight tabular-nums">
              {formatKwanza(executiveSummary.goalsAccumulatedTotal)}
            </p>
            <span className="text-[11px] text-purple-600 dark:text-purple-400 font-medium mt-1 block">
              {state.goals.length} meta(s) definidas
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('debts')}
            className="bg-white dark:bg-slate-900 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-red-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
              <span className="text-xs font-semibold">Dívidas & Passivos</span>
              <div className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-red-600 dark:text-red-400 tracking-tight tabular-nums">
              {formatKwanza(executiveSummary.personalLiabilitiesTotal)}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Dívidas ({formatKwanza(executiveSummary.personalDebtsTotal)}) + Emp. Rec. ({formatKwanza(executiveSummary.receivedLoansOwedTotal)})
            </span>
          </div>
        </div>
      </section>

      {/* SECÇÃO 2 & 3: O DINHEIRO DOS OUTROS (CARTÃO RESUMO) + EMPRÉSTIMOS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* O Dinheiro dos Outros — Strictly summary card with total sum of all people */}
        <section
          onClick={() => onNavigateTab('third_parties')}
          className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-amber-200/80 dark:border-amber-900/50 shadow-xs hover:border-amber-400 transition cursor-pointer space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                  2. O Dinheiro dos Outros
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Somatório total de todas as pessoas (isolado do seu património)
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/40 flex items-baseline justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
                Somatório Total ({state.thirdPartyPeople.length} pessoa{state.thirdPartyPeople.length === 1 ? '' : 's'})
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {formatKwanza(thirdPartySummary.totalThirdPartyCustody)}
              </span>
            </div>
            <div className="text-right text-[11px] space-y-0.5 tabular-nums">
              <span className="block text-emerald-700 dark:text-emerald-400 font-bold">
                Disp.: {formatKwanza(thirdPartySummary.totalThirdPartyAvailableToReturn)}
              </span>
              {thirdPartySummary.totalThirdPartyInAuthorizedUse > 0 && (
                <span className="block text-amber-700 dark:text-amber-300 font-semibold">
                  Em uso: {formatKwanza(thirdPartySummary.totalThirdPartyInAuthorizedUse)}
                </span>
              )}
            </div>
          </div>

          {thirdPartySummary.people.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              {thirdPartySummary.people.slice(0, 4).map((ps) => (
                <div
                  key={ps.person.id}
                  className="flex items-center justify-between text-xs px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/40"
                >
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{ps.person.name}</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatKwanza(ps.custodyBalance)}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      (disp. {formatKwanza(ps.availableForReturn)})
                    </span>
                  </span>
                </div>
              ))}
              {thirdPartySummary.people.length > 4 && (
                <p className="text-[11px] text-slate-400 text-right pt-0.5">
                  + {thirdPartySummary.people.length - 4} outra(s) pessoa(s)
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">Nenhum saldo de terceiros registado.</p>
          )}
        </section>

        {/* Empréstimos */}
        <section
          onClick={() => onNavigateTab('loans')}
          className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-400 transition cursor-pointer space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
                <HandCoins className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                  3. Empréstimos (Concedidos & Recebidos)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Separação entre capital próprio, terceiros e passivos
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30">
              <span className="text-blue-700 dark:text-blue-300 block text-[11px]">A Receber (Pessoal)</span>
              <span className="text-base font-black text-blue-700 dark:text-blue-400 tabular-nums">
                {formatKwanza(loansSummary.personalGrantedReceivable)}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30">
              <span className="text-amber-700 dark:text-amber-300 block text-[11px]">A Receber (Terc.)</span>
              <span className="text-base font-black text-amber-700 dark:text-amber-400 tabular-nums">
                {formatKwanza(loansSummary.thirdPartyFundedReceivable)}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-red-50/60 dark:bg-red-950/30">
              <span className="text-red-700 dark:text-red-300 block text-[11px]">Recebidos a Pagar</span>
              <span className="text-base font-black text-red-600 dark:text-red-400 tabular-nums">
                {formatKwanza(loansSummary.totalReceivedOwed)}
              </span>
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1">
            <span>{loansSummary.grantedActiveCount} concedido(s) em aberto</span>
            <span>{loansSummary.receivedActiveCount} recebido(s) por liquidar</span>
          </div>
        </section>
      </div>

      {/* SECÇÃO 4: NOS BANCOS (AGRUPADO POR BANCO COM NOMES E SALDOS DAS PESSOAS) */}
      <section className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                4. Nos Bancos (Pessoas e Saldos por Banco)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Veja agrupado em cada banco quem lá tem dinheiro e o respectivo saldo
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('accounts')}
            className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            <span>Gerir Contas & Transferir</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {accountsSummary.accounts.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            Nenhuma conta configurada. Crie bancos e locais em «Contas & Bancos».
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {accountsSummary.accounts.map((accSum) => (
              <div
                key={accSum.account.id}
                onClick={() => onNavigateTab('accounts', accSum.account.id)}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 hover:border-blue-400 transition cursor-pointer space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {accSum.account.name}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-700 shrink-0">
                      {ACCOUNT_TYPE_LABELS[accSum.account.type].split(' ')[0]}
                    </span>
                  </div>
                  <p className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {formatKwanza(accSum.totalPhysicalBalance)}
                  </p>
                </div>

                {/* Grouped Owners & Balances inside this Bank */}
                <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-700 text-[11px]">
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span>Titular (Meu Dinheiro)</span>
                    <span className="tabular-nums">{formatKwanza(accSum.personalTotalBalance)}</span>
                  </div>
                  {accSum.subAccountsBreakdown.map((sa) => (
                    <div
                      key={sa.subAccountId}
                      className="flex items-center justify-between text-indigo-700 dark:text-indigo-300 pl-2 text-[10px]"
                    >
                      <span>• Subconta {sa.subAccountName}</span>
                      <span className="font-semibold tabular-nums">{formatKwanza(sa.balance)}</span>
                    </div>
                  ))}
                  {accSum.thirdPartyBreakdown.map((tp) => (
                    <div
                      key={tp.personId}
                      className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-semibold"
                    >
                      <span>{tp.personName}</span>
                      <span className="tabular-nums">{formatKwanza(tp.balance)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Gráficos Principais */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Distribuição do Dinheiro</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Orçamento e execução em {formatMonthYear(state.selectedMonth)}
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={95}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {categoryPieData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={
                        CATEGORY_COLORS[entry.categoryKey] ||
                        `hsl(${(index * 45) % 360}, 70%, 50%)`
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: any) => [formatKwanza(Number(value)), 'Valor']}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                  layout="horizontal"
                  verticalAlign="bottom"
                  align="center"
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Evolução do Saldo Previsto</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saldo transportado mês a mês nos próximos 12 meses
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData}>
                <defs>
                  <linearGradient id="colorSaldo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickFormatter={(val) =>
                    Math.abs(val) >= 1000 ? `${Math.round(val / 1000)}k` : `${val}`
                  }
                />
                <Tooltip
                  formatter={(value: any) => [formatKwanza(Number(value)), 'Saldo Previsto']}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
                <Area
                  type="monotone"
                  name="Saldo Previsto"
                  dataKey="saldoAcumulado"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorSaldo)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Poupanças & Fundo de Emergência</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Evolução acumulada da reserva de segurança vs metas financeiras
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData}>
                <defs>
                  <linearGradient id="colorEF" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorMetas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickFormatter={(val) =>
                    Math.abs(val) >= 1000 ? `${Math.round(val / 1000)}k` : `${val}`
                  }
                />
                <Tooltip
                  formatter={(value: any, name: any) => [formatKwanza(Number(value)), String(name)]}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  name="Fundo de Emergência"
                  dataKey="fundoEmergencia"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  fill="url(#colorEF)"
                />
                <Area
                  type="monotone"
                  name="Poupança em Metas"
                  dataKey="metasAcumulado"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  fill="url(#colorMetas)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Previsto vs Realizado de Despesas</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Controlo de desvios e valores não utilizados</p>
            </div>
            <button
              onClick={() => onNavigateTab('expenses')}
              className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Gerir Despesas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={expensesWithRealized.slice(0, 7)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={(val) => `${Math.round(val / 1000)}k`} />
                <Tooltip
                  formatter={(value: any) => [formatKwanza(Number(value)), '']}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar name="Previsto" dataKey="previsto" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar name="Realizado" dataKey="realizado" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <UnspentFundsModal isOpen={isUnspentModalOpen} onClose={() => setIsUnspentModalOpen(false)} />
    </div>
  );
};
