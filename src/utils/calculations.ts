/**
 * Central Financial Calculation Engine for FocoFinance 2.0
 *
 * Princípios auditados e garantidos:
 * 1. Aritmética inteira em Kwanzas (roundKz) sem erros de arredondamento.
 * 2. Separação estrita entre Previsto (planeado) e Realizado (caixa efectivo).
 * 3. Rendimentos anuais activos apenas a cada 12 meses a partir de startMonth.
 * 4. Fundo de Emergência e Metas tratados como transferências de carteira dentro do património pessoal.
 * 5. Dinheiro de Terceiros 100% isolado do Património Pessoal.
 * 6. Empréstimos Recebidos aumentam caixa e passivo — NUNCA entram como rendimento.
 * 7. Empréstimos Concedidos distinguem origem pessoal vs origem terceiro autorizado.
 * 8. Saldo não realizado nunca gera rendimento fictício nem duplicação ao ser alocado.
 */

import {
  AccountLocation,
  AccountPersonBreakdown,
  AccountsGlobalSummary,
  AccountSubAccountBreakdown,
  AccountSummary,
  Debt,
  EmergencyFund,
  EssentialCriteria,
  ExecutionStatus,
  ExecutivePatrimonySummary,
  Expense,
  FinancialGoal,
  GoalsPortfolioSummary,
  Income,
  LedgerEntry,
  Loan,
  LoansGlobalSummary,
  MonthlyBreakdown,
  SubAccount,
  ThirdPartyGlobalSummary,
  ThirdPartyMovement,
  ThirdPartyPerson,
  ThirdPartyPersonSummary,
  UnspentAllocation,
  UnspentOriginItem,
} from '../types/finance';
import { addMonths, getMonthsDiff, maxMonth, roundKz } from './formatters';

export const DEFAULT_ESSENTIAL_CRITERIA: EssentialCriteria = {
  priorities: ['essential'],
  categories: ['family', 'housing', 'food', 'transport'],
  includeFixed: true,
};

/**
 * Checks if an income is active in targetMonth.
 * Supports 'one_time', 'monthly', and 'annual' (every 12 months from startMonth).
 */
export function isIncomeActiveInMonth(income: Income, targetMonth: string): boolean {
  if (!income.active) return false;

  if (income.frequency === 'one_time') {
    return income.startMonth === targetMonth;
  }

  if (income.startMonth > targetMonth) {
    return false;
  }

  if (income.endMonth && income.endMonth < targetMonth) {
    return false;
  }

  if (income.frequency === 'annual') {
    const diff = getMonthsDiff(income.startMonth, targetMonth);
    return diff >= 0 && diff % 12 === 0;
  }

  // Monthly recurring
  return true;
}

/**
 * Checks if an expense is active in targetMonth:
 * - 'variavel': ONLY in startMonth
 * - 'fixa': recurring starting from startMonth until endMonth or paused
 */
export function isExpenseActiveInMonth(expense: Expense, targetMonth: string): boolean {
  if (expense.isPaused) return false;

  if (expense.recurrence === 'variavel') {
    return expense.startMonth === targetMonth;
  }

  if (expense.startMonth > targetMonth) {
    return false;
  }

  if (expense.endMonth && expense.endMonth < targetMonth) {
    return false;
  }

  return true;
}

/**
 * Calculates essential monthly expenses using configurable criteria
 */
export function calculateEssentialExpenses(
  expenses: Expense[],
  targetMonth: string,
  criteria: EssentialCriteria = DEFAULT_ESSENTIAL_CRITERIA
): number {
  return roundKz(
    expenses
      .filter((e) => isExpenseActiveInMonth(e, targetMonth))
      .filter(
        (e) =>
          criteria.priorities.includes(e.priority) ||
          (criteria.includeFixed && e.recurrence === 'fixa') ||
          criteria.categories.includes(e.category)
      )
      .reduce((sum, e) => sum + roundKz(e.amount), 0)
  );
}

export function calculateGoalsSummary(goals: FinancialGoal[]): GoalsPortfolioSummary {
  let totalPlannedTarget = 0;
  let totalAccumulated = 0;
  let activeCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  let completedCount = 0;
  let withdrawnCount = 0;
  let totalConqueredValue = 0;
  let totalWithdrawnValue = 0;

  for (const g of goals) {
    const target = Math.max(0, roundKz(g.targetAmount));
    const current = Math.max(0, roundKz(g.currentAmount));
    const withdrawn = Math.max(0, roundKz(g.withdrawnAmount || 0));

    if (g.status === 'withdrawn') {
      withdrawnCount++;
      totalConqueredValue += target;
      totalWithdrawnValue += withdrawn > 0 ? withdrawn : target;
      // Levantada / Encerrada: sai do Total Previsto ativo e do Saldo Acumulado
      continue;
    }

    if (g.status === 'completed' || (target > 0 && current >= target)) {
      completedCount++;
      totalConqueredValue += target;
      totalWithdrawnValue += withdrawn;
      // Alcançada (com eventual levantamento parcial): reduz previsto pelo valor já levantado
      const effectiveTarget = Math.max(0, target - withdrawn);
      totalPlannedTarget += effectiveTarget;
      totalAccumulated += current;
      continue;
    }

    activeCount++;
    if (g.status === 'not_started') {
      notStartedCount++;
    } else if (g.status === 'in_progress') {
      inProgressCount++;
    }

    totalPlannedTarget += target;
    totalAccumulated += current;
  }

  const overallProgressPercent =
    totalPlannedTarget > 0
      ? Math.min(100, Math.round((totalAccumulated / totalPlannedTarget) * 100))
      : 0;

  return {
    totalPlannedTarget,
    totalAccumulated,
    overallProgressPercent,
    activeCount,
    inProgressCount,
    notStartedCount,
    completedCount,
    withdrawnCount,
    totalConqueredValue,
    totalWithdrawnValue,
  };
}

/**
 * Computes projected completion month for a goal starting from max(referenceMonth, goal.startMonth)
 */
export function calculateGoalProjection(
  goal: FinancialGoal,
  currentAccumulated?: number,
  referenceMonth?: string
): {
  remainingAmount: number;
  monthsNeeded: number;
  projectedEndMonth: string;
  isDelayed: boolean;
  isOnSchedule: boolean;
} {
  const effectiveBaseMonth = referenceMonth
    ? maxMonth(referenceMonth, goal.startMonth)
    : goal.startMonth;

  if (goal.status === 'completed' || goal.status === 'withdrawn') {
    return {
      remainingAmount: 0,
      monthsNeeded: 0,
      projectedEndMonth: effectiveBaseMonth,
      isDelayed: false,
      isOnSchedule: true,
    };
  }

  const accumulated = roundKz(
    currentAccumulated !== undefined ? currentAccumulated : goal.currentAmount
  );
  const target = roundKz(goal.targetAmount);
  const remaining = Math.max(0, target - accumulated);

  if (remaining === 0) {
    return {
      remainingAmount: 0,
      monthsNeeded: 0,
      projectedEndMonth: effectiveBaseMonth,
      isDelayed: false,
      isOnSchedule: true,
    };
  }

  const monthly = roundKz(goal.monthlyContribution);
  if (monthly <= 0) {
    return {
      remainingAmount: remaining,
      monthsNeeded: 999,
      projectedEndMonth: 'Sem previsão',
      isDelayed: true,
      isOnSchedule: false,
    };
  }

  const monthsNeeded = Math.ceil(remaining / monthly);
  // If current referenceMonth already has a confirmed realization for this goal, future months start next month
  const alreadyRealizedInRef =
    referenceMonth &&
    goal.monthExecutions?.[referenceMonth] &&
    (goal.monthExecutions[referenceMonth].status === 'realizada' ||
      goal.monthExecutions[referenceMonth].status === 'parcial' ||
      goal.monthExecutions[referenceMonth].status === 'nao_realizada');

  const firstContributionMonth = alreadyRealizedInRef
    ? addMonths(effectiveBaseMonth, 1)
    : effectiveBaseMonth;

  const projectedEndMonth = addMonths(firstContributionMonth, Math.max(0, monthsNeeded - 1));

  let isDelayed = false;
  if (goal.desiredCompletionDate) {
    isDelayed = projectedEndMonth > goal.desiredCompletionDate;
  }

  return {
    remainingAmount: remaining,
    monthsNeeded,
    projectedEndMonth,
    isDelayed,
    isOnSchedule: !isDelayed,
  };
}

/**
 * Computes projected completion month for a debt starting from max(referenceMonth, debt.startMonth)
 */
export function calculateDebtProjection(
  debt: Debt,
  currentRemaining?: number,
  referenceMonth?: string
): {
  remainingAmount: number;
  monthsNeeded: number;
  projectedEndMonth: string;
} {
  const remaining = Math.max(
    0,
    roundKz(currentRemaining !== undefined ? currentRemaining : debt.remainingAmount)
  );
  const effectiveBaseMonth = referenceMonth
    ? maxMonth(referenceMonth, debt.startMonth)
    : debt.startMonth;

  if (remaining <= 0) {
    return {
      remainingAmount: 0,
      monthsNeeded: 0,
      projectedEndMonth: effectiveBaseMonth,
    };
  }

  const monthly = roundKz(debt.monthlyPayment);
  if (monthly <= 0) {
    return {
      remainingAmount: remaining,
      monthsNeeded: 999,
      projectedEndMonth: 'Sem previsão',
    };
  }

  const monthsNeeded = Math.ceil(remaining / monthly);
  const alreadyRealizedInRef =
    referenceMonth &&
    debt.monthExecutions?.[referenceMonth] &&
    (debt.monthExecutions[referenceMonth].status === 'realizada' ||
      debt.monthExecutions[referenceMonth].status === 'parcial' ||
      debt.monthExecutions[referenceMonth].status === 'nao_realizada');

  const firstPaymentMonth = alreadyRealizedInRef
    ? addMonths(effectiveBaseMonth, 1)
    : effectiveBaseMonth;

  const projectedEndMonth = addMonths(firstPaymentMonth, Math.max(0, monthsNeeded - 1));

  return {
    remainingAmount: remaining,
    monthsNeeded,
    projectedEndMonth,
  };
}

/**
 * Resolves execution amounts cleanly:
 * - 'prevista': realized = 0, projected = planned, unspent = 0
 * - 'realizada': realized = planned, projected = planned, unspent = 0
 * - 'parcial': realized = clamped, projected = realized, unspent = planned - realized
 * - 'nao_realizada': realized = 0, projected = 0, unspent = planned
 */
function resolveExecutionAmounts(
  plannedAmount: number,
  exec?: { status: ExecutionStatus; realizedAmount: number }
): {
  status: ExecutionStatus;
  realizedAmount: number;
  projectedAmount: number;
  unspentAmount: number;
} {
  const planned = Math.max(0, roundKz(plannedAmount));
  if (!exec || exec.status === 'prevista') {
    return {
      status: 'prevista',
      realizedAmount: 0,
      projectedAmount: planned,
      unspentAmount: 0,
    };
  }

  if (exec.status === 'realizada') {
    return {
      status: 'realizada',
      realizedAmount: planned,
      projectedAmount: planned,
      unspentAmount: 0,
    };
  }

  if (exec.status === 'parcial') {
    const realized = Math.max(0, Math.min(planned, roundKz(exec.realizedAmount)));
    return {
      status: 'parcial',
      realizedAmount: realized,
      projectedAmount: realized,
      unspentAmount: Math.max(0, planned - realized),
    };
  }

  // nao_realizada
  return {
    status: 'nao_realizada',
    realizedAmount: 0,
    projectedAmount: 0,
    unspentAmount: planned,
  };
}

/**
 * Generates single-month breakdown separating Realized Cash vs Planned Projections
 */
export function calculateMonthlyBreakdown(params: {
  month: string;
  initialBalance: number;
  initialRealizedBalance?: number;
  incomes: Income[];
  expenses: Expense[];
  goals: FinancialGoal[];
  emergencyFund: EmergencyFund;
  debts: Debt[];
  unspentAllocations: UnspentAllocation[];
  goalsAccumulatedMap: Map<string, number>;
  debtsRemainingMap: Map<string, number>;
  emergencyFundBalance: number;
  essentialCriteria?: EssentialCriteria;
  ledger?: LedgerEntry[];
}): MonthlyBreakdown {
  const {
    month,
    initialBalance: rawInitialBalance,
    initialRealizedBalance: rawInitialRealized,
    incomes,
    expenses,
    goals,
    emergencyFund,
    debts,
    unspentAllocations,
    goalsAccumulatedMap,
    debtsRemainingMap,
    emergencyFundBalance: rawEfBalance,
    essentialCriteria = DEFAULT_ESSENTIAL_CRITERIA,
    ledger = [],
  } = params;

  const initialBalance = roundKz(rawInitialBalance);
  const initialRealizedBalance = roundKz(
    rawInitialRealized !== undefined ? rawInitialRealized : rawInitialBalance
  );
  const emergencyFundBalance = roundKz(rawEfBalance);

  // 1. Incomes (Separating planned vs actually received)
  const activeIncomes = incomes.filter((inc) => isIncomeActiveInMonth(inc, month));
  let projectedIncomeSum = 0;
  let realizedIncomeSum = 0;
  let plannedActiveIncomeSum = 0;

  const incomesList = activeIncomes.map((inc) => {
    const plannedAmount = Math.max(0, roundKz(inc.amount));
    const exec = inc.monthExecutions?.[month];
    const resolved = resolveExecutionAmounts(plannedAmount, exec);

    plannedActiveIncomeSum += plannedAmount;
    projectedIncomeSum += resolved.projectedAmount;
    realizedIncomeSum += resolved.realizedAmount;

    return {
      item: inc,
      plannedAmount,
      realizedAmount: resolved.realizedAmount,
      amount: resolved.projectedAmount, // Projected/active amount for tables
      status: resolved.status,
    };
  });

  // 2. Expenses with strict prevista vs realizada separation
  const activeExpenses = expenses.filter((exp) => isExpenseActiveInMonth(exp, month));
  const unspentOrigins: UnspentOriginItem[] = [];

  let totalPlannedExpenses = 0;
  let totalProjectedExpenses = 0;
  let totalRealizedExpenses = 0;

  const expensesList = activeExpenses.map((exp) => {
    const plannedAmount = Math.max(0, roundKz(exp.amount));
    const resolved = resolveExecutionAmounts(plannedAmount, exp.monthExecutions?.[month]);

    totalPlannedExpenses += plannedAmount;
    totalProjectedExpenses += resolved.projectedAmount;
    totalRealizedExpenses += resolved.realizedAmount;

    if (resolved.unspentAmount > 0) {
      unspentOrigins.push({
        sourceType: 'expense',
        id: exp.id,
        name: exp.name,
        plannedAmount,
        realizedAmount: resolved.realizedAmount,
        unspentAmount: resolved.unspentAmount,
        status: resolved.status,
      });
    }

    return {
      item: exp,
      plannedAmount,
      realizedAmount: resolved.realizedAmount,
      status: resolved.status,
      unspentAmount: resolved.unspentAmount,
    };
  });

  const totalFixedExpenses = expensesList
    .filter((e) => e.item.recurrence === 'fixa')
    .reduce((sum, e) => sum + e.plannedAmount, 0);

  const totalVariableExpenses = expensesList
    .filter((e) => e.item.recurrence === 'variavel')
    .reduce((sum, e) => sum + e.plannedAmount, 0);

  const totalFamilyExpenses = expensesList
    .filter((e) => e.item.category === 'family')
    .reduce((sum, e) => sum + e.plannedAmount, 0);

  const totalPersonalExpenses = expensesList
    .filter((e) => e.item.category === 'personal')
    .reduce((sum, e) => sum + e.plannedAmount, 0);

  // 3. Financial Goals
  const goalsContributions: MonthlyBreakdown['goalsContributions'] = [];
  const goalsStarted: FinancialGoal[] = [];
  const goalsCompleted: FinancialGoal[] = [];

  let totalPlannedGoalsContribution = 0;
  let totalProjectedGoalsContribution = 0;
  let totalRealizedGoalsContribution = 0;

  for (const goal of goals) {
    if (goal.status === 'paused') continue;

    const hasConfirmedExecInMonth = Boolean(goal.monthExecutions?.[month]?.ledgerEntryId);
    // Metas já alcançadas ou levantadas não voltam a gerar aportes futuros no plano
    if ((goal.status === 'withdrawn' || goal.status === 'completed') && !hasConfirmedExecInMonth) {
      continue;
    }

    const accumulatedBefore = roundKz(goalsAccumulatedMap.get(goal.id) ?? goal.currentAmount);
    const remainingBefore = Math.max(0, roundKz(goal.targetAmount) - accumulatedBefore);

    if (goal.startMonth === month && remainingBefore > 0 && goal.status !== 'withdrawn') {
      goalsStarted.push(goal);
    }

    if (month >= goal.startMonth && remainingBefore > 0 && goal.monthlyContribution > 0) {
      const plannedContribution = Math.min(roundKz(goal.monthlyContribution), remainingBefore);
      const resolved = resolveExecutionAmounts(plannedContribution, goal.monthExecutions?.[month]);

      totalPlannedGoalsContribution += plannedContribution;
      totalProjectedGoalsContribution += resolved.projectedAmount;
      totalRealizedGoalsContribution += resolved.realizedAmount;

      if (resolved.unspentAmount > 0) {
        unspentOrigins.push({
          sourceType: 'goal',
          id: goal.id,
          name: `Meta: ${goal.name}`,
          plannedAmount: plannedContribution,
          realizedAmount: resolved.realizedAmount,
          unspentAmount: resolved.unspentAmount,
          status: resolved.status,
        });
      }

      // Projection simulation uses projectedAmount so future planned months accumulate accurately
      const accumulatedAfter = accumulatedBefore + resolved.projectedAmount;
      const isCompleted = accumulatedAfter >= roundKz(goal.targetAmount);

      goalsAccumulatedMap.set(goal.id, accumulatedAfter);

      if (isCompleted) {
        goalsCompleted.push(goal);
      }

      goalsContributions.push({
        goal,
        plannedContribution,
        realizedContribution: resolved.realizedAmount,
        status: resolved.status,
        unspentAmount: resolved.unspentAmount,
        accumulatedAfter,
        isCompletedThisMonth: isCompleted,
      });
    }
  }

  // 4. Debts Payments
  const debtsPayments: MonthlyBreakdown['debtsPayments'] = [];
  let totalPlannedDebtPayments = 0;
  let totalProjectedDebtPayments = 0;
  let totalRealizedDebtPayments = 0;

  for (const debt of debts) {
    if (debt.status === 'paused' || debt.status === 'settled') continue;

    const remainingBefore = Math.max(0, roundKz(debtsRemainingMap.get(debt.id) ?? debt.remainingAmount));

    if (month >= debt.startMonth && remainingBefore > 0 && debt.monthlyPayment > 0) {
      const plannedPayment = Math.min(roundKz(debt.monthlyPayment), remainingBefore);
      const resolved = resolveExecutionAmounts(plannedPayment, debt.monthExecutions?.[month]);

      totalPlannedDebtPayments += plannedPayment;
      totalProjectedDebtPayments += resolved.projectedAmount;
      totalRealizedDebtPayments += resolved.realizedAmount;

      if (resolved.unspentAmount > 0) {
        unspentOrigins.push({
          sourceType: 'debt',
          id: debt.id,
          name: `Dívida: ${debt.name}`,
          plannedAmount: plannedPayment,
          realizedAmount: resolved.realizedAmount,
          unspentAmount: resolved.unspentAmount,
          status: resolved.status,
        });
      }

      const remainingAfter = Math.max(0, remainingBefore - resolved.projectedAmount);
      const isSettled = remainingAfter === 0;

      debtsRemainingMap.set(debt.id, remainingAfter);

      debtsPayments.push({
        debt,
        plannedPayment,
        realizedPayment: resolved.realizedAmount,
        status: resolved.status,
        unspentAmount: resolved.unspentAmount,
        remainingAfter,
        isSettledThisMonth: isSettled,
      });
    }
  }

  // 5. Emergency Fund (Wallet Transfer within Personal Wealth)
  const essentialMonthlyExpenses = calculateEssentialExpenses(expenses, month, essentialCriteria);
  const efTarget =
    emergencyFund.customTargetAmount !== undefined
      ? roundKz(emergencyFund.customTargetAmount)
      : roundKz(essentialMonthlyExpenses * emergencyFund.targetMonths);
  const efRemaining = Math.max(0, efTarget - emergencyFundBalance);
  const hasExplicitEfCap =
    emergencyFund.customTargetAmount !== undefined || essentialMonthlyExpenses > 0;
  const efExec = emergencyFund.monthExecutions?.[month];

  let efPlannedContribution = 0;
  if (month >= emergencyFund.startMonth && emergencyFund.monthlyContribution > 0) {
    efPlannedContribution = hasExplicitEfCap
      ? Math.min(roundKz(emergencyFund.monthlyContribution), efRemaining)
      : roundKz(emergencyFund.monthlyContribution);
  }
  if (efExec && (efExec.status === 'realizada' || efExec.status === 'parcial') && efExec.realizedAmount > efPlannedContribution) {
    efPlannedContribution = roundKz(efExec.realizedAmount);
  }

  const efResolved = resolveExecutionAmounts(efPlannedContribution, efExec);

  if (efResolved.unspentAmount > 0) {
    unspentOrigins.push({
      sourceType: 'emergency',
      id: 'emergency-fund',
      name: 'Fundo de Emergência (Aporte Mensal)',
      plannedAmount: efPlannedContribution,
      realizedAmount: efResolved.realizedAmount,
      unspentAmount: efResolved.unspentAmount,
      status: efResolved.status,
    });
  }

  // Manual EF transactions in this month (not reversed, and excluding scheduled plan entries & unspent allocations)
  const monthEfTransactions = (emergencyFund.transactions || []).filter(
    (t) => t.month === month && !t.reversed
  );
  const efWithdrawalsThisMonth = monthEfTransactions
    .filter((t) => t.type === 'withdrawal')
    .reduce((sum, t) => sum + roundKz(t.amount), 0);

  // Only manual deposits not already captured by unspent allocations or monthly plan execution
  const efManualDepositsThisMonth = monthEfTransactions
    .filter(
      (t) =>
        t.type === 'deposit' &&
        !t.reason.startsWith('Aporte através do Saldo Não Utilizado') &&
        !t.reason.startsWith('Aporte mensal planeado') &&
        !t.reason.startsWith('Aporte inicial')
    )
    .reduce((sum, t) => sum + roundKz(t.amount), 0);

  const emergencyFundBalanceAfter = Math.max(
    0,
    emergencyFundBalance + efResolved.projectedAmount + efManualDepositsThisMonth - efWithdrawalsThisMonth
  );

  // 6. Unspent Balances & Allocations
  const unspentFromExpenses = expensesList.reduce((sum, e) => sum + e.unspentAmount, 0);
  const unspentFromGoals = goalsContributions.reduce((sum, g) => sum + g.unspentAmount, 0);
  const unspentFromDebts = debtsPayments.reduce((sum, d) => sum + d.unspentAmount, 0);
  const totalMonthUnspentGenerated =
    unspentFromExpenses + unspentFromGoals + unspentFromDebts + efResolved.unspentAmount;

  const monthAllocations = unspentAllocations.filter((a) => a.fromMonth === month && !a.reversed);
  const totalAllocationsFromUnspent = monthAllocations.reduce((sum, a) => sum + roundKz(a.amount), 0);
  // Only allocations moving funds into Goals, Emergency Fund, or Debt leave personal_cash!
  const totalCashReducingAllocations = monthAllocations
    .filter((a) => a.targetType === 'goal' || a.targetType === 'emergency' || a.targetType === 'debt')
    .reduce((sum, a) => sum + roundKz(a.amount), 0);

  const netMonthUnspentAvailable = Math.max(0, totalMonthUnspentGenerated - totalAllocationsFromUnspent);

  // 6b. Subaccounts transfers out of personal_cash in this month (confirmed, non-reversed)
  // Note: Expenses paid directly from a subaccount (exp.subAccountId) appear in expensesList/consumption,
  // but do NOT deduct personal_cash again because funds left personal_cash on sub_account_deposit.
  const subAccountDepositsThisMonth = ledger
    .filter((e) => e.status === 'confirmed' && e.type === 'sub_account_deposit' && e.month === month)
    .reduce((sum, e) => sum + roundKz(e.amountKz), 0);

  const subAccountReturnsToPersonalCashThisMonth = ledger
    .filter(
      (e) =>
        e.status === 'confirmed' &&
        e.type === 'wallet_transfer' &&
        e.originWallet === 'sub_accounts' &&
        e.destinationWallet === 'personal_cash' &&
        e.month === month
    )
    .reduce((sum, e) => sum + roundKz(e.amountKz), 0);

  const nonSubAccountProjectedExpenses = expensesList
    .filter((e) => !e.item.subAccountId)
    .reduce(
      (sum, e) =>
        sum +
        (e.status === 'prevista'
          ? e.plannedAmount
          : e.status === 'realizada'
          ? e.plannedAmount
          : e.status === 'parcial'
          ? e.realizedAmount
          : 0),
      0
    );

  const nonSubAccountRealizedExpenses = expensesList
    .filter((e) => !e.item.subAccountId)
    .reduce((sum, e) => sum + e.realizedAmount, 0);

  // 6c. Manual goal deposits & withdrawals affecting personal_cash in this month
  const goalManualDepositsThisMonth = ledger
    .filter(
      (e) =>
        e.status === 'confirmed' &&
        e.type === 'goal_deposit' &&
        e.month === month &&
        e.originWallet === 'personal_cash' &&
        e.description.startsWith('Aporte directo')
    )
    .reduce((sum, e) => sum + roundKz(e.amountKz), 0);

  const goalWithdrawalsToPersonalCashThisMonth = ledger
    .filter(
      (e) =>
        e.status === 'confirmed' &&
        e.type === 'goal_withdrawal' &&
        e.month === month &&
        e.destinationWallet === 'personal_cash'
    )
    .reduce((sum, e) => sum + roundKz(e.amountKz), 0);

  // 7. Totals: Strictly Realized vs Projected
  const totalPlannedOutflows =
    totalPlannedExpenses + totalPlannedGoalsContribution + totalPlannedDebtPayments + efPlannedContribution;

  const totalProjectedOutflows =
    nonSubAccountProjectedExpenses +
    totalProjectedGoalsContribution +
    goalManualDepositsThisMonth +
    totalProjectedDebtPayments +
    efResolved.projectedAmount +
    efManualDepositsThisMonth +
    subAccountDepositsThisMonth +
    totalCashReducingAllocations -
    efWithdrawalsThisMonth -
    goalWithdrawalsToPersonalCashThisMonth -
    subAccountReturnsToPersonalCashThisMonth;

  const totalRealizedOutflows =
    nonSubAccountRealizedExpenses +
    totalRealizedGoalsContribution +
    goalManualDepositsThisMonth +
    totalRealizedDebtPayments +
    efResolved.realizedAmount +
    efManualDepositsThisMonth +
    subAccountDepositsThisMonth +
    totalCashReducingAllocations;

  const totalRealizedConsumption = totalRealizedExpenses + totalRealizedDebtPayments;

  // Projected cash flow
  const netCashFlow = projectedIncomeSum - totalProjectedOutflows;
  const finalBalance = initialBalance + netCashFlow;

  // Realized cash flow (STRICT: excludes 'prevista' incomes & 'prevista' outflows!)
  const realizedNetCashFlow =
    realizedIncomeSum +
    efWithdrawalsThisMonth +
    goalWithdrawalsToPersonalCashThisMonth +
    subAccountReturnsToPersonalCashThisMonth -
    totalRealizedOutflows;
  const realizedFinalBalance = initialRealizedBalance + realizedNetCashFlow;

  // Remaining pending obligations in status 'prevista' for this month
  const pendingPlannedOutflows =
    expensesList
      .filter((e) => e.status === 'prevista')
      .reduce((s, e) => s + e.plannedAmount, 0) +
    goalsContributions
      .filter((g) => g.status === 'prevista')
      .reduce((s, g) => s + g.plannedContribution, 0) +
    debtsPayments
      .filter((d) => d.status === 'prevista')
      .reduce((s, d) => s + d.plannedPayment, 0) +
    (efResolved.status === 'prevista' ? efPlannedContribution : 0);

  // Real free available personal money = Real cash on hand - remaining unpaid planned obligations
  const availablePersonalMoney = Math.max(0, realizedFinalBalance - pendingPlannedOutflows);

  const incomeBaseForRatios = projectedIncomeSum > 0 ? projectedIncomeSum : plannedActiveIncomeSum;
  const committedPercentage =
    incomeBaseForRatios > 0 ? totalProjectedOutflows / incomeBaseForRatios : 0;
  const savingsRate =
    incomeBaseForRatios > 0
      ? (totalProjectedGoalsContribution + efResolved.projectedAmount) / incomeBaseForRatios
      : 0;

  return {
    month,
    initialBalance,
    initialRealizedBalance,
    incomes: incomesList,
    totalIncome: projectedIncomeSum,
    totalRealizedIncome: realizedIncomeSum,
    expenses: expensesList,
    totalPlannedExpenses,
    totalRealizedExpenses,
    totalFixedExpenses,
    totalVariableExpenses,
    totalFamilyExpenses,
    totalPersonalExpenses,
    goalsContributions,
    totalPlannedGoalsContribution,
    totalRealizedGoalsContribution,
    debtsPayments,
    totalPlannedDebtPayments,
    totalRealizedDebtPayments,
    emergencyFundPlannedContribution: efPlannedContribution,
    emergencyFundContribution: efResolved.projectedAmount,
    emergencyFundRealizedContribution: efResolved.realizedAmount,
    emergencyFundRealizedWithdrawal: efWithdrawalsThisMonth,
    emergencyFundStatus: efResolved.status,
    emergencyFundBalanceAfter,
    unspentOrigins,
    unspentFromExpenses,
    unspentFromGoals,
    unspentFromDebts,
    totalMonthUnspentGenerated,
    totalAllocationsFromUnspent,
    totalCashReducingAllocations,
    netMonthUnspentAvailable,
    totalPlannedOutflows,
    totalRealizedOutflows,
    totalRealizedConsumption,
    netCashFlow,
    realizedNetCashFlow,
    finalBalance,
    realizedFinalBalance,
    availablePersonalMoney,
    committedPercentage,
    savingsRate,
    isDeficit: finalBalance < 0,
    isRealizedDeficit: realizedFinalBalance < 0,
    goalsStarted,
    goalsCompleted,
  };
}

/**
 * Runs multi-month simulation without double-counting already realized goal/debt/EF ledger movements.
 */
export function simulateTimeline(params: {
  startMonth: string;
  monthCount: number;
  initialBalance: number;
  incomes: Income[];
  expenses: Expense[];
  goals: FinancialGoal[];
  emergencyFund: EmergencyFund;
  debts: Debt[];
  unspentAllocations: UnspentAllocation[];
  essentialCriteria?: EssentialCriteria;
  ledger?: LedgerEntry[];
}): MonthlyBreakdown[] {
  const {
    startMonth,
    monthCount,
    initialBalance,
    incomes,
    expenses,
    goals,
    emergencyFund,
    debts,
    unspentAllocations,
    essentialCriteria = DEFAULT_ESSENTIAL_CRITERIA,
    ledger = [],
  } = params;

  const endSimMonth = addMonths(startMonth, Math.max(0, monthCount - 1));
  const results: MonthlyBreakdown[] = [];

  // Prevent duplication: If a goal/debt/EF already materialized monthExecutions in [startMonth..endSimMonth]
  // into currentAmount/paidAmount/currentBalance, subtract those from the starting baseline before walking forward!
  const goalsAccumulatedMap = new Map<string, number>();
  for (const g of goals) {
    let alreadyAppliedInSimWindow = 0;
    if (g.monthExecutions) {
      for (const [m, exec] of Object.entries(g.monthExecutions)) {
        if (m >= startMonth && m <= endSimMonth && exec.ledgerEntryId && (exec.status === 'realizada' || exec.status === 'parcial')) {
          alreadyAppliedInSimWindow += roundKz(exec.realizedAmount);
        }
      }
    }
    const earnedProgress = roundKz(g.currentAmount) + roundKz(g.withdrawnAmount || 0);
    goalsAccumulatedMap.set(g.id, Math.max(0, earnedProgress - alreadyAppliedInSimWindow));
  }

  const debtsRemainingMap = new Map<string, number>();
  for (const d of debts) {
    let alreadyAppliedInSimWindow = 0;
    if (d.monthExecutions) {
      for (const [m, exec] of Object.entries(d.monthExecutions)) {
        if (m >= startMonth && m <= endSimMonth && exec.ledgerEntryId && (exec.status === 'realizada' || exec.status === 'parcial')) {
          alreadyAppliedInSimWindow += roundKz(exec.realizedAmount);
        }
      }
    }
    debtsRemainingMap.set(d.id, roundKz(d.remainingAmount) + alreadyAppliedInSimWindow);
  }

  let efAppliedInSimWindow = 0;
  if (emergencyFund.monthExecutions) {
    for (const [m, exec] of Object.entries(emergencyFund.monthExecutions)) {
      if (m >= startMonth && m <= endSimMonth && exec.ledgerEntryId && (exec.status === 'realizada' || exec.status === 'parcial')) {
        efAppliedInSimWindow += roundKz(exec.realizedAmount);
      }
    }
  }

  let runningEFBalance = Math.max(0, roundKz(emergencyFund.currentBalance) - efAppliedInSimWindow);
  let runningProjectedBalance = roundKz(initialBalance);
  let runningRealizedBalance = roundKz(initialBalance);

  for (let i = 0; i < monthCount; i++) {
    const currentMonth = addMonths(startMonth, i);

    const breakdown = calculateMonthlyBreakdown({
      month: currentMonth,
      initialBalance: runningProjectedBalance,
      initialRealizedBalance: runningRealizedBalance,
      incomes,
      expenses,
      goals,
      emergencyFund,
      debts,
      unspentAllocations,
      goalsAccumulatedMap,
      debtsRemainingMap,
      emergencyFundBalance: runningEFBalance,
      essentialCriteria,
      ledger,
    });

    results.push(breakdown);
    runningProjectedBalance = breakdown.finalBalance;
    runningRealizedBalance = breakdown.realizedFinalBalance;
    runningEFBalance = breakdown.emergencyFundBalanceAfter;
  }

  return results;
}

// ======================================================
// THIRD-PARTY CUSTODY & LOANS ACCOUNTING ENGINE
// ======================================================

/**
 * Computes completely isolated Third-Party Custody balances per person and globally.
 * NEVER mixes into Personal Wealth.
 */
export function computeThirdPartySummary(
  people: ThirdPartyPerson[],
  movements: ThirdPartyMovement[]
): ThirdPartyGlobalSummary {
  const activeMovements = movements.filter((m) => !m.reversed);

  const personSummaries: ThirdPartyPersonSummary[] = people.map((person) => {
    const pMovements = activeMovements.filter((m) => m.personId === person.id);

    const totalReceived = pMovements
      .filter((m) => m.type === 'receipt')
      .reduce((s, m) => s + roundKz(m.amount), 0);

    const totalWithdrawn = pMovements
      .filter((m) => m.type === 'withdrawal')
      .reduce((s, m) => s + roundKz(m.amount), 0);

    const totalReturned = pMovements
      .filter((m) => m.type === 'return')
      .reduce((s, m) => s + roundKz(m.amount), 0);

    const authorizedUsed = pMovements
      .filter((m) => m.type === 'authorized_use')
      .reduce((s, m) => s + roundKz(m.amount), 0);

    const authorizedReturned = pMovements
      .filter((m) => m.type === 'authorized_return')
      .reduce((s, m) => s + roundKz(m.amount), 0);

    const custodyBalance = Math.max(0, totalReceived - totalWithdrawn - totalReturned);
    const authorizedInUse = Math.max(0, authorizedUsed - authorizedReturned);
    const availableForReturn = Math.max(0, custodyBalance - authorizedInUse);

    return {
      person,
      totalReceived,
      totalWithdrawn,
      totalReturned,
      custodyBalance,
      authorizedInUse,
      availableForReturn,
    };
  });

  const totalThirdPartyCustody = personSummaries.reduce((s, p) => s + p.custodyBalance, 0);
  const totalThirdPartyInAuthorizedUse = personSummaries.reduce((s, p) => s + p.authorizedInUse, 0);
  const totalThirdPartyAvailableToReturn = personSummaries.reduce(
    (s, p) => s + p.availableForReturn,
    0
  );

  return {
    people: personSummaries,
    totalThirdPartyCustody,
    totalThirdPartyInAuthorizedUse,
    totalThirdPartyAvailableToReturn,
  };
}

/**
 * Computes Granted & Received Loans summaries.
 * - Received loans increase personal cash when received and create liability, NEVER income.
 * - Granted loans reduce personal cash ONLY when fundingSource === 'personal'.
 *   When fundingSource === 'third_party', cash impact on personal cash is 0!
 */
export function computeLoansSummary(loans: Loan[], todayISO?: string): LoansGlobalSummary {
  const today = todayISO || new Date().toISOString().split('T')[0];
  const activeLoans = loans.filter((l) => l.status !== 'reversed');

  const granted = activeLoans.filter((l) => l.direction === 'granted');
  const received = activeLoans.filter((l) => l.direction === 'received');

  let totalGrantedPrincipal = 0;
  let totalGrantedDue = 0;
  let totalGrantedRecovered = 0;
  let personalGrantedReceivable = 0;
  let thirdPartyFundedReceivable = 0;
  let grantedActiveCount = 0;
  let grantedOverdueCount = 0;

  let netPersonalCashImpact = 0;

  for (const l of granted) {
    const principal = roundKz(l.principalAmount);
    const totalDue = roundKz(l.totalDueAmount);
    const recovered = roundKz(l.paidOrRecoveredAmount);
    const outstanding = Math.max(0, totalDue - recovered);

    totalGrantedPrincipal += principal;
    totalGrantedDue += totalDue;
    totalGrantedRecovered += recovered;

    if (outstanding > 0) {
      grantedActiveCount++;
      if (l.dueDate && l.dueDate < today) grantedOverdueCount++;
    }

    if (l.fundingSource === 'personal') {
      personalGrantedReceivable += outstanding;
      netPersonalCashImpact += recovered - principal;
    } else {
      thirdPartyFundedReceivable += outstanding;
      // Third-party funded loan never alters personal cash unless interest earned? Principal/returns stay with third party.
    }
  }

  let totalReceivedPrincipal = 0;
  let totalReceivedDue = 0;
  let totalReceivedPaid = 0;
  let receivedActiveCount = 0;
  let receivedOverdueCount = 0;

  for (const l of received) {
    const principal = roundKz(l.principalAmount);
    const totalDue = roundKz(l.totalDueAmount);
    const paid = roundKz(l.paidOrRecoveredAmount);
    const owed = Math.max(0, totalDue - paid);

    totalReceivedPrincipal += principal;
    totalReceivedDue += totalDue;
    totalReceivedPaid += paid;

    if (owed > 0) {
      receivedActiveCount++;
      if (l.dueDate && l.dueDate < today) receivedOverdueCount++;
    }

    // Receiving a loan increases personal cash (+principal); repaying decreases it (-paid)
    netPersonalCashImpact += principal - paid;
  }

  return {
    grantedActiveCount,
    grantedOverdueCount,
    totalGrantedPrincipal,
    totalGrantedDue,
    totalGrantedRecovered,
    totalGrantedReceivable: personalGrantedReceivable + thirdPartyFundedReceivable,
    personalGrantedReceivable,
    thirdPartyFundedReceivable,
    receivedActiveCount,
    receivedOverdueCount,
    totalReceivedPrincipal,
    totalReceivedDue,
    totalReceivedPaid,
    totalReceivedOwed: Math.max(0, totalReceivedDue - totalReceivedPaid),
    netPersonalCashImpact,
  };
}

/**
 * Produces Executive Patrimony Summary strictly isolating:
 * 1. Finanças Pessoais (Património Próprio)
 * 2. Dinheiro de Terceiros (Custódia)
 * 3. Dinheiro Físico Sob Gestão
 */
export function computeExecutivePatrimonySummary(params: {
  realizedPersonalCashBeforeLoans: number;
  emergencyFundBalance: number;
  goals: FinancialGoal[];
  debts: Debt[];
  thirdPartySummary: ThirdPartyGlobalSummary;
  loansSummary: LoansGlobalSummary;
  subAccounts?: SubAccount[];
}): ExecutivePatrimonySummary {
  const {
    realizedPersonalCashBeforeLoans,
    emergencyFundBalance,
    goals,
    debts,
    thirdPartySummary,
    loansSummary,
    subAccounts = [],
  } = params;

  const personalCashAvailable = roundKz(
    realizedPersonalCashBeforeLoans + loansSummary.netPersonalCashImpact
  );
  const subAccountsTotal = subAccounts.reduce(
    (s, sa) => s + Math.max(0, roundKz(sa.balance)),
    0
  );
  const efBal = Math.max(0, roundKz(emergencyFundBalance));
  const goalsAccumulatedTotal = goals.reduce((s, g) => s + Math.max(0, roundKz(g.currentAmount)), 0);

  const personalLiquidAssets =
    personalCashAvailable + subAccountsTotal + efBal + goalsAccumulatedTotal;
  const personalLoansReceivable = loansSummary.personalGrantedReceivable;
  const personalGrossWealth = personalLiquidAssets + personalLoansReceivable;

  const personalDebtsTotal = debts
    .filter((d) => d.status !== 'settled')
    .reduce((s, d) => s + Math.max(0, roundKz(d.remainingAmount)), 0);
  const receivedLoansOwedTotal = loansSummary.totalReceivedOwed;
  const personalLiabilitiesTotal = personalDebtsTotal + receivedLoansOwedTotal;
  const personalNetWorth = personalGrossWealth - personalLiabilitiesTotal;

  const physicalCashUnderManagement =
    personalCashAvailable + subAccountsTotal + thirdPartySummary.totalThirdPartyAvailableToReturn;

  return {
    personalCashAvailable,
    subAccountsTotal,
    emergencyFundBalance: efBal,
    goalsAccumulatedTotal,
    personalLoansReceivable,
    personalLiquidAssets,
    personalGrossWealth,
    personalDebtsTotal,
    receivedLoansOwedTotal,
    personalLiabilitiesTotal,
    personalNetWorth,
    thirdPartyCustodyTotal: thirdPartySummary.totalThirdPartyCustody,
    thirdPartyInAuthorizedUse: thirdPartySummary.totalThirdPartyInAuthorizedUse,
    thirdPartyAvailableToReturn: thirdPartySummary.totalThirdPartyAvailableToReturn,
    physicalCashUnderManagement,
  };
}

// ======================================================
// ACCOUNTS / LOCATIONS DISTRIBUTION ENGINE
// ======================================================

interface AccountAccumulator {
  account: AccountLocation;
  personalCash: number;
  personalSubAccounts: number;
  subAccountsById: Map<string, number>;
  personalReserves: number;
  thirdPartyByPerson: Map<string, number>;
  movementCount: number;
}

const UNASSIGNED_ACCOUNT_ID = '__unassigned__';

/**
 * Computes how much money sits physically inside each bank/location account,
 * separating Personal Cash, Subaccounts, Personal Reserves (EF/Goals), and each Third Party's funds.
 * Preserves deleted account histories cleanly without losing movements.
 */
export function computeAccountsSummary(
  accounts: AccountLocation[],
  ledger: LedgerEntry[],
  thirdPartyPeople: ThirdPartyPerson[],
  initialBaselineBalance = 0,
  subAccounts: SubAccount[] = []
): AccountsGlobalSummary {
  const activeAccountIds = new Set(accounts.map((a) => a.id));
  const peopleNameMap = new Map(thirdPartyPeople.map((p) => [p.id, p.name]));
  const subAccountNameMap = new Map(subAccounts.map((sa) => [sa.id, sa.name]));
  const accMap = new Map<string, AccountAccumulator>();

  const ensureBucket = (accountId: string, fallbackName?: string): AccountAccumulator => {
    const existing = accMap.get(accountId);
    if (existing) return existing;

    const bucket: AccountAccumulator = {
      account: {
        id: accountId,
        name:
          accountId === UNASSIGNED_ACCOUNT_ID
            ? 'Sem Conta Associada'
            : fallbackName
            ? `${fallbackName} (Conta removida)`
            : 'Conta removida',
        type: 'other',
        initialBalance: 0,
        createdAt: '',
      },
      personalCash: accountId === UNASSIGNED_ACCOUNT_ID ? roundKz(initialBaselineBalance) : 0,
      personalSubAccounts: 0,
      subAccountsById: new Map<string, number>(),
      personalReserves: 0,
      thirdPartyByPerson: new Map<string, number>(),
      movementCount: 0,
    };
    accMap.set(accountId, bucket);
    return bucket;
  };

  for (const acc of accounts) {
    accMap.set(acc.id, {
      account: acc,
      personalCash: roundKz(acc.initialBalance),
      personalSubAccounts: 0,
      subAccountsById: new Map<string, number>(),
      personalReserves: 0,
      thirdPartyByPerson: new Map<string, number>(),
      movementCount: 0,
    });
  }

  ensureBucket(UNASSIGNED_ACCOUNT_ID);

  for (const entry of ledger) {
    if (entry.status !== 'confirmed' || entry.type === 'reversal') continue;

    const amount = roundKz(entry.amountKz);
    if (amount <= 0) continue;

    const isLoanEntry =
      entry.type === 'loan_granted' ||
      entry.type === 'loan_granted_repayment' ||
      entry.type === 'loan_received' ||
      entry.type === 'loan_received_repayment';

    const effectiveOriginAccId =
      entry.originAccountId ||
      ((entry.originWallet === 'goals_savings' ||
        entry.originWallet === 'emergency_fund' ||
        entry.originWallet === 'sub_accounts') &&
      entry.destinationAccountId
        ? entry.destinationAccountId
        : UNASSIGNED_ACCOUNT_ID);

    const effectiveDestAccId =
      entry.destinationAccountId ||
      ((entry.destinationWallet === 'goals_savings' ||
        entry.destinationWallet === 'emergency_fund' ||
        entry.destinationWallet === 'sub_accounts') &&
      entry.originAccountId
        ? entry.originAccountId
        : UNASSIGNED_ACCOUNT_ID);

    const touchedBuckets = new Set<string>();
    const saId = entry.subAccountId || (entry.relatedEntityType === 'sub_account' ? entry.relatedEntityId : undefined);

    // Origin Wallet outflow
    if (entry.originWallet === 'personal_cash') {
      const b = ensureBucket(effectiveOriginAccId, entry.originAccountName);
      b.personalCash -= amount;
      touchedBuckets.add(effectiveOriginAccId);
    } else if (entry.originWallet === 'sub_accounts') {
      const b = ensureBucket(effectiveOriginAccId, entry.originAccountName);
      b.personalSubAccounts -= amount;
      if (saId) {
        b.subAccountsById.set(saId, (b.subAccountsById.get(saId) || 0) - amount);
      }
      touchedBuckets.add(effectiveOriginAccId);
    } else if (entry.originWallet === 'emergency_fund' || entry.originWallet === 'goals_savings') {
      const b = ensureBucket(effectiveOriginAccId, entry.originAccountName);
      b.personalReserves -= amount;
      touchedBuckets.add(effectiveOriginAccId);
    } else if (entry.originWallet === 'third_party_custody' && !isLoanEntry && entry.personId) {
      const b = ensureBucket(effectiveOriginAccId, entry.originAccountName);
      b.thirdPartyByPerson.set(
        entry.personId,
        (b.thirdPartyByPerson.get(entry.personId) || 0) - amount
      );
      touchedBuckets.add(effectiveOriginAccId);
    }

    // Destination Wallet inflow
    if (entry.destinationWallet === 'personal_cash') {
      const b = ensureBucket(effectiveDestAccId, entry.destinationAccountName);
      b.personalCash += amount;
      touchedBuckets.add(effectiveDestAccId);
    } else if (entry.destinationWallet === 'sub_accounts') {
      const b = ensureBucket(effectiveDestAccId, entry.destinationAccountName);
      b.personalSubAccounts += amount;
      if (saId) {
        b.subAccountsById.set(saId, (b.subAccountsById.get(saId) || 0) + amount);
      }
      touchedBuckets.add(effectiveDestAccId);
    } else if (
      entry.destinationWallet === 'emergency_fund' ||
      entry.destinationWallet === 'goals_savings'
    ) {
      const b = ensureBucket(effectiveDestAccId, entry.destinationAccountName);
      b.personalReserves += amount;
      touchedBuckets.add(effectiveDestAccId);
    } else if (
      entry.destinationWallet === 'third_party_custody' &&
      !isLoanEntry &&
      entry.personId
    ) {
      const b = ensureBucket(effectiveDestAccId, entry.destinationAccountName);
      b.thirdPartyByPerson.set(
        entry.personId,
        (b.thirdPartyByPerson.get(entry.personId) || 0) + amount
      );
      touchedBuckets.add(effectiveDestAccId);
    }

    for (const bucketId of touchedBuckets) {
      if (bucketId !== UNASSIGNED_ACCOUNT_ID) {
        const b = accMap.get(bucketId);
        if (b) b.movementCount += 1;
      }
    }
  }

  const toAccountSummary = (acc: AccountAccumulator): AccountSummary => {
    const thirdPartyBreakdown: AccountPersonBreakdown[] = [];
    let thirdPartyTotalBalance = 0;

    for (const [personId, bal] of acc.thirdPartyByPerson.entries()) {
      const rounded = roundKz(bal);
      if (rounded !== 0) {
        thirdPartyBreakdown.push({
          personId,
          personName: peopleNameMap.get(personId) || 'Pessoa removida',
          balance: rounded,
        });
      }
      thirdPartyTotalBalance += rounded;
    }

    const subAccountsBreakdown: AccountSubAccountBreakdown[] = [];
    for (const [subId, bal] of acc.subAccountsById.entries()) {
      const rounded = roundKz(bal);
      if (rounded !== 0) {
        subAccountsBreakdown.push({
          subAccountId: subId,
          subAccountName: subAccountNameMap.get(subId) || 'Subconta removida',
          balance: rounded,
        });
      }
    }

    const personalCashBalance = roundKz(acc.personalCash);
    const personalSubAccountsBalance = roundKz(acc.personalSubAccounts);
    const personalReservesBalance = roundKz(acc.personalReserves);
    const personalTotalBalance =
      personalCashBalance + personalSubAccountsBalance + personalReservesBalance;

    return {
      account: acc.account,
      personalCashBalance,
      personalSubAccountsBalance,
      subAccountsBreakdown,
      personalReservesBalance,
      personalTotalBalance,
      thirdPartyBreakdown,
      thirdPartyTotalBalance,
      totalPhysicalBalance: personalTotalBalance + thirdPartyTotalBalance,
      movementCount: acc.movementCount,
    };
  };

  const accountSummaries: AccountSummary[] = accounts.map((acc) =>
    toAccountSummary(accMap.get(acc.id)!)
  );

  const deletedAccountsSummaries: AccountSummary[] = [];
  for (const [id, acc] of accMap.entries()) {
    if (id !== UNASSIGNED_ACCOUNT_ID && !activeAccountIds.has(id)) {
      const summary = toAccountSummary(acc);
      if (summary.totalPhysicalBalance !== 0 || summary.movementCount > 0) {
        deletedAccountsSummaries.push(summary);
      }
    }
  }

  const unassigned = toAccountSummary(accMap.get(UNASSIGNED_ACCOUNT_ID)!);

  const allAccountSummaries = [...accountSummaries, ...deletedAccountsSummaries];
  const totalPersonalInAccounts = allAccountSummaries.reduce(
    (s, a) => s + a.personalTotalBalance,
    0
  );
  const totalThirdPartyInAccounts = allAccountSummaries.reduce(
    (s, a) => s + a.thirdPartyTotalBalance,
    0
  );
  const totalInAccounts = totalPersonalInAccounts + totalThirdPartyInAccounts;

  return {
    accounts: accountSummaries,
    deletedAccountsSummaries,
    unassignedPersonalCash: unassigned.personalCashBalance,
    unassignedPersonalSubAccounts: unassigned.personalSubAccountsBalance,
    unassignedPersonalReserves: unassigned.personalReservesBalance,
    unassignedThirdPartyTotal: unassigned.thirdPartyTotalBalance,
    unassignedThirdPartyBreakdown: unassigned.thirdPartyBreakdown,
    totalInAccounts,
    totalPersonalInAccounts,
    totalThirdPartyInAccounts,
  };
}

/**
 * Returns the confirmed net balance belonging to a specific third party in a specific account.
 */
export function getPersonBalanceInAccount(
  accountId: string,
  personId: string,
  ledger: LedgerEntry[]
): number {
  let balance = 0;
  for (const entry of ledger) {
    if (entry.status !== 'confirmed' || entry.type === 'reversal') continue;
    if (entry.personId !== personId) continue;

    const isLoanEntry =
      entry.type === 'loan_granted' ||
      entry.type === 'loan_granted_repayment' ||
      entry.type === 'loan_received' ||
      entry.type === 'loan_received_repayment';
    if (isLoanEntry) continue;

    const amt = roundKz(entry.amountKz);
    if (entry.destinationWallet === 'third_party_custody' && entry.destinationAccountId === accountId) {
      balance += amt;
    }
    if (entry.originWallet === 'third_party_custody' && entry.originAccountId === accountId) {
      balance -= amt;
    }
  }
  return roundKz(balance);
}

/**
 * Returns the confirmed net balance held by a specific SubAccount in a specific bank account.
 */
export function getSubAccountBalanceInAccount(
  accountId: string,
  subAccountId: string,
  ledger: LedgerEntry[]
): number {
  let balance = 0;
  for (const entry of ledger) {
    if (entry.status !== 'confirmed' || entry.type === 'reversal') continue;
    const entrySubId =
      entry.subAccountId ||
      (entry.relatedEntityType === 'sub_account' ? entry.relatedEntityId : undefined);
    if (entrySubId !== subAccountId) continue;

    const amt = roundKz(entry.amountKz);
    if (entry.destinationWallet === 'sub_accounts' && entry.destinationAccountId === accountId) {
      balance += amt;
    }
    if (entry.originWallet === 'sub_accounts' && entry.originAccountId === accountId) {
      balance -= amt;
    }
  }
  return roundKz(balance);
}

