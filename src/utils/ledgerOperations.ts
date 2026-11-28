/**
 * Pure Audited Financial Operations & Reversal Engine for FocoFinance 2.0
 * Every confirmed operation creates a traceable LedgerEntry and enforces domain invariants.
 */

import { AppState } from '../services/storage';
import {
  ExecutionStatus,
  Expense,
  ExpenseCategory,
  GoalStatus,
  GoalWithdrawalDestinationType,
  LedgerEntry,
  Loan,
  LoanCounterpartyType,
  LoanDirection,
  LoanFundingSource,
  LoanPayment,
  SubAccountMovement,
  ThirdPartyMovement,
  ThirdPartyMovementType,
  UnspentAllocation,
} from '../types/finance';
import {
  computeAccountsSummary,
  computeLoansSummary,
  computeThirdPartySummary,
  getPersonBalanceInAccount,
  getSubAccountBalanceInAccount,
  simulateTimeline,
} from './calculations';
import { getTodayISO, roundKz } from './formatters';

export interface OperationResult {
  success: boolean;
  nextState: AppState;
  error?: string;
  createdLedgerId?: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function resolveAccountName(state: AppState, accountId?: string): string | undefined {
  if (!accountId) return undefined;
  return state.accounts.find((a) => a.id === accountId)?.name;
}

function hasTrackedAccountMovementsForPerson(personId: string, ledger: LedgerEntry[]): boolean {
  return ledger.some(
    (e) =>
      e.status === 'confirmed' &&
      e.type !== 'reversal' &&
      e.personId === personId &&
      Boolean(e.originAccountId || e.destinationAccountId)
  );
}

/**
 * Helper to create a reversal entry and mark original entry as reversed
 */
function appendReversal(
  ledger: LedgerEntry[],
  targetEntryId: string,
  reason: string,
  date: string,
  month: string
): { ledger: LedgerEntry[]; reversalEntry: LedgerEntry | null } {
  const target = ledger.find((e) => e.id === targetEntryId);
  if (!target || target.status === 'reversed') {
    return { ledger, reversalEntry: null };
  }

  const reversalId = makeId('rev');
  const reversalEntry: LedgerEntry = {
    id: reversalId,
    createdAt: new Date().toISOString(),
    date,
    month,
    type: 'reversal',
    amountKz: target.amountKz,
    originWallet: target.destinationWallet,
    destinationWallet: target.originWallet,
    originAccountId: target.destinationAccountId,
    originAccountName: target.destinationAccountName,
    destinationAccountId: target.originAccountId,
    destinationAccountName: target.originAccountName,
    category: target.category,
    description: `Estorno: ${target.description}`,
    personId: target.personId,
    relatedEntityType: target.relatedEntityType,
    relatedEntityId: target.relatedEntityId,
    status: 'confirmed',
    reversedEntryId: target.id,
    reversalReason: reason,
    notes: reason,
  };

  const updatedLedger = [
    reversalEntry,
    ...ledger.map((e) =>
      e.id === targetEntryId
        ? { ...e, status: 'reversed' as const, reversedByEntryId: reversalId, reversalReason: reason }
        : e
    ),
  ];

  return { ledger: updatedLedger, reversalEntry };
}

/**
 * Direct transfer of personal cash between two user-created Accounts/Locations (e.g. Banco BAI -> Em Mão)
 */
export function applyAccountTransfer(
  state: AppState,
  params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    date: string;
    notes?: string;
  }
): OperationResult {
  const amount = roundKz(params.amount);
  if (amount <= 0) {
    return { success: false, nextState: state, error: 'O valor da transferência deve ser maior que zero.' };
  }
  if (!params.fromAccountId || !params.toAccountId) {
    return { success: false, nextState: state, error: 'Seleccione as contas de origem e destino.' };
  }
  if (params.fromAccountId === params.toAccountId) {
    return { success: false, nextState: state, error: 'A conta de origem e destino devem ser diferentes.' };
  }

  const fromAcc = state.accounts.find((a) => a.id === params.fromAccountId);
  const toAcc = state.accounts.find((a) => a.id === params.toAccountId);
  if (!fromAcc || !toAcc) {
    return { success: false, nextState: state, error: 'Conta de origem ou destino não encontrada.' };
  }

  const summary = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance
  );
  const fromSummary = summary.accounts.find((a) => a.account.id === fromAcc.id);
  const availablePersonalCash = fromSummary?.personalCashBalance ?? 0;
  if (amount > availablePersonalCash) {
    return {
      success: false,
      nextState: state,
      error: `Saldo pessoal insuficiente em ${fromAcc.name} (${availablePersonalCash} Kz disponível).`,
    };
  }

  const ledgerId = makeId('led');
  const month = params.date.slice(0, 7);
  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: params.date,
    month,
    type: 'account_transfer',
    amountKz: amount,
    originWallet: 'personal_cash',
    destinationWallet: 'personal_cash',
    originAccountId: fromAcc.id,
    originAccountName: fromAcc.name,
    destinationAccountId: toAcc.id,
    destinationAccountName: toAcc.name,
    category: 'Transferência Entre Contas',
    description: `Transferência: ${fromAcc.name} → ${toAcc.name}`,
    relatedEntityType: 'account',
    relatedEntityId: toAcc.id,
    status: 'confirmed',
    notes: params.notes?.trim() || undefined,
  };

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...state,
      ledger: [entry, ...state.ledger],
    },
  };
}

/**
 * Set Income Execution status ('prevista' | 'realizada' | 'parcial' | 'nao_realizada')
 */
export function applyIncomeExecution(
  state: AppState,
  incomeId: string,
  month: string,
  status: ExecutionStatus,
  realizedAmountInput?: number,
  accountIdOverride?: string
): OperationResult {
  const income = state.incomes.find((i) => i.id === incomeId);
  if (!income) return { success: false, nextState: state, error: 'Rendimento não encontrado.' };

  const planned = roundKz(income.amount);
  let newRealized = 0;
  if (status === 'realizada') newRealized = planned;
  else if (status === 'parcial') {
    newRealized = Math.max(0, Math.min(planned, roundKz(realizedAmountInput ?? planned)));
  }

  const prevExec = income.monthExecutions?.[month];
  const targetAccountId = accountIdOverride ?? income.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  let ledger = [...state.ledger];
  const today = getTodayISO();

  if (prevExec?.ledgerEntryId) {
    ledger = appendReversal(
      ledger,
      prevExec.ledgerEntryId,
      `Actualização do estado de recebimento em ${month}`,
      today,
      month
    ).ledger;
  }

  let newLedgerId: string | undefined;
  if (newRealized > 0) {
    newLedgerId = makeId('led');
    const entry: LedgerEntry = {
      id: newLedgerId,
      createdAt: new Date().toISOString(),
      date: today,
      month,
      type: 'income',
      amountKz: newRealized,
      originWallet: 'external',
      destinationWallet: 'personal_cash',
      destinationAccountId: targetAccountId,
      destinationAccountName: targetAccountName,
      category: 'Rendimento',
      description: `Recebimento: ${income.name} (${month})`,
      relatedEntityType: 'income',
      relatedEntityId: income.id,
      status: 'confirmed',
    };
    ledger = [entry, ...ledger];
  }

  const nextState: AppState = {
    ...state,
    ledger,
    incomes: state.incomes.map((i) =>
      i.id !== incomeId
        ? i
        : {
            ...i,
            monthExecutions: {
              ...(i.monthExecutions || {}),
              [month]: {
                status,
                realizedAmount: newRealized,
                ledgerEntryId: newLedgerId,
                updatedAt: new Date().toISOString(),
              },
            },
          }
    ),
  };

  return { success: true, nextState, createdLedgerId: newLedgerId };
}

/**
 * Set Expense Execution status
 */
export function applyExpenseExecution(
  state: AppState,
  expenseId: string,
  month: string,
  status: ExecutionStatus,
  realizedAmountInput?: number,
  accountIdOverride?: string
): OperationResult {
  const expense = state.expenses.find((e) => e.id === expenseId);
  if (!expense) return { success: false, nextState: state, error: 'Despesa não encontrada.' };

  const planned = roundKz(expense.amount);
  let newRealized = 0;
  if (status === 'realizada') newRealized = planned;
  else if (status === 'parcial') {
    newRealized = Math.max(0, Math.min(planned, roundKz(realizedAmountInput ?? planned)));
  }

  const prevExec = expense.monthExecutions?.[month];
  const targetAccountId = accountIdOverride ?? expense.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  let ledger = [...state.ledger];
  const today = getTodayISO();

  if (prevExec?.ledgerEntryId) {
    ledger = appendReversal(
      ledger,
      prevExec.ledgerEntryId,
      `Alteração de execução de despesa em ${month}`,
      today,
      month
    ).ledger;
  }

  let newLedgerId: string | undefined;
  if (newRealized > 0) {
    newLedgerId = makeId('led');
    const entry: LedgerEntry = {
      id: newLedgerId,
      createdAt: new Date().toISOString(),
      date: today,
      month,
      type: 'expense',
      amountKz: newRealized,
      originWallet: 'personal_cash',
      destinationWallet: 'external',
      originAccountId: targetAccountId,
      originAccountName: targetAccountName,
      category: expense.category,
      description: `Despesa: ${expense.name} (${month})`,
      relatedEntityType: 'expense',
      relatedEntityId: expense.id,
      status: 'confirmed',
    };
    ledger = [entry, ...ledger];
  }

  const nextState: AppState = {
    ...state,
    ledger,
    expenses: state.expenses.map((e) =>
      e.id !== expenseId
        ? e
        : {
            ...e,
            monthExecutions: {
              ...(e.monthExecutions || {}),
              [month]: {
                status,
                realizedAmount: newRealized,
                ledgerEntryId: newLedgerId,
                updatedAt: new Date().toISOString(),
              },
            },
          }
    ),
  };

  return { success: true, nextState, createdLedgerId: newLedgerId };
}

/**
 * Set Goal Execution status and update currentAmount atomically without double-counting
 */
export function applyGoalExecution(
  state: AppState,
  goalId: string,
  month: string,
  status: ExecutionStatus,
  realizedAmountInput?: number,
  accountIdOverride?: string
): OperationResult {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return { success: false, nextState: state, error: 'Meta não encontrada.' };
  if (goal.status === 'withdrawn') {
    return { success: false, nextState: state, error: 'Esta meta já foi alcançada e levantada.' };
  }

  const prevExec = goal.monthExecutions?.[month];
  const prevRealized =
    prevExec && (prevExec.status === 'realizada' || prevExec.status === 'parcial')
      ? roundKz(prevExec.realizedAmount)
      : 0;

  // Planned cap based on remaining amount before this month's previous contribution
  const baseAccumulated = Math.max(0, roundKz(goal.currentAmount) - prevRealized);
  const remainingBefore = Math.max(0, roundKz(goal.targetAmount) - baseAccumulated);
  const planned = Math.min(roundKz(goal.monthlyContribution), remainingBefore);

  let newRealized = 0;
  if (status === 'realizada') newRealized = planned;
  else if (status === 'parcial') {
    newRealized = Math.max(0, Math.min(planned, roundKz(realizedAmountInput ?? planned)));
  }

  const targetAccountId = accountIdOverride ?? goal.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  let ledger = [...state.ledger];
  const today = getTodayISO();

  if (prevExec?.ledgerEntryId) {
    ledger = appendReversal(
      ledger,
      prevExec.ledgerEntryId,
      `Alteração de aporte da meta em ${month}`,
      today,
      month
    ).ledger;
  }

  let newLedgerId: string | undefined;
  if (newRealized > 0) {
    newLedgerId = makeId('led');
    const entry: LedgerEntry = {
      id: newLedgerId,
      createdAt: new Date().toISOString(),
      date: today,
      month,
      type: 'goal_deposit',
      amountKz: newRealized,
      originWallet: 'personal_cash',
      destinationWallet: 'goals_savings',
      originAccountId: targetAccountId,
      originAccountName: targetAccountName,
      destinationAccountId: targetAccountId,
      destinationAccountName: targetAccountName,
      category: goal.category,
      description: `Aporte mensal meta: ${goal.name} (${month})`,
      relatedEntityType: 'goal',
      relatedEntityId: goal.id,
      status: 'confirmed',
    };
    ledger = [entry, ...ledger];
  }

  const nextCurrentAmount = Math.max(0, baseAccumulated + newRealized);
  const reachedNow = nextCurrentAmount >= goal.targetAmount && goal.targetAmount > 0;
  const nextStatus: GoalStatus =
    reachedNow || goal.status === 'completed'
      ? 'completed'
      : goal.status === 'paused'
      ? 'paused'
      : 'in_progress';

  const nextState: AppState = {
    ...state,
    ledger,
    goals: state.goals.map((g) =>
      g.id !== goalId
        ? g
        : {
            ...g,
            currentAmount: nextCurrentAmount,
            status: nextStatus,
            achievedAt: nextStatus === 'completed' ? g.achievedAt || today : g.achievedAt,
            monthExecutions: {
              ...(g.monthExecutions || {}),
              [month]: {
                status,
                realizedAmount: newRealized,
                ledgerEntryId: newLedgerId,
                updatedAt: new Date().toISOString(),
              },
            },
          }
    ),
  };

  return { success: true, nextState, createdLedgerId: newLedgerId };
}

/**
 * Manual Goal Deposit or Withdrawal (records movement + LedgerEntry + supports destination routing on withdrawal)
 */
export function applyGoalManualMovement(
  state: AppState,
  goalId: string,
  type: 'deposit' | 'withdrawal',
  amountInput: number,
  month: string,
  notes?: string,
  accountIdOverride?: string,
  options?: {
    destinationType?: GoalWithdrawalDestinationType;
    destinationEntityId?: string;
  }
): OperationResult {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return { success: false, nextState: state, error: 'Meta não encontrada.' };

  const amount = roundKz(amountInput);
  if (amount <= 0) return { success: false, nextState: state, error: 'Valor inválido.' };

  if (type === 'deposit' && goal.status === 'withdrawn') {
    return {
      success: false,
      nextState: state,
      error: 'Esta meta já foi alcançada e levantada. Crie uma nova meta se desejar poupar novamente.',
    };
  }

  if (type === 'withdrawal' && amount > goal.currentAmount) {
    return {
      success: false,
      nextState: state,
      error: 'O levantamento excede o saldo acumulado nesta meta.',
    };
  }

  const today = getTodayISO();
  const ledgerId = makeId('led');
  const sourceAccountId = accountIdOverride ?? goal.accountId;
  const sourceAccountName = resolveAccountName(state, sourceAccountId);

  if (type === 'deposit') {
    const entry: LedgerEntry = {
      id: ledgerId,
      createdAt: new Date().toISOString(),
      date: today,
      month,
      type: 'goal_deposit',
      amountKz: amount,
      originWallet: 'personal_cash',
      destinationWallet: 'goals_savings',
      originAccountId: sourceAccountId,
      originAccountName: sourceAccountName,
      destinationAccountId: sourceAccountId,
      destinationAccountName: sourceAccountName,
      category: goal.category,
      description: `Aporte directo meta: ${goal.name}`,
      relatedEntityType: 'goal',
      relatedEntityId: goal.id,
      status: 'confirmed',
      notes,
    };

    const newCurrent = Math.max(0, roundKz(goal.currentAmount) + amount);
    const reachedTarget = newCurrent >= goal.targetAmount && goal.targetAmount > 0;
    const nextStatus: GoalStatus =
      reachedTarget || goal.status === 'completed'
        ? 'completed'
        : goal.status === 'paused'
        ? 'paused'
        : 'in_progress';

    const movement = {
      id: makeId('gmov'),
      date: today,
      month,
      type: 'deposit' as const,
      amount,
      notes,
      ledgerEntryId: ledgerId,
    };

    const nextState: AppState = {
      ...state,
      ledger: [entry, ...state.ledger],
      goals: state.goals.map((g) =>
        g.id !== goalId
          ? g
          : {
              ...g,
              currentAmount: newCurrent,
              status: nextStatus,
              achievedAt: nextStatus === 'completed' ? g.achievedAt || today : g.achievedAt,
              movements: [movement, ...(g.movements || [])],
            }
      ),
    };

    return { success: true, nextState, createdLedgerId: ledgerId };
  }

  // --- WITHDRAWAL ---
  const destinationType: GoalWithdrawalDestinationType =
    options?.destinationType || 'personal_cash';
  const destinationEntityId = options?.destinationEntityId;

  let destinationWallet: LedgerEntry['destinationWallet'] = 'personal_cash';
  let destinationAccountId: string | undefined = sourceAccountId;
  let destinationAccountName: string | undefined = sourceAccountName;
  let destinationName = sourceAccountName ? `Conta Livre (${sourceAccountName})` : 'Conta Livre';
  let destinationEntityType: LedgerEntry['destinationEntityType'];
  let subAccountId: string | undefined;

  let updatedGoals = [...state.goals];
  let updatedSubAccounts = [...(state.subAccounts || [])];
  let updatedSubAccountMovements = [...(state.subAccountMovements || [])];
  let updatedEmergencyFund = state.emergencyFund;

  if (destinationType === 'goal') {
    if (!destinationEntityId || destinationEntityId === goalId) {
      return { success: false, nextState: state, error: 'Seleccione uma meta de destino válida.' };
    }
    const destGoal = state.goals.find((g) => g.id === destinationEntityId);
    if (!destGoal) {
      return { success: false, nextState: state, error: 'Meta de destino não encontrada.' };
    }
    if (destGoal.status === 'withdrawn') {
      return {
        success: false,
        nextState: state,
        error: 'Não é possível transferir para uma meta já encerrada.',
      };
    }
    destinationWallet = 'goals_savings';
    destinationEntityType = 'goal';
    destinationAccountId = destGoal.accountId ?? sourceAccountId;
    destinationAccountName = resolveAccountName(state, destinationAccountId);
    destinationName = `Meta: ${destGoal.name}`;

    const destNewCurrent = roundKz(destGoal.currentAmount) + amount;
    const destReached = destNewCurrent >= destGoal.targetAmount && destGoal.targetAmount > 0;
    const destMovement = {
      id: makeId('gmov'),
      date: today,
      month,
      type: 'deposit' as const,
      amount,
      notes: notes || `Transferência da meta "${goal.name}"`,
      ledgerEntryId: ledgerId,
    };

    updatedGoals = updatedGoals.map((g) =>
      g.id !== destGoal.id
        ? g
        : {
            ...g,
            currentAmount: destNewCurrent,
            status: destReached || g.status === 'completed' ? 'completed' : 'in_progress',
            achievedAt:
              destReached || g.status === 'completed' ? g.achievedAt || today : g.achievedAt,
            movements: [destMovement, ...(g.movements || [])],
          }
    );
  } else if (destinationType === 'sub_account') {
    if (!destinationEntityId) {
      return { success: false, nextState: state, error: 'Seleccione uma subconta de destino.' };
    }
    const destSub = updatedSubAccounts.find((sa) => sa.id === destinationEntityId);
    if (!destSub) {
      return { success: false, nextState: state, error: 'Subconta de destino não encontrada.' };
    }
    destinationWallet = 'sub_accounts';
    destinationEntityType = 'sub_account';
    subAccountId = destSub.id;
    destinationAccountId = destSub.accountId ?? sourceAccountId;
    destinationAccountName = resolveAccountName(state, destinationAccountId);
    destinationName = `Subconta: ${destSub.name}`;

    updatedSubAccounts = updatedSubAccounts.map((sa) =>
      sa.id === destSub.id ? { ...sa, balance: roundKz(sa.balance) + amount } : sa
    );
    const subMov: SubAccountMovement = {
      id: makeId('submov'),
      subAccountId: destSub.id,
      subAccountName: destSub.name,
      type: 'deposit',
      amount,
      date: today,
      month,
      accountId: destinationAccountId,
      accountName: destinationAccountName,
      reason: `Transferência da meta: ${goal.name}`,
      notes,
      ledgerEntryId: ledgerId,
      createdAt: new Date().toISOString(),
    };
    updatedSubAccountMovements = [subMov, ...updatedSubAccountMovements];
  } else if (destinationType === 'emergency') {
    destinationWallet = 'emergency_fund';
    destinationEntityType = 'emergency';
    destinationAccountId = state.emergencyFund.accountId ?? sourceAccountId;
    destinationAccountName = resolveAccountName(state, destinationAccountId);
    destinationName = 'Fundo de Emergência';

    const efTx = {
      id: makeId('ef-tx'),
      date: new Date().toISOString(),
      month,
      type: 'deposit' as const,
      amount,
      reason: `Transferência da meta: ${goal.name}${notes ? ` (${notes})` : ''}`,
      ledgerEntryId: ledgerId,
    };
    updatedEmergencyFund = {
      ...state.emergencyFund,
      currentBalance: roundKz(state.emergencyFund.currentBalance) + amount,
      transactions: [efTx, ...state.emergencyFund.transactions],
    };
  } else if (destinationType === 'external') {
    destinationWallet = 'external';
    destinationAccountId = undefined;
    destinationAccountName = undefined;
    destinationName = 'Uso / Investimento Externo';
  }

  const wasAchieved =
    goal.status === 'completed' ||
    (goal.targetAmount > 0 && roundKz(goal.currentAmount) >= roundKz(goal.targetAmount));
  const newCurrent = Math.max(0, roundKz(goal.currentAmount) - amount);

  let nextStatus: GoalStatus;
  let nextWithdrawnAmount = goal.withdrawnAmount;
  let nextWithdrawnAt = goal.withdrawnAt;
  let nextAchievedAt = goal.achievedAt;

  if (wasAchieved) {
    nextAchievedAt = goal.achievedAt || today;
    nextWithdrawnAmount = roundKz(goal.withdrawnAmount || 0) + amount;
    if (newCurrent === 0) {
      nextStatus = 'withdrawn';
      nextWithdrawnAt = today;
    } else {
      // Meta alcançada com levantamento parcial NÃO volta a 'em andamento'
      nextStatus = 'completed';
    }
  } else {
    nextStatus = goal.status === 'paused' ? 'paused' : 'in_progress';
  }

  const movement = {
    id: makeId('gmov'),
    date: today,
    month,
    type: 'withdrawal' as const,
    amount,
    notes: notes || `Levantamento para ${destinationName}`,
    ledgerEntryId: ledgerId,
    destinationType,
    destinationName,
  };

  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: today,
    month,
    type: 'goal_withdrawal',
    amountKz: amount,
    originWallet: 'goals_savings',
    destinationWallet,
    originAccountId: goal.accountId ?? sourceAccountId,
    originAccountName: resolveAccountName(state, goal.accountId ?? sourceAccountId),
    destinationAccountId,
    destinationAccountName,
    subAccountId,
    category: goal.category,
    description: `Levantamento meta: ${goal.name} → ${destinationName}`,
    relatedEntityType: 'goal',
    relatedEntityId: goal.id,
    destinationEntityType,
    destinationEntityId,
    status: 'confirmed',
    notes,
  };

  updatedGoals = updatedGoals.map((g) =>
    g.id !== goalId
      ? g
      : {
          ...g,
          currentAmount: newCurrent,
          status: nextStatus,
          achievedAt: nextAchievedAt,
          withdrawnAt: nextWithdrawnAt,
          withdrawnAmount: nextWithdrawnAmount,
          movements: [movement, ...(g.movements || [])],
        }
  );

  const nextState: AppState = {
    ...state,
    ledger: [entry, ...state.ledger],
    goals: updatedGoals,
    subAccounts: updatedSubAccounts,
    subAccountMovements: updatedSubAccountMovements,
    emergencyFund: updatedEmergencyFund,
  };

  return { success: true, nextState, createdLedgerId: ledgerId };
}

/**
 * Set Debt Execution status and sync paidAmount/remainingAmount atomically
 */
export function applyDebtExecution(
  state: AppState,
  debtId: string,
  month: string,
  status: ExecutionStatus,
  realizedAmountInput?: number,
  accountIdOverride?: string
): OperationResult {
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) return { success: false, nextState: state, error: 'Dívida não encontrada.' };

  const prevExec = debt.monthExecutions?.[month];
  const prevRealized =
    prevExec && (prevExec.status === 'realizada' || prevExec.status === 'parcial')
      ? roundKz(prevExec.realizedAmount)
      : 0;

  const basePaid = Math.max(0, roundKz(debt.paidAmount) - prevRealized);
  const remainingBefore = Math.max(0, roundKz(debt.totalAmount) - basePaid);
  const planned = Math.min(roundKz(debt.monthlyPayment), remainingBefore);

  let newRealized = 0;
  if (status === 'realizada') newRealized = planned;
  else if (status === 'parcial') {
    newRealized = Math.max(0, Math.min(planned, roundKz(realizedAmountInput ?? planned)));
  }

  const targetAccountId = accountIdOverride ?? debt.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  let ledger = [...state.ledger];
  const today = getTodayISO();

  if (prevExec?.ledgerEntryId) {
    ledger = appendReversal(
      ledger,
      prevExec.ledgerEntryId,
      `Alteração de pagamento de dívida em ${month}`,
      today,
      month
    ).ledger;
  }

  let newLedgerId: string | undefined;
  if (newRealized > 0) {
    newLedgerId = makeId('led');
    const entry: LedgerEntry = {
      id: newLedgerId,
      createdAt: new Date().toISOString(),
      date: today,
      month,
      type: 'debt_payment',
      amountKz: newRealized,
      originWallet: 'personal_cash',
      destinationWallet: 'external',
      originAccountId: targetAccountId,
      originAccountName: targetAccountName,
      category: 'Dívidas',
      description: `Amortização dívida: ${debt.name} (${month})`,
      relatedEntityType: 'debt',
      relatedEntityId: debt.id,
      status: 'confirmed',
    };
    ledger = [entry, ...ledger];
  }

  const nextPaid = Math.min(roundKz(debt.totalAmount), basePaid + newRealized);
  const nextRemaining = Math.max(0, roundKz(debt.totalAmount) - nextPaid);

  const nextState: AppState = {
    ...state,
    ledger,
    debts: state.debts.map((d) =>
      d.id !== debtId
        ? d
        : {
            ...d,
            paidAmount: nextPaid,
            remainingAmount: nextRemaining,
            status: nextRemaining === 0 ? 'settled' : d.status === 'settled' ? 'active' : d.status,
            monthExecutions: {
              ...(d.monthExecutions || {}),
              [month]: {
                status,
                realizedAmount: newRealized,
                ledgerEntryId: newLedgerId,
                updatedAt: new Date().toISOString(),
              },
            },
          }
    ),
  };

  return { success: true, nextState, createdLedgerId: newLedgerId };
}

/**
 * Extraordinary / manual debt payment
 */
export function applyDebtManualPayment(
  state: AppState,
  debtId: string,
  amountInput: number,
  month: string,
  notes?: string,
  accountIdOverride?: string
): OperationResult {
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) return { success: false, nextState: state, error: 'Dívida não encontrada.' };

  const amount = Math.min(roundKz(amountInput), roundKz(debt.remainingAmount));
  if (amount <= 0) {
    return { success: false, nextState: state, error: 'Valor deve ser positivo e dentro do saldo em dívida.' };
  }

  const targetAccountId = accountIdOverride ?? debt.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  const today = getTodayISO();
  const ledgerId = makeId('led');
  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: today,
    month,
    type: 'debt_payment',
    amountKz: amount,
    originWallet: 'personal_cash',
    destinationWallet: 'external',
    originAccountId: targetAccountId,
    originAccountName: targetAccountName,
    category: 'Dívidas',
    description: `Amortização extraordinária: ${debt.name}`,
    relatedEntityType: 'debt',
    relatedEntityId: debt.id,
    status: 'confirmed',
    notes,
  };

  const newPaid = roundKz(debt.paidAmount) + amount;
  const newRemaining = Math.max(0, roundKz(debt.totalAmount) - newPaid);

  const nextState: AppState = {
    ...state,
    ledger: [entry, ...state.ledger],
    debts: state.debts.map((d) =>
      d.id !== debtId
        ? d
        : {
            ...d,
            paidAmount: newPaid,
            remainingAmount: newRemaining,
            status: newRemaining === 0 ? 'settled' : d.status,
            paymentHistory: [
              {
                id: makeId('dpay'),
                date: today,
                month,
                amount,
                notes,
                ledgerEntryId: ledgerId,
              },
              ...(d.paymentHistory || []),
            ],
          }
    ),
  };

  return { success: true, nextState, createdLedgerId: ledgerId };
}

/**
 * Set Emergency Fund monthly execution status
 */
export function applyEmergencyExecution(
  state: AppState,
  month: string,
  status: ExecutionStatus,
  realizedAmountInput?: number,
  accountIdOverride?: string
): OperationResult {
  const ef = state.emergencyFund;
  const prevExec = ef.monthExecutions?.[month];
  const prevRealized =
    prevExec && (prevExec.status === 'realizada' || prevExec.status === 'parcial')
      ? roundKz(prevExec.realizedAmount)
      : 0;

  const planned = roundKz(ef.monthlyContribution);
  let newRealized = 0;
  if (status === 'realizada') newRealized = planned;
  else if (status === 'parcial') {
    newRealized = Math.max(0, Math.min(planned, roundKz(realizedAmountInput ?? planned)));
  }

  const targetAccountId = accountIdOverride ?? ef.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  let ledger = [...state.ledger];
  const today = getTodayISO();

  if (prevExec?.ledgerEntryId) {
    ledger = appendReversal(
      ledger,
      prevExec.ledgerEntryId,
      `Alteração aporte mensal do Fundo de Emergência (${month})`,
      today,
      month
    ).ledger;
  }

  let newLedgerId: string | undefined;
  if (newRealized > 0) {
    newLedgerId = makeId('led');
    const entry: LedgerEntry = {
      id: newLedgerId,
      createdAt: new Date().toISOString(),
      date: today,
      month,
      type: 'emergency_deposit',
      amountKz: newRealized,
      originWallet: 'personal_cash',
      destinationWallet: 'emergency_fund',
      originAccountId: targetAccountId,
      originAccountName: targetAccountName,
      destinationAccountId: targetAccountId,
      destinationAccountName: targetAccountName,
      category: 'Fundo de Emergência',
      description: `Transferência mensal Fundo de Emergência (${month})`,
      relatedEntityType: 'emergency',
      relatedEntityId: 'emergency-fund',
      status: 'confirmed',
    };
    ledger = [entry, ...ledger];
  }

  const nextEfBalance = Math.max(0, roundKz(ef.currentBalance) - prevRealized + newRealized);

  const nextState: AppState = {
    ...state,
    ledger,
    emergencyFund: {
      ...ef,
      currentBalance: nextEfBalance,
      monthExecutions: {
        ...(ef.monthExecutions || {}),
        [month]: {
          status,
          realizedAmount: newRealized,
          ledgerEntryId: newLedgerId,
          updatedAt: new Date().toISOString(),
        },
      },
    },
  };

  return { success: true, nextState, createdLedgerId: newLedgerId };
}

/**
 * Manual Emergency Fund deposit or withdrawal (internal wallet transfer)
 */
export function applyEmergencyManualTransaction(
  state: AppState,
  type: 'deposit' | 'withdrawal',
  amountInput: number,
  reason: string,
  month: string,
  accountIdOverride?: string
): OperationResult {
  const amount = roundKz(amountInput);
  if (amount <= 0) return { success: false, nextState: state, error: 'Valor inválido.' };
  if (type === 'withdrawal' && amount > state.emergencyFund.currentBalance) {
    return {
      success: false,
      nextState: state,
      error: 'O levantamento excede o saldo actual do Fundo de Emergência.',
    };
  }

  const targetAccountId = accountIdOverride ?? state.emergencyFund.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  const today = getTodayISO();
  const ledgerId = makeId('led');
  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: today,
    month,
    type: type === 'deposit' ? 'emergency_deposit' : 'emergency_withdrawal',
    amountKz: amount,
    originWallet: type === 'deposit' ? 'personal_cash' : 'emergency_fund',
    destinationWallet: type === 'deposit' ? 'emergency_fund' : 'personal_cash',
    originAccountId: targetAccountId,
    originAccountName: targetAccountName,
    destinationAccountId: targetAccountId,
    destinationAccountName: targetAccountName,
    category: 'Fundo de Emergência',
    description: `${type === 'deposit' ? 'Depósito' : 'Levantamento'} Fundo de Emergência: ${reason}`,
    relatedEntityType: 'emergency',
    relatedEntityId: 'emergency-fund',
    status: 'confirmed',
    notes: reason,
  };

  const newTx = {
    id: makeId('ef-tx'),
    date: new Date().toISOString(),
    month,
    type,
    amount,
    reason,
    ledgerEntryId: ledgerId,
  };

  const delta = type === 'deposit' ? amount : -amount;
  const nextBal = Math.max(0, roundKz(state.emergencyFund.currentBalance) + delta);

  const nextState: AppState = {
    ...state,
    ledger: [entry, ...state.ledger],
    emergencyFund: {
      ...state.emergencyFund,
      currentBalance: nextBal,
      transactions: [newTx, ...state.emergencyFund.transactions],
    },
  };

  return { success: true, nextState, createdLedgerId: ledgerId };
}

/**
 * Allocate Unspent Funds atomically (prevents double counting!)
 */
export function applyUnspentAllocation(
  state: AppState,
  allocation: Omit<UnspentAllocation, 'id' | 'date' | 'ledgerEntryId'>
): OperationResult {
  const amount = roundKz(allocation.amount);
  if (amount <= 0) return { success: false, nextState: state, error: 'Valor inválido.' };

  const accountsInitialBalance = state.accounts.reduce(
    (sum, acc) => sum + roundKz(acc.initialBalance),
    0
  );

  // Check available unspent in fromMonth
  const sim = simulateTimeline({
    startMonth: allocation.fromMonth,
    monthCount: 1,
    initialBalance: state.initialBaselineBalance + accountsInitialBalance,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
  });
  const available = sim[0]?.netMonthUnspentAvailable ?? 0;
  if (amount > available) {
    return {
      success: false,
      nextState: state,
      error: `O valor (${amount} Kz) excede o saldo não utilizado disponível (${available} Kz).`,
    };
  }

  const today = getTodayISO();
  const ledgerId = makeId('led');
  const destWallet =
    allocation.targetType === 'goal'
      ? 'goals_savings'
      : allocation.targetType === 'emergency'
      ? 'emergency_fund'
      : allocation.targetType === 'debt'
      ? 'external'
      : 'personal_cash';

  const targetAccountId = allocation.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);

  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: today,
    month: allocation.fromMonth,
    type: 'unspent_allocation',
    amountKz: amount,
    originWallet: 'personal_cash',
    destinationWallet: destWallet,
    originAccountId: targetAccountId,
    originAccountName: targetAccountName,
    destinationAccountId: destWallet !== 'external' ? targetAccountId : undefined,
    destinationAccountName: destWallet !== 'external' ? targetAccountName : undefined,
    category: 'Alocação de Saldo Não Gasto',
    description: `Alocação de saldo não gasto para ${allocation.targetName}`,
    relatedEntityType: 'unspent',
    relatedEntityId: allocation.targetId,
    status: 'confirmed',
    notes: allocation.notes,
  };

  const newAllocation: UnspentAllocation = {
    ...allocation,
    amount,
    id: makeId('alloc'),
    date: new Date().toISOString(),
    ledgerEntryId: ledgerId,
  };

  let updatedGoals = state.goals;
  let updatedEF = state.emergencyFund;
  let updatedDebts = state.debts;

  if (allocation.targetType === 'goal' && allocation.targetId) {
    const targetGoal = state.goals.find((g) => g.id === allocation.targetId);
    if (targetGoal?.status === 'withdrawn') {
      return {
        success: false,
        nextState: state,
        error: 'Não é possível alocar saldo para uma meta já levantada/encerrada.',
      };
    }
    updatedGoals = state.goals.map((g) => {
      if (g.id !== allocation.targetId) return g;
      const newAmt = roundKz(g.currentAmount) + amount;
      const reached = newAmt >= g.targetAmount && g.targetAmount > 0;
      return {
        ...g,
        currentAmount: newAmt,
        status: reached || g.status === 'completed' ? 'completed' : g.status,
        achievedAt: reached || g.status === 'completed' ? g.achievedAt || today : g.achievedAt,
      };
    });
  } else if (allocation.targetType === 'emergency') {
    const newTx = {
      id: makeId('ef-tx'),
      date: new Date().toISOString(),
      month: allocation.fromMonth,
      type: 'deposit' as const,
      amount,
      reason: `Aporte através do Saldo Não Utilizado (${allocation.notes || 'Economia de despesas'})`,
      ledgerEntryId: ledgerId,
    };
    updatedEF = {
      ...state.emergencyFund,
      currentBalance: roundKz(state.emergencyFund.currentBalance) + amount,
      transactions: [newTx, ...state.emergencyFund.transactions],
    };
  } else if (allocation.targetType === 'debt' && allocation.targetId) {
    updatedDebts = state.debts.map((d) => {
      if (d.id !== allocation.targetId) return d;
      const newPaid = roundKz(d.paidAmount) + amount;
      const newRemaining = Math.max(0, roundKz(d.totalAmount) - newPaid);
      return {
        ...d,
        paidAmount: newPaid,
        remainingAmount: newRemaining,
        status: newRemaining === 0 ? 'settled' : d.status,
      };
    });
  }

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...state,
      goals: updatedGoals,
      emergencyFund: updatedEF,
      debts: updatedDebts,
      unspentAllocations: [newAllocation, ...state.unspentAllocations],
      ledger: [entry, ...state.ledger],
    },
  };
}

/**
 * Third-Party Custody Movement (Receipts, Withdrawals, Returns, Authorized Uses)
 */
export function applyThirdPartyMovement(
  state: AppState,
  params: {
    personId: string;
    type: ThirdPartyMovementType;
    amount: number;
    date: string;
    responsibleName: string;
    reason: string;
    accountId?: string;
    authorizationNote?: string;
    relatedLoanId?: string;
  }
): OperationResult {
  const person = state.thirdPartyPeople.find((p) => p.id === params.personId);
  if (!person) return { success: false, nextState: state, error: 'Pessoa não encontrada.' };

  const amount = roundKz(params.amount);
  if (amount <= 0) return { success: false, nextState: state, error: 'O valor deve ser maior que zero.' };

  const summary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  const pSummary = summary.people.find((p) => p.person.id === person.id);
  const available = pSummary?.availableForReturn ?? 0;
  const inUse = pSummary?.authorizedInUse ?? 0;

  if (
    (params.type === 'withdrawal' || params.type === 'return' || params.type === 'authorized_use') &&
    amount > available
  ) {
    return {
      success: false,
      nextState: state,
      error: `Saldo disponível para ${person.name} insuficiente (${available} Kz disponível).`,
    };
  }

  const accountName = resolveAccountName(state, params.accountId);

  if (
    params.accountId &&
    (params.type === 'withdrawal' || params.type === 'return' || params.type === 'authorized_use') &&
    hasTrackedAccountMovementsForPerson(person.id, state.ledger)
  ) {
    const accBal = getPersonBalanceInAccount(params.accountId, person.id, state.ledger);
    if (amount > accBal) {
      return {
        success: false,
        nextState: state,
        error: `Saldo insuficiente de ${person.name} na conta ${accountName || 'seleccionada'} (${accBal} Kz disponível nesta conta).`,
      };
    }
  }

  if (params.type === 'authorized_return' && amount > inUse) {
    return {
      success: false,
      nextState: state,
      error: `Valor de reposição (${amount} Kz) excede o montante em uso autorizado (${inUse} Kz).`,
    };
  }

  const month = params.date.slice(0, 7);
  const ledgerId = makeId('led');
  const ledgerTypeMap: Record<ThirdPartyMovementType, LedgerEntry['type']> = {
    receipt: 'third_party_receipt',
    withdrawal: 'third_party_withdrawal',
    return: 'third_party_return',
    authorized_use: 'third_party_authorized_use',
    authorized_return: 'third_party_authorized_return',
  };

  const isInflow = params.type === 'receipt' || params.type === 'authorized_return';
  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: params.date,
    month,
    type: ledgerTypeMap[params.type],
    amountKz: amount,
    originWallet: isInflow ? 'external' : 'third_party_custody',
    destinationWallet: isInflow ? 'third_party_custody' : 'external',
    originAccountId: isInflow ? undefined : params.accountId,
    originAccountName: isInflow ? undefined : accountName,
    destinationAccountId: isInflow ? params.accountId : undefined,
    destinationAccountName: isInflow ? accountName : undefined,
    category: 'Dinheiro de Terceiros',
    description: `${person.name}: ${params.reason}`,
    personId: person.id,
    relatedEntityType: 'third_party',
    relatedEntityId: person.id,
    status: 'confirmed',
    notes: params.authorizationNote,
  };

  const movement: ThirdPartyMovement = {
    id: makeId('tpm'),
    personId: person.id,
    personName: person.name,
    type: params.type,
    amount,
    date: params.date,
    month,
    responsibleName: params.responsibleName.trim() || 'Titular',
    reason: params.reason.trim(),
    accountId: params.accountId,
    accountName,
    authorizationNote: params.authorizationNote?.trim() || undefined,
    relatedLoanId: params.relatedLoanId,
    ledgerEntryId: ledgerId,
    createdAt: new Date().toISOString(),
  };

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...state,
      thirdPartyMovements: [movement, ...state.thirdPartyMovements],
      ledger: [entry, ...state.ledger],
    },
  };
}

/**
 * Create a Granted or Received Loan with strict source validation, account tracking,
 * and Internal vs External counterparty flows.
 */
export function applyCreateLoan(
  state: AppState,
  params: {
    direction: LoanDirection;
    partyName: string;
    counterpartyType?: LoanCounterpartyType;
    counterpartyPersonId?: string;
    originAccountId?: string;
    destinationAccountId?: string;
    externalAccountInfo?: string;
    fundingSource: LoanFundingSource;
    fundingPersonId?: string;
    authorizationNote?: string;
    principalAmount: number;
    interestRate?: number;
    loanDate: string;
    dueDate?: string;
    notes?: string;
  }
): OperationResult {
  const principal = roundKz(params.principalAmount);
  if (principal <= 0) {
    return { success: false, nextState: state, error: 'O valor principal deve ser maior que zero.' };
  }

  const counterpartyType: LoanCounterpartyType = params.counterpartyType || 'external';
  let resolvedPartyName = params.partyName.trim();
  let counterpartyPerson: AppState['thirdPartyPeople'][number] | undefined;

  if (counterpartyType === 'internal') {
    if (!params.counterpartyPersonId) {
      return {
        success: false,
        nextState: state,
        error: 'Seleccione a pessoa interna interveniente no empréstimo.',
      };
    }
    counterpartyPerson = state.thirdPartyPeople.find((p) => p.id === params.counterpartyPersonId);
    if (!counterpartyPerson) {
      return { success: false, nextState: state, error: 'Pessoa interna não encontrada.' };
    }
    if (
      params.direction === 'granted' &&
      params.fundingSource === 'third_party' &&
      params.fundingPersonId === counterpartyPerson.id
    ) {
      return {
        success: false,
        nextState: state,
        error: 'A pessoa interna destinatária não pode ser a mesma que financia o empréstimo.',
      };
    }
    resolvedPartyName = counterpartyPerson.name;
  } else if (!resolvedPartyName) {
    return { success: false, nextState: state, error: 'Informe o nome da pessoa/entidade.' };
  }

  const rate = params.interestRate && params.interestRate > 0 ? params.interestRate : 0;
  const totalDue = roundKz(principal * (1 + rate / 100));
  const loanId = makeId('loan');
  const month = params.loanDate.slice(0, 7);

  let workingState = state;
  let fundingPersonName: string | undefined;

  const originAccountId = params.originAccountId;
  const originAccountName = resolveAccountName(workingState, originAccountId);
  const destinationAccountId = params.destinationAccountId;
  const destinationAccountName = resolveAccountName(workingState, destinationAccountId);

  if (params.direction === 'granted') {
    if (params.fundingSource === 'third_party') {
      if (!params.fundingPersonId) {
        return {
          success: false,
          nextState: state,
          error: 'Seleccione o dono do dinheiro de terceiros utilizado.',
        };
      }
      const tpRes = applyThirdPartyMovement(workingState, {
        personId: params.fundingPersonId,
        type: 'authorized_use',
        amount: principal,
        date: params.loanDate,
        responsibleName: 'Titular',
        reason: `Empréstimo concedido a ${resolvedPartyName}`,
        accountId: originAccountId,
        authorizationNote: params.authorizationNote || 'Uso autorizado para empréstimo',
        relatedLoanId: loanId,
      });
      if (!tpRes.success) return tpRes;
      workingState = tpRes.nextState;
      fundingPersonName = workingState.thirdPartyPeople.find(
        (p) => p.id === params.fundingPersonId
      )?.name;
    }

    // If internal borrower: credit borrower's custody in the chosen destination account
    if (counterpartyType === 'internal' && counterpartyPerson) {
      const originLabel =
        params.fundingSource === 'third_party' ? fundingPersonName || 'Terceiro' : 'Titular';
      const borrowerRes = applyThirdPartyMovement(workingState, {
        personId: counterpartyPerson.id,
        type: 'receipt',
        amount: principal,
        date: params.loanDate,
        responsibleName: 'Titular',
        reason: `Empréstimo interno recebido de ${originLabel}`,
        accountId: destinationAccountId,
        relatedLoanId: loanId,
      });
      if (!borrowerRes.success) return borrowerRes;
      workingState = borrowerRes.nextState;
    }
  } else {
    // Received loan from internal third party in custody -> marks authorized_use in originAccountId
    if (counterpartyType === 'internal' && counterpartyPerson) {
      const lenderRes = applyThirdPartyMovement(workingState, {
        personId: counterpartyPerson.id,
        type: 'authorized_use',
        amount: principal,
        date: params.loanDate,
        responsibleName: 'Titular',
        reason: `Empréstimo recebido internamente de ${counterpartyPerson.name}`,
        accountId: originAccountId,
        authorizationNote: params.authorizationNote || 'Empréstimo interno para caixa pessoal',
        relatedLoanId: loanId,
      });
      if (!lenderRes.success) return lenderRes;
      workingState = lenderRes.nextState;
    }
  }

  const ledgerId = makeId('led');
  const originWallet =
    params.direction === 'received'
      ? counterpartyType === 'internal'
        ? 'third_party_custody'
        : 'external'
      : params.fundingSource === 'third_party'
      ? 'third_party_custody'
      : 'personal_cash';
  const destinationWallet =
    params.direction === 'received'
      ? 'personal_cash'
      : counterpartyType === 'internal'
      ? 'third_party_custody'
      : 'external';

  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: params.loanDate,
    month,
    type: params.direction === 'granted' ? 'loan_granted' : 'loan_received',
    amountKz: principal,
    originWallet,
    destinationWallet,
    originAccountId,
    originAccountName,
    destinationAccountId,
    destinationAccountName,
    category: 'Empréstimos',
    description:
      params.direction === 'granted'
        ? `Empréstimo concedido (${counterpartyType === 'internal' ? 'Interno' : 'Externo'}) a ${resolvedPartyName}${
            params.fundingSource === 'third_party' ? ` (c/ dinheiro de ${fundingPersonName})` : ''
          }`
        : `Empréstimo recebido (${counterpartyType === 'internal' ? 'Interno' : 'Externo'}) de ${resolvedPartyName} (passivo)`,
    personId:
      params.direction === 'granted' ? params.fundingPersonId : params.counterpartyPersonId,
    relatedEntityType: 'loan',
    relatedEntityId: loanId,
    status: 'confirmed',
    notes: params.notes,
  };

  const newLoan: Loan = {
    id: loanId,
    direction: params.direction,
    partyName: resolvedPartyName,
    counterpartyType,
    counterpartyPersonId: counterpartyType === 'internal' ? counterpartyPerson?.id : undefined,
    originAccountId,
    originAccountName,
    destinationAccountId,
    destinationAccountName,
    externalAccountInfo:
      counterpartyType === 'external' ? params.externalAccountInfo?.trim() || undefined : undefined,
    fundingSource: params.direction === 'received' ? 'personal' : params.fundingSource,
    fundingPersonId: params.direction === 'granted' ? params.fundingPersonId : undefined,
    fundingPersonName,
    authorizationNote: params.authorizationNote?.trim() || undefined,
    principalAmount: principal,
    interestRate: rate > 0 ? rate : undefined,
    totalDueAmount: totalDue,
    paidOrRecoveredAmount: 0,
    loanDate: params.loanDate,
    month,
    dueDate: params.dueDate || undefined,
    status: 'active',
    notes: params.notes?.trim() || undefined,
    payments: [],
    ledgerEntryId: ledgerId,
    createdAt: new Date().toISOString(),
  };

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...workingState,
      loans: [newLoan, ...workingState.loans],
      ledger: [entry, ...workingState.ledger],
    },
  };
}

/**
 * Record partial or full repayment on a Granted or Received loan
 */
export function applyLoanRepayment(
  state: AppState,
  loanId: string,
  amountInput: number,
  date: string,
  notes?: string,
  accountOptions?: {
    sourceAccountId?: string;
    destinationAccountId?: string;
  }
): OperationResult {
  const loan = state.loans.find((l) => l.id === loanId);
  if (!loan) return { success: false, nextState: state, error: 'Empréstimo não encontrado.' };
  if (loan.status === 'reversed') {
    return { success: false, nextState: state, error: 'Este empréstimo foi estornado.' };
  }

  const remaining = Math.max(0, roundKz(loan.totalDueAmount) - roundKz(loan.paidOrRecoveredAmount));
  const amount = roundKz(amountInput);
  if (amount <= 0 || amount > remaining) {
    return {
      success: false,
      nextState: state,
      error: `O valor deve estar entre 1 Kz e o saldo pendente (${remaining} Kz).`,
    };
  }

  const month = date.slice(0, 7);
  let workingState = state;

  const isInternal = loan.counterpartyType === 'internal' && Boolean(loan.counterpartyPersonId);
  const sourceAccountId =
    accountOptions?.sourceAccountId ??
    (loan.direction === 'granted'
      ? isInternal
        ? loan.destinationAccountId
        : undefined
      : loan.destinationAccountId);
  const destinationAccountId =
    accountOptions?.destinationAccountId ??
    (loan.direction === 'granted' ? loan.originAccountId : loan.originAccountId);

  const sourceAccountName = resolveAccountName(workingState, sourceAccountId);
  const destinationAccountName = resolveAccountName(workingState, destinationAccountId);

  // If granted loan with internal borrower, deduct from internal borrower's account first (validating balance!)
  if (loan.direction === 'granted' && isInternal && loan.counterpartyPersonId) {
    const creditorLabel =
      loan.fundingSource === 'third_party' ? loan.fundingPersonName || 'Terceiro' : 'Titular';
    const debtorOut = applyThirdPartyMovement(workingState, {
      personId: loan.counterpartyPersonId,
      type: 'return',
      amount,
      date,
      responsibleName: 'Titular',
      reason: `Pagamento de empréstimo interno a ${creditorLabel}`,
      accountId: sourceAccountId,
      relatedLoanId: loan.id,
    });
    if (!debtorOut.success) return debtorOut;
    workingState = debtorOut.nextState;
  }

  // If granted loan funded by a third party, restore their authorized_use balance into destinationAccountId
  if (loan.direction === 'granted' && loan.fundingSource === 'third_party' && loan.fundingPersonId) {
    const tpSummary = computeThirdPartySummary(
      workingState.thirdPartyPeople,
      workingState.thirdPartyMovements
    );
    const personSummary = tpSummary.people.find((p) => p.person.id === loan.fundingPersonId);
    const restoreAmount = Math.min(amount, personSummary?.authorizedInUse ?? 0);

    if (restoreAmount > 0) {
      const tpRes = applyThirdPartyMovement(workingState, {
        personId: loan.fundingPersonId,
        type: 'authorized_return',
        amount: restoreAmount,
        date,
        responsibleName: 'Titular',
        reason: `Recebimento de empréstimo de ${loan.partyName}`,
        accountId: destinationAccountId,
        relatedLoanId: loan.id,
      });
      if (!tpRes.success) return tpRes;
      workingState = tpRes.nextState;
    }
  }

  // If received loan from an internal third party, restore their authorized_use balance into destinationAccountId
  if (loan.direction === 'received' && isInternal && loan.counterpartyPersonId) {
    const tpSummary = computeThirdPartySummary(
      workingState.thirdPartyPeople,
      workingState.thirdPartyMovements
    );
    const personSummary = tpSummary.people.find((p) => p.person.id === loan.counterpartyPersonId);
    const restoreAmount = Math.min(amount, personSummary?.authorizedInUse ?? 0);
    if (restoreAmount > 0) {
      const tpRes = applyThirdPartyMovement(workingState, {
        personId: loan.counterpartyPersonId,
        type: 'authorized_return',
        amount: restoreAmount,
        date,
        responsibleName: 'Titular',
        reason: `Devolução de empréstimo interno a ${loan.partyName}`,
        accountId: destinationAccountId,
        relatedLoanId: loan.id,
      });
      if (!tpRes.success) return tpRes;
      workingState = tpRes.nextState;
    }
  }

  const ledgerId = makeId('led');
  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date,
    month,
    type: loan.direction === 'granted' ? 'loan_granted_repayment' : 'loan_received_repayment',
    amountKz: amount,
    originWallet:
      loan.direction === 'granted'
        ? isInternal
          ? 'third_party_custody'
          : 'external'
        : 'personal_cash',
    destinationWallet:
      loan.direction === 'granted'
        ? loan.fundingSource === 'third_party'
          ? 'third_party_custody'
          : 'personal_cash'
        : isInternal
        ? 'third_party_custody'
        : 'external',
    originAccountId: sourceAccountId,
    originAccountName: sourceAccountName,
    destinationAccountId,
    destinationAccountName,
    category: 'Empréstimos',
    description:
      loan.direction === 'granted'
        ? `Recebimento parcial/total empréstimo de ${loan.partyName}`
        : `Pagamento empréstimo devido a ${loan.partyName}`,
    personId: loan.fundingPersonId ?? loan.counterpartyPersonId,
    relatedEntityType: 'loan',
    relatedEntityId: loan.id,
    status: 'confirmed',
    notes,
  };

  const payment: LoanPayment = {
    id: makeId('lpay'),
    loanId: loan.id,
    amount,
    date,
    month,
    sourceAccountId,
    sourceAccountName,
    destinationAccountId,
    destinationAccountName,
    notes,
    ledgerEntryId: ledgerId,
    createdAt: new Date().toISOString(),
  };

  const newPaid = roundKz(loan.paidOrRecoveredAmount) + amount;
  const isSettled = newPaid >= roundKz(loan.totalDueAmount);

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...workingState,
      ledger: [entry, ...workingState.ledger],
      loans: workingState.loans.map((l) =>
        l.id !== loanId
          ? l
          : {
              ...l,
              paidOrRecoveredAmount: newPaid,
              status: isSettled ? 'settled' : l.status,
              payments: [payment, ...l.payments],
            }
      ),
    },
  };
}

/**
 * Explicit Ledger Reversal ("Estorno") — NEVER silently deletes confirmed history;
 * marks original entry reversed, adds audit reversal entry, and rolls back linked balances.
 */
export function applyLedgerReversal(
  state: AppState,
  entryId: string,
  reason: string
): OperationResult {
  const target = state.ledger.find((e) => e.id === entryId);
  if (!target) return { success: false, nextState: state, error: 'Registo não encontrado.' };
  if (target.status === 'reversed') {
    return { success: false, nextState: state, error: 'Este movimento já foi estornado.' };
  }
  if (target.type === 'reversal') {
    return { success: false, nextState: state, error: 'Não é possível estornar um estorno.' };
  }

  // Pre-validate SubAccount deposit reversal so balance never goes negative
  if (target.type === 'sub_account_deposit') {
    const subId = target.subAccountId || target.relatedEntityId;
    const sub = (state.subAccounts || []).find((s) => s.id === subId);
    if (sub && roundKz(sub.balance) < roundKz(target.amountKz)) {
      return {
        success: false,
        nextState: state,
        error: `Não é possível estornar esta entrada porque parte do saldo já foi utilizada na subconta "${sub.name}" (saldo actual: ${roundKz(sub.balance)} Kz). Estorne primeiro a saída/gasto.`,
      };
    }
    if (!sub && subId) {
      const remainingOrphanBal = state.accounts.reduce(
        (sum, acc) => sum + getSubAccountBalanceInAccount(acc.id, subId, state.ledger),
        0
      );
      if (remainingOrphanBal < roundKz(target.amountKz)) {
        return {
          success: false,
          nextState: state,
          error: 'Esta subconta já foi removida e parte do valor já foi movimentada. Utilize «Limpar histórico órfão» ou elimine primeiro a despesa associada.',
        };
      }
    }
  }

  const today = getTodayISO();
  const { ledger: updatedLedger } = appendReversal(
    state.ledger,
    entryId,
    reason.trim() || 'Estorno manual',
    today,
    target.month
  );

  let nextState: AppState = { ...state, ledger: updatedLedger };

  // Roll back linked entity side-effects cleanly
  if (target.type === 'income' && target.relatedEntityId) {
    nextState.incomes = nextState.incomes.map((inc) => {
      if (inc.id !== target.relatedEntityId) return inc;
      const exec = inc.monthExecutions?.[target.month];
      if (exec?.ledgerEntryId === entryId) {
        return {
          ...inc,
          monthExecutions: {
            ...inc.monthExecutions,
            [target.month]: { status: 'prevista', realizedAmount: 0 },
          },
        };
      }
      return inc;
    });
  } else if (target.type === 'expense' && target.relatedEntityId) {
    nextState.expenses = nextState.expenses.map((exp) => {
      if (exp.id !== target.relatedEntityId) return exp;
      const exec = exp.monthExecutions?.[target.month];
      if (exec?.ledgerEntryId === entryId) {
        return {
          ...exp,
          monthExecutions: {
            ...exp.monthExecutions,
            [target.month]: { status: 'prevista', realizedAmount: 0 },
          },
        };
      }
      return exp;
    });
  } else if ((target.type === 'goal_deposit' || target.type === 'goal_withdrawal') && target.relatedEntityId) {
    nextState.goals = nextState.goals.map((g) => {
      if (g.id === target.relatedEntityId) {
        const delta = target.type === 'goal_deposit' ? -target.amountKz : target.amountKz;
        const newAmt = Math.max(0, roundKz(g.currentAmount) + delta);
        const updatedExecs = { ...(g.monthExecutions || {}) };
        if (updatedExecs[target.month]?.ledgerEntryId === entryId) {
          updatedExecs[target.month] = { status: 'prevista', realizedAmount: 0 };
        }
        const prevWithdrawn = roundKz(g.withdrawnAmount || 0);
        const nextWithdrawn =
          target.type === 'goal_withdrawal' && prevWithdrawn > 0
            ? Math.max(0, prevWithdrawn - target.amountKz)
            : prevWithdrawn;
        const wasAchieved =
          g.status === 'withdrawn' ||
          g.status === 'completed' ||
          (g.targetAmount > 0 && newAmt >= g.targetAmount);
        return {
          ...g,
          currentAmount: newAmt,
          withdrawnAmount: nextWithdrawn > 0 ? nextWithdrawn : undefined,
          withdrawnAt: target.type === 'goal_withdrawal' && newAmt > 0 ? undefined : g.withdrawnAt,
          status: wasAchieved ? 'completed' : g.status === 'paused' ? 'paused' : 'in_progress',
          monthExecutions: updatedExecs,
          movements: (g.movements || []).map((m) =>
            m.ledgerEntryId === entryId ? { ...m, reversed: true } : m
          ),
        };
      }
      if (
        target.type === 'goal_withdrawal' &&
        target.destinationEntityType === 'goal' &&
        target.destinationEntityId === g.id
      ) {
        const newAmt = Math.max(0, roundKz(g.currentAmount) - target.amountKz);
        return {
          ...g,
          currentAmount: newAmt,
          status: newAmt >= g.targetAmount && g.targetAmount > 0 ? 'completed' : 'in_progress',
          movements: (g.movements || []).map((m) =>
            m.ledgerEntryId === entryId ? { ...m, reversed: true } : m
          ),
        };
      }
      return g;
    });
    if (
      target.type === 'goal_withdrawal' &&
      target.destinationEntityType === 'sub_account' &&
      target.destinationEntityId
    ) {
      nextState.subAccounts = (nextState.subAccounts || []).map((sa) =>
        sa.id === target.destinationEntityId
          ? { ...sa, balance: Math.max(0, roundKz(sa.balance) - target.amountKz) }
          : sa
      );
      nextState.subAccountMovements = (nextState.subAccountMovements || []).map((m) =>
        m.ledgerEntryId === entryId ? { ...m, reversed: true } : m
      );
    } else if (
      target.type === 'goal_withdrawal' &&
      target.destinationEntityType === 'emergency'
    ) {
      nextState.emergencyFund = {
        ...nextState.emergencyFund,
        currentBalance: Math.max(0, roundKz(nextState.emergencyFund.currentBalance) - target.amountKz),
        transactions: nextState.emergencyFund.transactions.map((t) =>
          t.ledgerEntryId === entryId ? { ...t, reversed: true } : t
        ),
      };
    }
  } else if (target.type === 'debt_payment' && target.relatedEntityId) {
    nextState.debts = nextState.debts.map((d) => {
      if (d.id !== target.relatedEntityId) return d;
      const newPaid = Math.max(0, roundKz(d.paidAmount) - target.amountKz);
      const newRemaining = Math.max(0, roundKz(d.totalAmount) - newPaid);
      const updatedExecs = { ...(d.monthExecutions || {}) };
      if (updatedExecs[target.month]?.ledgerEntryId === entryId) {
        updatedExecs[target.month] = { status: 'prevista', realizedAmount: 0 };
      }
      return {
        ...d,
        paidAmount: newPaid,
        remainingAmount: newRemaining,
        status: newRemaining === 0 ? 'settled' : 'active',
        monthExecutions: updatedExecs,
        paymentHistory: (d.paymentHistory || []).map((p) =>
          p.ledgerEntryId === entryId ? { ...p, reversed: true } : p
        ),
      };
    });
  } else if (target.type === 'emergency_deposit' || target.type === 'emergency_withdrawal') {
    const delta = target.type === 'emergency_deposit' ? -target.amountKz : target.amountKz;
    const updatedExecs = { ...(nextState.emergencyFund.monthExecutions || {}) };
    if (updatedExecs[target.month]?.ledgerEntryId === entryId) {
      updatedExecs[target.month] = { status: 'prevista', realizedAmount: 0 };
    }
    nextState.emergencyFund = {
      ...nextState.emergencyFund,
      currentBalance: Math.max(0, roundKz(nextState.emergencyFund.currentBalance) + delta),
      monthExecutions: updatedExecs,
      transactions: nextState.emergencyFund.transactions.map((t) =>
        t.ledgerEntryId === entryId ? { ...t, reversed: true } : t
      ),
    };
  } else if (target.type === 'unspent_allocation') {
    const alloc = nextState.unspentAllocations.find((a) => a.ledgerEntryId === entryId);
    if (alloc) {
      nextState.unspentAllocations = nextState.unspentAllocations.map((a) =>
        a.id === alloc.id ? { ...a, reversed: true } : a
      );
      if (alloc.targetType === 'goal' && alloc.targetId) {
        nextState.goals = nextState.goals.map((g) => {
          if (g.id !== alloc.targetId) return g;
          const newAmt = Math.max(0, roundKz(g.currentAmount) - alloc.amount);
          return { ...g, currentAmount: newAmt, status: newAmt >= g.targetAmount ? 'completed' : 'in_progress' };
        });
      } else if (alloc.targetType === 'emergency') {
        nextState.emergencyFund = {
          ...nextState.emergencyFund,
          currentBalance: Math.max(0, roundKz(nextState.emergencyFund.currentBalance) - alloc.amount),
          transactions: nextState.emergencyFund.transactions.map((t) =>
            t.ledgerEntryId === entryId ? { ...t, reversed: true } : t
          ),
        };
      } else if (alloc.targetType === 'debt' && alloc.targetId) {
        nextState.debts = nextState.debts.map((d) => {
          if (d.id !== alloc.targetId) return d;
          const newPaid = Math.max(0, roundKz(d.paidAmount) - alloc.amount);
          return {
            ...d,
            paidAmount: newPaid,
            remainingAmount: Math.max(0, roundKz(d.totalAmount) - newPaid),
            status: 'active',
          };
        });
      }
    }
  } else if (
    target.type === 'third_party_receipt' ||
    target.type === 'third_party_withdrawal' ||
    target.type === 'third_party_return' ||
    target.type === 'third_party_authorized_use' ||
    target.type === 'third_party_authorized_return'
  ) {
    nextState.thirdPartyMovements = nextState.thirdPartyMovements.map((m) =>
      m.ledgerEntryId === entryId ? { ...m, reversed: true } : m
    );
  } else if (target.type === 'loan_granted' || target.type === 'loan_received') {
    nextState.loans = nextState.loans.map((l) =>
      l.ledgerEntryId === entryId ? { ...l, status: 'reversed' } : l
    );
    // Reverse linked custody movements (authorized_use & internal borrower receipt) + their ledger entries
    const linkedIdsToReverse: string[] = [];
    nextState.thirdPartyMovements = nextState.thirdPartyMovements.map((m) => {
      if (
        !m.reversed &&
        m.relatedLoanId === target.relatedEntityId &&
        (m.type === 'authorized_use' || m.type === 'receipt')
      ) {
        if (m.ledgerEntryId) linkedIdsToReverse.push(m.ledgerEntryId);
        return { ...m, reversed: true };
      }
      return m;
    });
    for (const linkedLedId of linkedIdsToReverse) {
      nextState.ledger = appendReversal(
        nextState.ledger,
        linkedLedId,
        reason.trim() || 'Estorno em cascata de empréstimo',
        today,
        target.month
      ).ledger;
    }
  } else if (target.type === 'loan_granted_repayment' || target.type === 'loan_received_repayment') {
    const reversedLoan = nextState.loans.find((l) => l.id === target.relatedEntityId);
    nextState.loans = nextState.loans.map((l) => {
      if (l.id !== target.relatedEntityId) return l;
      const newPaid = Math.max(0, roundKz(l.paidOrRecoveredAmount) - target.amountKz);
      return {
        ...l,
        paidOrRecoveredAmount: newPaid,
        status: 'active',
        payments: l.payments.map((p) =>
          p.ledgerEntryId === entryId ? { ...p, reversed: true } : p
        ),
      };
    });

    const linkedIdsToReverse: string[] = [];
    let linkedAuthReturnReversed = false;
    let linkedInternalReturnReversed = false;
    nextState.thirdPartyMovements = nextState.thirdPartyMovements.map((m) => {
      if (m.reversed || m.relatedLoanId !== target.relatedEntityId) return m;
      if (
        !linkedAuthReturnReversed &&
        m.type === 'authorized_return' &&
        (reversedLoan?.fundingSource === 'third_party' ||
          reversedLoan?.counterpartyType === 'internal') &&
        m.amount <= target.amountKz
      ) {
        linkedAuthReturnReversed = true;
        if (m.ledgerEntryId) linkedIdsToReverse.push(m.ledgerEntryId);
        return { ...m, reversed: true };
      }
      if (
        !linkedInternalReturnReversed &&
        target.type === 'loan_granted_repayment' &&
        reversedLoan?.counterpartyType === 'internal' &&
        m.type === 'return' &&
        m.amount === target.amountKz
      ) {
        linkedInternalReturnReversed = true;
        if (m.ledgerEntryId) linkedIdsToReverse.push(m.ledgerEntryId);
        return { ...m, reversed: true };
      }
      return m;
    });
    for (const linkedLedId of linkedIdsToReverse) {
      nextState.ledger = appendReversal(
        nextState.ledger,
        linkedLedId,
        reason.trim() || 'Estorno em cascata de pagamento de empréstimo',
        today,
        target.month
      ).ledger;
    }
  } else if (target.type === 'sub_account_deposit') {
    const subId = target.subAccountId || target.relatedEntityId;
    nextState.subAccounts = (nextState.subAccounts || []).map((sa) =>
      sa.id !== subId
        ? sa
        : { ...sa, balance: Math.max(0, roundKz(sa.balance) - roundKz(target.amountKz)) }
    );
    nextState.subAccountMovements = (nextState.subAccountMovements || []).map((m) =>
      m.ledgerEntryId === entryId ? { ...m, reversed: true } : m
    );
  } else if (target.type === 'sub_account_withdrawal') {
    const subId = target.subAccountId || target.relatedEntityId;
    const subExists = (nextState.subAccounts || []).some((sa) => sa.id === subId);
    if (subExists) {
      nextState.subAccounts = (nextState.subAccounts || []).map((sa) =>
        sa.id !== subId
          ? sa
          : { ...sa, balance: roundKz(sa.balance) + roundKz(target.amountKz) }
      );
    } else if (subId) {
      // Orphaned withdrawal from an already-deleted subaccount: return amount to personal_cash in origin bank
      const destAccId = target.originAccountId;
      const destAccName = resolveAccountName(nextState, destAccId) || target.originAccountName;
      nextState.ledger = [
        {
          id: makeId('led'),
          createdAt: new Date().toISOString(),
          date: today,
          month: target.month,
          type: 'wallet_transfer',
          amountKz: roundKz(target.amountKz),
          originWallet: 'sub_accounts',
          destinationWallet: 'personal_cash',
          originAccountId: destAccId,
          originAccountName: destAccName,
          destinationAccountId: destAccId,
          destinationAccountName: destAccName,
          category: 'Subcontas',
          description: `Devolução ao Caixa Pessoal (Estorno de despesa de subconta removida)`,
          subAccountId: subId,
          relatedEntityType: 'sub_account',
          relatedEntityId: subId,
          status: 'confirmed',
        },
        ...nextState.ledger,
      ];
    }
    let linkedExpenseIdToRemove: string | undefined;
    nextState.subAccountMovements = (nextState.subAccountMovements || []).map((m) => {
      if (m.ledgerEntryId === entryId) {
        linkedExpenseIdToRemove = m.relatedExpenseId;
        return { ...m, reversed: true };
      }
      return m;
    });
    if (linkedExpenseIdToRemove) {
      nextState.expenses = nextState.expenses.filter((exp) => exp.id !== linkedExpenseIdToRemove);
    }
  } else if (target.type === 'emergency_adjustment') {
    const delta =
      target.destinationWallet === 'emergency_fund' ? -target.amountKz : target.amountKz;
    nextState.emergencyFund = {
      ...nextState.emergencyFund,
      currentBalance: Math.max(0, roundKz(nextState.emergencyFund.currentBalance) + delta),
      transactions: nextState.emergencyFund.transactions.map((t) =>
        t.ledgerEntryId === entryId ? { ...t, reversed: true } : t
      ),
    };
  }

  return { success: true, nextState };
}

/**
 * Delete a registered Loan safely: reverses its active payments & loan entry
 * (rolling back custody & account balances) and removes the loan record.
 */
export function applyDeleteLoan(state: AppState, loanId: string): OperationResult {
  const loan = state.loans.find((l) => l.id === loanId);
  if (!loan) {
    return { success: false, nextState: state, error: 'Empréstimo não encontrado.' };
  }

  let workingState = state;

  // 1. Reverse all active payments first
  for (const payment of loan.payments) {
    if (!payment.reversed && payment.ledgerEntryId) {
      const entry = workingState.ledger.find((e) => e.id === payment.ledgerEntryId);
      if (entry && entry.status !== 'reversed') {
        const revPay = applyLedgerReversal(
          workingState,
          payment.ledgerEntryId,
          `Eliminação de empréstimo (${loan.partyName})`
        );
        if (!revPay.success) return revPay;
        workingState = revPay.nextState;
      }
    }
  }

  // 2. Reverse loan principal entry if active
  if (loan.status !== 'reversed' && loan.ledgerEntryId) {
    const entry = workingState.ledger.find((e) => e.id === loan.ledgerEntryId);
    if (entry && entry.status !== 'reversed') {
      const revLoan = applyLedgerReversal(
        workingState,
        loan.ledgerEntryId,
        `Eliminação de empréstimo (${loan.partyName})`
      );
      if (!revLoan.success) return revLoan;
      workingState = revLoan.nextState;
    }
  }

  return {
    success: true,
    nextState: {
      ...workingState,
      loans: workingState.loans.filter((l) => l.id !== loanId),
    },
  };
}

/**
 * Delete a Third-Party Person account safely:
 * blocks only if an active unreversed loan references this person;
 * otherwise reverses all their custody movements in the ledger and removes the person + movements.
 */
export function applyDeleteThirdPartyPerson(state: AppState, personId: string): OperationResult {
  const person = state.thirdPartyPeople.find((p) => p.id === personId);
  if (!person) {
    return { success: false, nextState: state, error: 'Conta de terceiro não encontrada.' };
  }

  const activeLinkedLoans = state.loans.filter(
    (l) =>
      l.status !== 'reversed' &&
      l.status !== 'settled' &&
      (l.fundingPersonId === personId || l.counterpartyPersonId === personId)
  );
  if (activeLinkedLoans.length > 0) {
    return {
      success: false,
      nextState: state,
      error: `Esta pessoa está associada a ${activeLinkedLoans.length} empréstimo(s) em aberto. Elimine ou liquide esses empréstimos primeiro.`,
    };
  }

  let ledger = [...state.ledger];
  const today = getTodayISO();

  for (const mov of state.thirdPartyMovements) {
    if (mov.personId === personId && !mov.reversed && mov.ledgerEntryId) {
      ledger = appendReversal(
        ledger,
        mov.ledgerEntryId,
        `Eliminação da conta de terceiro (${person.name})`,
        today,
        mov.month
      ).ledger;
    }
  }

  return {
    success: true,
    nextState: {
      ...state,
      ledger,
      thirdPartyPeople: state.thirdPartyPeople.filter((p) => p.id !== personId),
      thirdPartyMovements: state.thirdPartyMovements.filter((m) => m.personId !== personId),
    },
  };
}

// ======================================================
// SUBACCOUNTS (SUBCONTAS POR OBJECTIVOS)
// ======================================================

/**
 * Move money from Personal Cash (in a bank/account) into a Personal SubAccount
 */
export function applySubAccountDeposit(
  state: AppState,
  params: {
    subAccountId: string;
    amount: number;
    date: string;
    accountId?: string;
    reason: string;
    notes?: string;
  }
): OperationResult {
  const sub = (state.subAccounts || []).find((s) => s.id === params.subAccountId);
  if (!sub) return { success: false, nextState: state, error: 'Subconta não encontrada.' };

  const amount = roundKz(params.amount);
  if (amount <= 0) {
    return { success: false, nextState: state, error: 'O valor da entrada deve ser maior que zero.' };
  }

  const targetAccountId = params.accountId ?? sub.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);

  if (targetAccountId) {
    const accSummary = computeAccountsSummary(
      state.accounts,
      state.ledger,
      state.thirdPartyPeople,
      state.initialBaselineBalance,
      state.subAccounts || []
    );
    const acc = accSummary.accounts.find((a) => a.account.id === targetAccountId);
    const availablePersonal = acc?.personalCashBalance ?? 0;
    if (amount > availablePersonal) {
      return {
        success: false,
        nextState: state,
        error: `Saldo pessoal disponível insuficiente em ${acc?.account.name || 'conta seleccionada'} (${availablePersonal} Kz disponível). Receba um rendimento ou transfira saldo para esta conta primeiro.`,
      };
    }
  }

  const month = params.date.slice(0, 7);
  const ledgerId = makeId('led');
  const reasonText = params.reason.trim() || `Entrada em ${sub.name}`;

  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: params.date,
    month,
    type: 'sub_account_deposit',
    amountKz: amount,
    originWallet: 'personal_cash',
    destinationWallet: 'sub_accounts',
    originAccountId: targetAccountId,
    originAccountName: targetAccountName,
    destinationAccountId: targetAccountId,
    destinationAccountName: targetAccountName,
    category: 'Subcontas',
    description: `Subconta ${sub.name}: ${reasonText}`,
    subAccountId: sub.id,
    relatedEntityType: 'sub_account',
    relatedEntityId: sub.id,
    status: 'confirmed',
    notes: params.notes?.trim() || undefined,
  };

  const mov: SubAccountMovement = {
    id: makeId('sam'),
    subAccountId: sub.id,
    subAccountName: sub.name,
    type: 'deposit',
    amount,
    date: params.date,
    month,
    accountId: targetAccountId,
    accountName: targetAccountName,
    reason: reasonText,
    notes: params.notes?.trim() || undefined,
    ledgerEntryId: ledgerId,
    createdAt: new Date().toISOString(),
  };

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...state,
      ledger: [entry, ...state.ledger],
      subAccounts: (state.subAccounts || []).map((s) =>
        s.id === sub.id ? { ...s, balance: roundKz(s.balance) + amount } : s
      ),
      subAccountMovements: [mov, ...(state.subAccountMovements || [])],
    },
  };
}

/**
 * Spend / Withdraw money from a SubAccount:
 * 1) Strictly rejects amount > subAccount.balance (and per-bank balance if tracked)
 * 2) Deducts from SubAccount balance
 * 3) Automatically registers a realized variable Expense without double-deducting personal_cash!
 */
export function applySubAccountWithdrawal(
  state: AppState,
  params: {
    subAccountId: string;
    amount: number;
    date: string;
    accountId?: string;
    expenseCategory?: ExpenseCategory;
    reason: string;
    notes?: string;
  }
): OperationResult {
  const sub = (state.subAccounts || []).find((s) => s.id === params.subAccountId);
  if (!sub) return { success: false, nextState: state, error: 'Subconta não encontrada.' };

  const amount = roundKz(params.amount);
  if (amount <= 0) {
    return { success: false, nextState: state, error: 'O valor da saída deve ser maior que zero.' };
  }

  const availableSubBal = roundKz(sub.balance);
  if (amount > availableSubBal) {
    return {
      success: false,
      nextState: state,
      error: `Saída rejeitada: o valor (${amount} Kz) excede o saldo disponível na subconta "${sub.name}" (${availableSubBal} Kz).`,
    };
  }

  // Resolve origin bank account: explicit override -> subaccount default -> bank holding balance
  let targetAccountId = params.accountId ?? sub.accountId;
  if (targetAccountId) {
    const bankSubBal = getSubAccountBalanceInAccount(targetAccountId, sub.id, state.ledger);
    if (bankSubBal > 0 && amount > bankSubBal) {
      return {
        success: false,
        nextState: state,
        error: `Saldo insuficiente da subconta "${sub.name}" no banco seleccionado (${bankSubBal} Kz disponível neste banco).`,
      };
    }
    if (bankSubBal === 0) {
      const altBank = state.accounts.find(
        (acc) => getSubAccountBalanceInAccount(acc.id, sub.id, state.ledger) >= amount
      );
      if (altBank) {
        targetAccountId = altBank.id;
      }
    }
  } else {
    const altBank = state.accounts.find(
      (acc) => getSubAccountBalanceInAccount(acc.id, sub.id, state.ledger) >= amount
    );
    if (altBank) {
      targetAccountId = altBank.id;
    }
  }

  const targetAccountName = resolveAccountName(state, targetAccountId);
  const month = params.date.slice(0, 7);
  const ledgerId = makeId('led');
  const expenseId = makeId('exp');
  const reasonText = params.reason.trim() || `Gasto da subconta ${sub.name}`;
  const expenseCategory: ExpenseCategory = params.expenseCategory || sub.category || 'other';

  const entry: LedgerEntry = {
    id: ledgerId,
    createdAt: new Date().toISOString(),
    date: params.date,
    month,
    type: 'sub_account_withdrawal',
    amountKz: amount,
    originWallet: 'sub_accounts',
    destinationWallet: 'external',
    originAccountId: targetAccountId,
    originAccountName: targetAccountName,
    category: expenseCategory,
    description: `Gasto Subconta (${sub.name}): ${reasonText}`,
    subAccountId: sub.id,
    relatedEntityType: 'sub_account',
    relatedEntityId: sub.id,
    status: 'confirmed',
    notes: params.notes?.trim() || undefined,
  };

  const autoExpense: Expense = {
    id: expenseId,
    name: `${reasonText} (${sub.name})`,
    category: expenseCategory,
    recurrence: 'variavel',
    amount,
    startMonth: month,
    priority: 'medium',
    isPaused: false,
    accountId: targetAccountId,
    subAccountId: sub.id,
    subAccountName: sub.name,
    notes: params.notes?.trim() || `Registado automaticamente via subconta ${sub.name}`,
    monthExecutions: {
      [month]: {
        status: 'realizada',
        realizedAmount: amount,
        ledgerEntryId: ledgerId,
        updatedAt: new Date().toISOString(),
      },
    },
  };

  const mov: SubAccountMovement = {
    id: makeId('sam'),
    subAccountId: sub.id,
    subAccountName: sub.name,
    type: 'withdrawal',
    amount,
    date: params.date,
    month,
    accountId: targetAccountId,
    accountName: targetAccountName,
    expenseCategory,
    reason: reasonText,
    notes: params.notes?.trim() || undefined,
    relatedExpenseId: expenseId,
    ledgerEntryId: ledgerId,
    createdAt: new Date().toISOString(),
  };

  return {
    success: true,
    createdLedgerId: ledgerId,
    nextState: {
      ...state,
      ledger: [entry, ...state.ledger],
      expenses: [...state.expenses, autoExpense],
      subAccounts: (state.subAccounts || []).map((s) =>
        s.id === sub.id ? { ...s, balance: Math.max(0, roundKz(s.balance) - amount) } : s
      ),
      subAccountMovements: [mov, ...(state.subAccountMovements || [])],
    },
  };
}

/**
 * Purge all transactions, movements, and auto-created expenses of a SubAccount (active or orphaned),
 * returning any deposited/used personal funds cleanly back to the origin bank account(s).
 */
export function applyPurgeSubAccountHistory(state: AppState, subAccountId: string): OperationResult {
  const relatedExpenseIds = new Set<string>();
  for (const exp of state.expenses) {
    if (exp.subAccountId === subAccountId) {
      relatedExpenseIds.add(exp.id);
    }
  }
  for (const mov of state.subAccountMovements || []) {
    if (mov.subAccountId === subAccountId && mov.relatedExpenseId) {
      relatedExpenseIds.add(mov.relatedExpenseId);
    }
  }

  const directSubEntryIds = new Set<string>();
  const goalWithdrawalIds = new Set<string>();

  for (const entry of state.ledger) {
    const matchesSub =
      entry.subAccountId === subAccountId ||
      (entry.relatedEntityType === 'sub_account' && entry.relatedEntityId === subAccountId) ||
      (entry.destinationEntityType === 'sub_account' && entry.destinationEntityId === subAccountId);

    if (!matchesSub) continue;

    if (entry.type === 'goal_withdrawal') {
      goalWithdrawalIds.add(entry.id);
    } else if (
      entry.type === 'sub_account_deposit' ||
      entry.type === 'sub_account_withdrawal' ||
      (entry.type === 'wallet_transfer' &&
        (entry.originWallet === 'sub_accounts' || entry.destinationWallet === 'sub_accounts'))
    ) {
      directSubEntryIds.add(entry.id);
    }
  }

  const extraExpenseLedgerIds = new Set<string>();
  for (const exp of state.expenses) {
    if (!relatedExpenseIds.has(exp.id)) continue;
    for (const exec of Object.values(exp.monthExecutions || {})) {
      if (exec.ledgerEntryId) extraExpenseLedgerIds.add(exec.ledgerEntryId);
    }
  }

  const nextLedger: LedgerEntry[] = [];
  for (const entry of state.ledger) {
    if (directSubEntryIds.has(entry.id) || extraExpenseLedgerIds.has(entry.id)) {
      continue;
    }
    if (
      entry.type === 'reversal' &&
      ((entry.reversedEntryId &&
        (directSubEntryIds.has(entry.reversedEntryId) ||
          extraExpenseLedgerIds.has(entry.reversedEntryId))) ||
        (entry.relatedEntityType === 'sub_account' &&
          entry.relatedEntityId === subAccountId &&
          (!entry.reversedEntryId || !goalWithdrawalIds.has(entry.reversedEntryId))))
    ) {
      continue;
    }

    if (
      entry.type === 'goal_withdrawal' &&
      entry.destinationWallet === 'sub_accounts' &&
      (entry.subAccountId === subAccountId || entry.destinationEntityId === subAccountId)
    ) {
      nextLedger.push({
        ...entry,
        destinationWallet: 'personal_cash',
        subAccountId: undefined,
        destinationEntityType: undefined,
        destinationEntityId: undefined,
        description: entry.description.includes('→ Subconta:')
          ? entry.description.replace(/→ Subconta:.*$/, '→ Conta Livre (Subconta eliminada)')
          : `${entry.description} (Subconta eliminada → Conta Livre)`,
      });
      continue;
    }

    nextLedger.push(entry);
  }

  return {
    success: true,
    nextState: {
      ...state,
      ledger: nextLedger,
      expenses: state.expenses.filter((exp) => !relatedExpenseIds.has(exp.id)),
      subAccounts: (state.subAccounts || []).filter((s) => s.id !== subAccountId),
      subAccountMovements: (state.subAccountMovements || []).filter(
        (m) => m.subAccountId !== subAccountId
      ),
    },
  };
}

/**
 * Delete a SubAccount and eliminate all of its transactions, expenses, and movements cleanly,
 * returning all deposited/used money back to the origin bank account(s).
 */
export function applyDeleteSubAccount(state: AppState, subAccountId: string): OperationResult {
  const sub = (state.subAccounts || []).find((s) => s.id === subAccountId);
  if (!sub) return { success: false, nextState: state, error: 'Subconta não encontrada.' };
  return applyPurgeSubAccountHistory(state, subAccountId);
}

/**
 * Delete an Expense safely: reverses any confirmed payments (whether from a bank's personal_cash
 * or from a SubAccount) so the paid amount returns directly to the origin account/sub-account.
 */
export function applyDeleteExpense(state: AppState, expenseId: string): OperationResult {
  const expense = state.expenses.find((e) => e.id === expenseId);
  if (!expense) return { success: false, nextState: state, error: 'Despesa não encontrada.' };

  let workingState = state;
  const reversedIds = new Set<string>();

  // 1. Reverse active sub-account withdrawal linked to this expense (if any)
  for (const mov of workingState.subAccountMovements || []) {
    if (mov.relatedExpenseId === expenseId && !mov.reversed && mov.ledgerEntryId) {
      const entry = workingState.ledger.find((e) => e.id === mov.ledgerEntryId);
      if (entry && entry.status === 'confirmed' && entry.type !== 'reversal') {
        const res = applyLedgerReversal(
          workingState,
          mov.ledgerEntryId,
          `Eliminação de despesa (${expense.name})`
        );
        if (!res.success) return res;
        workingState = res.nextState;
        reversedIds.add(mov.ledgerEntryId);
      }
    }
  }

  // 2. Reverse all confirmed monthExecutions ledger entries for this expense
  for (const exec of Object.values(expense.monthExecutions || {})) {
    if (exec.ledgerEntryId && !reversedIds.has(exec.ledgerEntryId)) {
      const entry = workingState.ledger.find((e) => e.id === exec.ledgerEntryId);
      if (entry && entry.status === 'confirmed' && entry.type !== 'reversal') {
        const res = applyLedgerReversal(
          workingState,
          exec.ledgerEntryId,
          `Eliminação de despesa (${expense.name})`
        );
        if (!res.success) return res;
        workingState = res.nextState;
        reversedIds.add(exec.ledgerEntryId);
      }
    }
  }

  // 3. Defensive check: reverse any other confirmed expense entry referencing this expenseId
  const extraEntries = workingState.ledger.filter(
    (e) =>
      e.status === 'confirmed' &&
      e.type === 'expense' &&
      e.relatedEntityType === 'expense' &&
      e.relatedEntityId === expenseId &&
      !reversedIds.has(e.id)
  );
  for (const extra of extraEntries) {
    const res = applyLedgerReversal(
      workingState,
      extra.id,
      `Eliminação de despesa (${expense.name})`
    );
    if (!res.success) return res;
    workingState = res.nextState;
    reversedIds.add(extra.id);
  }

  return {
    success: true,
    nextState: {
      ...workingState,
      expenses: workingState.expenses.filter((exp) => exp.id !== expenseId),
    },
  };
}

/**
 * Delete a Financial Goal safely: if currentAmount > 0, returns the accumulated funds
 * back to personal_cash in the goal's account so no money stays trapped.
 */
export function applyDeleteGoal(state: AppState, goalId: string): OperationResult {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return { success: false, nextState: state, error: 'Meta não encontrada.' };

  let ledger = [...state.ledger];
  const remaining = roundKz(goal.currentAmount);

  if (remaining > 0) {
    const today = getTodayISO();
    const targetAccountId = goal.accountId;
    const targetAccountName = resolveAccountName(state, targetAccountId);
    ledger = [
      {
        id: makeId('led'),
        createdAt: new Date().toISOString(),
        date: today,
        month: state.selectedMonth,
        type: 'goal_withdrawal',
        amountKz: remaining,
        originWallet: 'goals_savings',
        destinationWallet: 'personal_cash',
        originAccountId: targetAccountId,
        originAccountName: targetAccountName,
        destinationAccountId: targetAccountId,
        destinationAccountName: targetAccountName,
        category: goal.category,
        description: `Eliminação de meta (${goal.name}) — Libertação para Conta Livre`,
        relatedEntityType: 'goal',
        relatedEntityId: goal.id,
        status: 'confirmed',
      },
      ...ledger,
    ];
  }

  return {
    success: true,
    nextState: {
      ...state,
      ledger,
      goals: state.goals.filter((g) => g.id !== goalId),
    },
  };
}

// ======================================================
// EMERGENCY FUND CORRECTION & REDEFINITION
// ======================================================

/**
 * Edit / correct an existing Emergency Fund transaction and keep currentBalance + ledger in sync.
 */
export function applyUpdateEmergencyTransaction(
  state: AppState,
  txId: string,
  updates: {
    type: 'deposit' | 'withdrawal';
    amount: number;
    reason: string;
    month?: string;
    accountId?: string;
  }
): OperationResult {
  const tx = state.emergencyFund.transactions.find((t) => t.id === txId);
  if (!tx) return { success: false, nextState: state, error: 'Transacção não encontrada.' };
  if (tx.reversed) {
    return { success: false, nextState: state, error: 'Não é possível editar um movimento já estornado.' };
  }

  const newAmount = roundKz(updates.amount);
  if (newAmount <= 0) {
    return { success: false, nextState: state, error: 'O valor deve ser maior que zero.' };
  }
  const newReason = updates.reason.trim();
  if (!newReason) {
    return { success: false, nextState: state, error: 'Indique o motivo da movimentação.' };
  }

  const prevSigned = tx.type === 'deposit' ? roundKz(tx.amount) : -roundKz(tx.amount);
  const newSigned = updates.type === 'deposit' ? newAmount : -newAmount;
  const baseBalance = roundKz(state.emergencyFund.currentBalance) - prevSigned;
  const nextBalance = baseBalance + newSigned;

  if (nextBalance < 0) {
    return {
      success: false,
      nextState: state,
      error: 'A correcção deixaria o saldo do Fundo de Emergência negativo.',
    };
  }

  let ledger = [...state.ledger];
  const newMonth = updates.month || tx.month;
  const targetAccountId =
    updates.accountId !== undefined ? updates.accountId || undefined : state.emergencyFund.accountId;
  const targetAccountName = resolveAccountName(state, targetAccountId);
  let nextLedgerId = tx.ledgerEntryId;

  if (tx.ledgerEntryId) {
    const existingEntry = ledger.find((e) => e.id === tx.ledgerEntryId);
    if (existingEntry && existingEntry.status === 'confirmed') {
      ledger = appendReversal(
        ledger,
        tx.ledgerEntryId,
        `Correcção de movimento do Fundo de Emergência`,
        getTodayISO(),
        tx.month
      ).ledger;
      nextLedgerId = makeId('led');
      const replacement: LedgerEntry = {
        id: nextLedgerId,
        createdAt: new Date().toISOString(),
        date: getTodayISO(),
        month: newMonth,
        type: updates.type === 'deposit' ? 'emergency_deposit' : 'emergency_withdrawal',
        amountKz: newAmount,
        originWallet: updates.type === 'deposit' ? 'personal_cash' : 'emergency_fund',
        destinationWallet: updates.type === 'deposit' ? 'emergency_fund' : 'personal_cash',
        originAccountId: targetAccountId,
        originAccountName: targetAccountName,
        destinationAccountId: targetAccountId,
        destinationAccountName: targetAccountName,
        category: 'Fundo de Emergência',
        description: `${updates.type === 'deposit' ? 'Depósito' : 'Levantamento'} Fundo de Emergência: ${newReason}`,
        relatedEntityType: 'emergency',
        relatedEntityId: 'emergency-fund',
        status: 'confirmed',
        notes: newReason,
      };
      ledger = [replacement, ...ledger];
    }
  }

  return {
    success: true,
    createdLedgerId: nextLedgerId,
    nextState: {
      ...state,
      ledger,
      emergencyFund: {
        ...state.emergencyFund,
        currentBalance: nextBalance,
        transactions: state.emergencyFund.transactions.map((t) =>
          t.id !== txId
            ? t
            : {
                ...t,
                type: updates.type,
                amount: newAmount,
                reason: newReason,
                month: newMonth,
                ledgerEntryId: nextLedgerId,
              }
        ),
      },
    },
  };
}

/**
 * Delete / reverse an Emergency Fund transaction safely.
 */
export function applyDeleteEmergencyTransaction(state: AppState, txId: string): OperationResult {
  const tx = state.emergencyFund.transactions.find((t) => t.id === txId);
  if (!tx) return { success: false, nextState: state, error: 'Transacção não encontrada.' };

  let nextBalance = roundKz(state.emergencyFund.currentBalance);
  if (!tx.reversed) {
    const delta = tx.type === 'deposit' ? -roundKz(tx.amount) : roundKz(tx.amount);
    if (nextBalance + delta < 0) {
      return {
        success: false,
        nextState: state,
        error: 'Não é possível eliminar este depósito porque parte do saldo já foi levantada.',
      };
    }
    nextBalance = Math.max(0, nextBalance + delta);
  }

  let ledger = [...state.ledger];
  if (!tx.reversed && tx.ledgerEntryId) {
    const existingEntry = ledger.find((e) => e.id === tx.ledgerEntryId);
    if (existingEntry && existingEntry.status === 'confirmed') {
      ledger = appendReversal(
        ledger,
        tx.ledgerEntryId,
        `Eliminação de movimento do Fundo de Emergência (${tx.reason})`,
        getTodayISO(),
        tx.month
      ).ledger;
    }
  }

  return {
    success: true,
    nextState: {
      ...state,
      ledger,
      emergencyFund: {
        ...state.emergencyFund,
        currentBalance: nextBalance,
        transactions: state.emergencyFund.transactions.filter((t) => t.id !== txId),
      },
    },
  };
}

/**
 * Redefine Emergency Fund parameters AND optionally adjust currentBalance directly
 * while recording an audited adjustment entry so banks & reserves stay synchronized.
 */
export function applyRedefineEmergencyFund(
  state: AppState,
  params: {
    currentBalance?: number;
    targetMonths?: number;
    customTargetAmount?: number;
    clearCustomTarget?: boolean;
    monthlyContribution?: number;
    startMonth?: string;
    accountId?: string;
  }
): OperationResult {
  const ef = state.emergencyFund;
  const nextAccountId =
    params.accountId !== undefined ? params.accountId || undefined : ef.accountId;
  const nextAccountName = resolveAccountName(state, nextAccountId);

  let nextBalance = roundKz(ef.currentBalance);
  let ledger = [...state.ledger];
  let transactions = [...ef.transactions];

  if (params.currentBalance !== undefined) {
    const targetBal = Math.max(0, roundKz(params.currentBalance));
    const delta = targetBal - nextBalance;
    if (delta !== 0) {
      const absDelta = Math.abs(delta);
      const today = getTodayISO();
      const month = state.selectedMonth;
      const ledgerId = makeId('led');
      const isIncrease = delta > 0;
      const entry: LedgerEntry = {
        id: ledgerId,
        createdAt: new Date().toISOString(),
        date: today,
        month,
        type: 'emergency_adjustment',
        amountKz: absDelta,
        originWallet: isIncrease ? 'external' : 'emergency_fund',
        destinationWallet: isIncrease ? 'emergency_fund' : 'external',
        originAccountId: isIncrease ? undefined : nextAccountId,
        originAccountName: isIncrease ? undefined : nextAccountName,
        destinationAccountId: isIncrease ? nextAccountId : undefined,
        destinationAccountName: isIncrease ? nextAccountName : undefined,
        category: 'Fundo de Emergência',
        description: `Redefinição directa de saldo do Fundo de Emergência (${nextBalance} Kz → ${targetBal} Kz)`,
        relatedEntityType: 'emergency',
        relatedEntityId: 'emergency-fund',
        status: 'confirmed',
      };
      ledger = [entry, ...ledger];
      transactions = [
        {
          id: makeId('ef-tx'),
          date: new Date().toISOString(),
          month,
          type: isIncrease ? 'deposit' : 'withdrawal',
          amount: absDelta,
          reason: `Redefinição directa de saldo (${nextBalance} → ${targetBal} Kz)`,
          ledgerEntryId: ledgerId,
        },
        ...transactions,
      ];
      nextBalance = targetBal;
    }
  }

  return {
    success: true,
    nextState: {
      ...state,
      ledger,
      emergencyFund: {
        ...ef,
        currentBalance: nextBalance,
        targetMonths:
          params.targetMonths !== undefined ? Math.max(1, params.targetMonths) : ef.targetMonths,
        customTargetAmount: params.clearCustomTarget
          ? undefined
          : params.customTargetAmount !== undefined
          ? Math.max(0, roundKz(params.customTargetAmount))
          : ef.customTargetAmount,
        monthlyContribution:
          params.monthlyContribution !== undefined
            ? Math.max(0, roundKz(params.monthlyContribution))
            : ef.monthlyContribution,
        startMonth: params.startMonth !== undefined ? params.startMonth : ef.startMonth,
        accountId: nextAccountId,
        transactions,
      },
    },
  };
}

/**
 * Helper to compute real cash balance before loans across all months up to referenceMonth
 */
export function computeRealizedCashSummary(state: AppState): {
  realizedCashBeforeLoans: number;
  loansSummary: ReturnType<typeof computeLoansSummary>;
  thirdPartySummary: ReturnType<typeof computeThirdPartySummary>;
} {
  const accountsInitialBalance = (state.accounts || []).reduce(
    (sum, acc) => sum + roundKz(acc.initialBalance),
    0
  );
  const breakdown = simulateTimeline({
    startMonth: state.selectedMonth,
    monthCount: 1,
    initialBalance: state.initialBaselineBalance + accountsInitialBalance,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
    ledger: state.ledger,
  })[0];

  return {
    realizedCashBeforeLoans:
      breakdown?.realizedFinalBalance ?? state.initialBaselineBalance + accountsInitialBalance,
    loansSummary: computeLoansSummary(state.loans),
    thirdPartySummary: computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements),
  };
}
