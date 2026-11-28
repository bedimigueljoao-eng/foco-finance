/**
 * FinanceContext - Central Reactive State & Audited Operations for FocoFinance 2.0
 */

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AccountLocation,
  AccountsGlobalSummary,
  Debt,
  EmergencyFund,
  EssentialCriteria,
  ExecutionStatus,
  ExecutivePatrimonySummary,
  Expense,
  ExpenseCategory,
  FinancialGoal,
  GoalWithdrawalDestinationType,
  Income,
  LoanCounterpartyType,
  LoansGlobalSummary,
  MonthlyBreakdown,
  SubAccount,
  ThirdPartyGlobalSummary,
  ThirdPartyMovementType,
  ThirdPartyPerson,
  UnspentAllocation,
} from '../types/finance';
import {
  calculateEssentialExpenses,
  calculateMonthlyBreakdown,
  computeAccountsSummary,
  computeExecutivePatrimonySummary,
  computeLoansSummary,
  computeThirdPartySummary,
  simulateTimeline,
} from '../utils/calculations';
import {
  applyAccountTransfer,
  applyCreateLoan,
  applyDebtExecution,
  applyDebtManualPayment,
  applyDeleteEmergencyTransaction,
  applyDeleteExpense,
  applyDeleteGoal,
  applyDeleteLoan,
  applyDeleteSubAccount,
  applyDeleteThirdPartyPerson,
  applyEmergencyExecution,
  applyEmergencyManualTransaction,
  applyExpenseExecution,
  applyGoalExecution,
  applyGoalManualMovement,
  applyIncomeExecution,
  applyLedgerReversal,
  applyLoanRepayment,
  applyPurgeSubAccountHistory,
  applyRedefineEmergencyFund,
  applySubAccountDeposit,
  applySubAccountWithdrawal,
  applyThirdPartyMovement,
  applyUnspentAllocation,
  applyUpdateEmergencyTransaction,
} from '../utils/ledgerOperations';
import {
  AppState,
  AppTheme,
  AutoBackupSnapshot,
  AutoBackupSummary,
  createAutoBackupSnapshot,
  deleteAutoBackupSnapshot,
  exportRawBackupJson,
  exportStateToFile,
  ExportResult,
  getAutoBackupEnabled,
  INITIAL_DEFAULT_STATE,
  listAutoBackups,
  loadAppState,
  loadAppStateFromIDB,
  parseAndValidateBackup,
  saveAppState,
  setAutoBackupEnabled as persistAutoBackupEnabled,
} from '../services/storage';
import { generateSalt, hashPin, isValidPinFormat, verifyPin } from '../services/security';
import { getTodayISO, roundKz } from '../utils/formatters';

export interface AlertItem {
  id: string;
  type: 'error' | 'warning' | 'info';
  title: string;
  message: string;
  month?: string;
}

interface ActionFeedback {
  success: boolean;
  error?: string;
}

interface FinanceContextType {
  state: AppState;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  setInitialBaselineBalance: (balance: number) => void;
  theme: AppTheme;
  toggleTheme: () => void;
  setEssentialCriteria: (criteria: EssentialCriteria) => void;
  dismissMigrationReport: () => void;

  // PIN Lock & Offline Security
  isLocked: boolean;
  enablePin: (pin: string) => Promise<ActionFeedback>;
  disablePin: () => void;
  lockApp: () => void;
  unlockApp: (pin: string) => Promise<boolean>;

  // Accounts & Banks (Contas / Locais)
  addAccount: (account: Omit<AccountLocation, 'id' | 'createdAt'>) => void;
  updateAccount: (id: string, updates: Partial<AccountLocation>) => void;
  deleteAccount: (id: string) => void;
  transferBetweenAccounts: (params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    date: string;
    notes?: string;
  }) => ActionFeedback;
  accountsSummary: AccountsGlobalSummary;

  // Incomes
  addIncome: (income: Omit<Income, 'id'>, options?: { alreadyReceived?: boolean }) => void;
  updateIncome: (
    id: string,
    updates: Partial<Income>,
    options?: { execStatus?: ExecutionStatus; realizedAmount?: number }
  ) => void;
  deleteIncome: (id: string) => void;
  setIncomeExecution: (
    incomeId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => void;

  // Expenses
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, updates: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  togglePauseExpense: (id: string) => void;
  setExpenseExecution: (
    expenseId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => void;

  // Goals
  addGoal: (goal: Omit<FinancialGoal, 'id'>) => void;
  updateGoal: (id: string, updates: Partial<FinancialGoal>) => void;
  deleteGoal: (id: string) => { success: boolean; message?: string };
  adjustGoalAccumulated: (
    id: string,
    deltaAmount: number,
    notes?: string,
    accountId?: string,
    options?: {
      destinationType?: GoalWithdrawalDestinationType;
      destinationEntityId?: string;
    }
  ) => ActionFeedback;
  setGoalExecution: (
    goalId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => void;

  // Emergency Fund
  updateEmergencyFundConfig: (config: Partial<Omit<EmergencyFund, 'transactions'>>) => void;
  addEmergencyTransaction: (
    type: 'deposit' | 'withdrawal',
    amount: number,
    reason: string,
    accountId?: string
  ) => ActionFeedback;
  updateEmergencyTransaction: (
    txId: string,
    updates: {
      type: 'deposit' | 'withdrawal';
      amount: number;
      reason: string;
      month?: string;
      accountId?: string;
    }
  ) => ActionFeedback;
  deleteEmergencyTransaction: (txId: string) => ActionFeedback;
  redefineEmergencyFund: (params: {
    currentBalance?: number;
    targetMonths?: number;
    customTargetAmount?: number;
    clearCustomTarget?: boolean;
    monthlyContribution?: number;
    startMonth?: string;
    accountId?: string;
  }) => ActionFeedback;
  setEmergencyExecution: (
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => void;

  // Debts
  addDebt: (debt: Omit<Debt, 'id' | 'paidAmount' | 'remainingAmount'>) => void;
  updateDebt: (id: string, updates: Partial<Debt>) => void;
  deleteDebt: (id: string) => void;
  recordDebtPayment: (
    debtId: string,
    amount: number,
    notes?: string,
    accountId?: string
  ) => ActionFeedback;
  setDebtExecution: (
    debtId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => void;

  // Unspent Allocations
  allocateUnspentFunds: (
    allocation: Omit<UnspentAllocation, 'id' | 'date' | 'ledgerEntryId'>
  ) => ActionFeedback;

  // Subaccounts (Subcontas por Objectivos)
  addSubAccount: (sub: Omit<SubAccount, 'id' | 'balance' | 'createdAt'>) => void;
  updateSubAccount: (
    id: string,
    updates: Partial<Pick<SubAccount, 'name' | 'category' | 'accountId' | 'notes'>>
  ) => void;
  deleteSubAccount: (id: string) => ActionFeedback;
  purgeOrphanedSubAccount: (subAccountId: string) => ActionFeedback;
  depositToSubAccount: (params: {
    subAccountId: string;
    amount: number;
    date: string;
    accountId?: string;
    reason: string;
    notes?: string;
  }) => ActionFeedback;
  withdrawFromSubAccount: (params: {
    subAccountId: string;
    amount: number;
    date: string;
    accountId?: string;
    expenseCategory?: ExpenseCategory;
    reason: string;
    notes?: string;
  }) => ActionFeedback;

  // Third-Party Custody (Dinheiro de Terceiros)
  addThirdPartyPerson: (person: Omit<ThirdPartyPerson, 'id' | 'createdAt'>) => void;
  updateThirdPartyPerson: (id: string, updates: Partial<ThirdPartyPerson>) => void;
  deleteThirdPartyPerson: (personId: string) => ActionFeedback;
  recordThirdPartyMovement: (params: {
    personId: string;
    type: ThirdPartyMovementType;
    amount: number;
    date: string;
    responsibleName: string;
    reason: string;
    accountId?: string;
    authorizationNote?: string;
  }) => ActionFeedback;

  // Loans (Empréstimos Concedidos & Recebidos)
  createLoan: (params: {
    direction: 'granted' | 'received';
    partyName: string;
    counterpartyType?: LoanCounterpartyType;
    counterpartyPersonId?: string;
    originAccountId?: string;
    destinationAccountId?: string;
    externalAccountInfo?: string;
    fundingSource: 'personal' | 'third_party';
    fundingPersonId?: string;
    authorizationNote?: string;
    principalAmount: number;
    interestRate?: number;
    loanDate: string;
    dueDate?: string;
    notes?: string;
  }) => ActionFeedback;
  recordLoanPayment: (
    loanId: string,
    amount: number,
    date: string,
    notes?: string,
    accountOptions?: { sourceAccountId?: string; destinationAccountId?: string }
  ) => ActionFeedback;
  deleteLoan: (loanId: string) => ActionFeedback;

  // Ledger Reversal (Estorno)
  reverseLedgerEntry: (entryId: string, reason: string) => ActionFeedback;

  // Backup, Auto-Backup & Reset
  autoBackups: AutoBackupSnapshot[];
  autoBackupEnabled: boolean;
  toggleAutoBackupEnabled: (enabled: boolean) => void;
  createManualAutoBackup: () => Promise<AutoBackupSnapshot | null>;
  restoreAutoBackup: (snapshotId: string) => {
    success: boolean;
    summary?: AutoBackupSummary;
    error?: string;
  };
  deleteAutoBackup: (snapshotId: string) => Promise<void>;
  exportAutoBackup: (snapshotId: string) => Promise<ExportResult | null>;
  exportBackup: () => Promise<ExportResult>;
  importBackup: (jsonContent: string) => {
    success: boolean;
    summary?: AutoBackupSummary;
    exportedAt?: string;
    error?: string;
  };
  resetToDefaults: () => void;

  // Computed & Projections
  currentMonthBreakdown: MonthlyBreakdown;
  simulatedYear: MonthlyBreakdown[];
  getSimulation: (monthCount: number, startMonth?: string) => MonthlyBreakdown[];
  thirdPartySummary: ThirdPartyGlobalSummary;
  loansSummary: LoansGlobalSummary;
  executiveSummary: ExecutivePatrimonySummary;
  alerts: AlertItem[];
  essentialExpenses: number;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const initial = loadAppState();
    return Boolean(initial.security?.pinEnabled && initial.security?.pinHash);
  });

  const [autoBackups, setAutoBackups] = useState<AutoBackupSnapshot[]>([]);
  const [autoBackupEnabled, setAutoBackupEnabledState] = useState<boolean>(() =>
    getAutoBackupEnabled()
  );

  // Hydrate from IndexedDB if LocalStorage was empty or older
  useEffect(() => {
    let mounted = true;
    void loadAppStateFromIDB().then((idbState) => {
      if (!mounted || !idbState) return;
      // Only hydrate from IDB if localStorage has no v3 record yet
      if (typeof localStorage !== 'undefined' && !localStorage.getItem('focofinance_state_v3')) {
        setState(idbState);
        if (idbState.security?.pinEnabled && idbState.security?.pinHash) {
          setIsLocked(true);
        }
      }
    });

    void listAutoBackups().then((list) => {
      if (mounted) setAutoBackups(list);
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Persist to both LocalStorage and IndexedDB whenever state updates
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Automatic rolling local backup (debounced 3s after state edits)
  useEffect(() => {
    if (!autoBackupEnabled) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void createAutoBackupSnapshot(state, 'auto_periodic').then((res) => {
        if (!cancelled) {
          setAutoBackups(res.snapshots);
        }
      });
    }, 3000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [state, autoBackupEnabled]);

  // Apply theme class to document root
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', state.theme === 'dark');
    }
  }, [state.theme]);

  const setSelectedMonth = (month: string) => {
    setState((prev) => ({ ...prev, selectedMonth: month }));
  };

  const setInitialBaselineBalance = (balance: number) => {
    setState((prev) => ({ ...prev, initialBaselineBalance: Math.max(0, roundKz(balance)) }));
  };

  const toggleTheme = () => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  };

  const setEssentialCriteria = (criteria: EssentialCriteria) => {
    setState((prev) => ({ ...prev, essentialCriteria: criteria }));
  };

  const dismissMigrationReport = () => {
    setState((prev) => ({ ...prev, migrationReport: undefined }));
  };

  // --- Security / PIN Lock ---
  const enablePin = async (pin: string): Promise<ActionFeedback> => {
    if (!isValidPinFormat(pin)) {
      return { success: false, error: 'O PIN deve conter entre 4 e 6 dígitos numéricos.' };
    }
    const salt = generateSalt();
    const pinHash = await hashPin(pin, salt);
    setState((prev) => ({
      ...prev,
      security: {
        pinEnabled: true,
        pinHash,
        pinSalt: salt,
        autoLockOnStart: true,
      },
    }));
    return { success: true };
  };

  const disablePin = () => {
    setState((prev) => ({
      ...prev,
      security: {
        pinEnabled: false,
        autoLockOnStart: true,
      },
    }));
    setIsLocked(false);
  };

  const lockApp = () => {
    if (state.security?.pinEnabled && state.security?.pinHash) {
      setIsLocked(true);
    }
  };

  const unlockApp = async (pin: string): Promise<boolean> => {
    const ok = await verifyPin(pin, state.security?.pinHash, state.security?.pinSalt);
    if (ok) {
      setIsLocked(false);
    }
    return ok;
  };

  // --- Accounts & Banks ---
  const addAccount = (account: Omit<AccountLocation, 'id' | 'createdAt'>) => {
    const newAccount: AccountLocation = {
      ...account,
      name: account.name.trim(),
      initialBalance: Math.max(0, roundKz(account.initialBalance)),
      id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      accounts: [...(prev.accounts || []), newAccount],
    }));
  };

  const updateAccount = (id: string, updates: Partial<AccountLocation>) => {
    setState((prev) => ({
      ...prev,
      accounts: (prev.accounts || []).map((acc) =>
        acc.id === id
          ? {
              ...acc,
              ...updates,
              name: updates.name !== undefined ? updates.name.trim() : acc.name,
              initialBalance:
                updates.initialBalance !== undefined
                  ? Math.max(0, roundKz(updates.initialBalance))
                  : acc.initialBalance,
            }
          : acc
      ),
    }));
  };

  const deleteAccount = (id: string) => {
    setState((prev) => ({
      ...prev,
      accounts: (prev.accounts || []).filter((acc) => acc.id !== id),
      incomes: prev.incomes.map((i) => (i.accountId === id ? { ...i, accountId: undefined } : i)),
      expenses: prev.expenses.map((e) => (e.accountId === id ? { ...e, accountId: undefined } : e)),
      goals: prev.goals.map((g) => (g.accountId === id ? { ...g, accountId: undefined } : g)),
      debts: prev.debts.map((d) => (d.accountId === id ? { ...d, accountId: undefined } : d)),
      subAccounts: (prev.subAccounts || []).map((sa) =>
        sa.accountId === id ? { ...sa, accountId: undefined } : sa
      ),
      emergencyFund:
        prev.emergencyFund.accountId === id
          ? { ...prev.emergencyFund, accountId: undefined }
          : prev.emergencyFund,
    }));
  };

  const transferBetweenAccounts: FinanceContextType['transferBetweenAccounts'] = (params) => {
    const res = applyAccountTransfer(state, params);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  // --- Incomes ---
  const addIncome: FinanceContextType['addIncome'] = (income, options) => {
    const newId = `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setState((prev) => {
      const created: Income = {
        ...income,
        amount: roundKz(income.amount),
        id: newId,
      };
      const withIncome: AppState = {
        ...prev,
        incomes: [...prev.incomes, created],
      };

      if (options?.alreadyReceived) {
        const targetMonth =
          created.frequency === 'one_time'
            ? created.startMonth
            : prev.selectedMonth >= created.startMonth
            ? prev.selectedMonth
            : created.startMonth;
        return applyIncomeExecution(
          withIncome,
          newId,
          targetMonth,
          'realizada',
          created.amount,
          created.accountId
        ).nextState;
      }

      return withIncome;
    });
  };

  const updateIncome: FinanceContextType['updateIncome'] = (id, updates, options) => {
    setState((prev) => {
      const target = prev.incomes.find((i) => i.id === id);
      if (!target) return prev;

      const updatedIncome: Income = {
        ...target,
        ...updates,
        amount: updates.amount !== undefined ? roundKz(updates.amount) : target.amount,
      };

      let nextState: AppState = {
        ...prev,
        incomes: prev.incomes.map((inc) => (inc.id === id ? updatedIncome : inc)),
      };

      const targetMonth = prev.selectedMonth;
      const existingExec = updatedIncome.monthExecutions?.[targetMonth];

      if (options?.execStatus !== undefined) {
        nextState = applyIncomeExecution(
          nextState,
          id,
          targetMonth,
          options.execStatus,
          options.realizedAmount,
          updatedIncome.accountId
        ).nextState;
      } else if (
        existingExec &&
        (existingExec.status === 'realizada' || existingExec.status === 'parcial') &&
        (updates.amount !== undefined || updates.accountId !== undefined)
      ) {
        nextState = applyIncomeExecution(
          nextState,
          id,
          targetMonth,
          existingExec.status,
          existingExec.status === 'parcial' ? existingExec.realizedAmount : updatedIncome.amount,
          updatedIncome.accountId
        ).nextState;
      }

      return nextState;
    });
  };

  const deleteIncome = (id: string) => {
    setState((prev) => {
      const inc = prev.incomes.find((i) => i.id === id);
      let working = prev;
      if (inc?.monthExecutions) {
        for (const exec of Object.values(inc.monthExecutions)) {
          if (exec.ledgerEntryId) {
            const entry = working.ledger.find((e) => e.id === exec.ledgerEntryId);
            if (entry && entry.status === 'confirmed') {
              working = applyLedgerReversal(
                working,
                exec.ledgerEntryId,
                `Eliminação de rendimento (${inc.name})`
              ).nextState;
            }
          }
        }
      }
      return {
        ...working,
        incomes: working.incomes.filter((i) => i.id !== id),
      };
    });
  };

  const setIncomeExecution = (
    incomeId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => {
    setState(
      (prev) =>
        applyIncomeExecution(prev, incomeId, month, status, realizedAmount, accountId).nextState
    );
  };

  // --- Expenses ---
  const addExpense = (expense: Omit<Expense, 'id'>) => {
    const newId = `exp-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      expenses: [...prev.expenses, { ...expense, amount: roundKz(expense.amount), id: newId }],
    }));
  };

  const updateExpense = (id: string, updates: Partial<Expense>) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((exp) =>
        exp.id === id
          ? {
              ...exp,
              ...updates,
              amount: updates.amount !== undefined ? roundKz(updates.amount) : exp.amount,
            }
          : exp
      ),
    }));
  };

  const deleteExpense = (id: string) => {
    setState((prev) => applyDeleteExpense(prev, id).nextState);
  };

  const togglePauseExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((exp) =>
        exp.id === id ? { ...exp, isPaused: !exp.isPaused } : exp
      ),
    }));
  };

  const setExpenseExecution = (
    expenseId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => {
    setState(
      (prev) =>
        applyExpenseExecution(prev, expenseId, month, status, realizedAmount, accountId).nextState
    );
  };

  // --- Goals ---
  const addGoal = (goal: Omit<FinancialGoal, 'id'>) => {
    const newId = `goal-${Date.now()}`;
    const target = roundKz(goal.targetAmount);
    const current = roundKz(goal.currentAmount);
    const reached = target > 0 && current >= target;
    const status =
      goal.status === 'withdrawn'
        ? 'withdrawn'
        : reached || goal.status === 'completed'
        ? 'completed'
        : goal.status;
    setState((prev) => ({
      ...prev,
      goals: [
        ...prev.goals,
        {
          ...goal,
          targetAmount: target,
          currentAmount: current,
          monthlyContribution: roundKz(goal.monthlyContribution),
          status,
          achievedAt: status === 'completed' ? goal.achievedAt || getTodayISO() : goal.achievedAt,
          id: newId,
          movements: [],
        },
      ],
    }));
  };

  const updateGoal = (id: string, updates: Partial<FinancialGoal>) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== id) return g;
        const merged = { ...g, ...updates };
        if (g.status === 'withdrawn' && updates.status !== 'in_progress') {
          merged.status = 'withdrawn';
        } else if (merged.targetAmount > 0 && merged.currentAmount >= merged.targetAmount && merged.status !== 'withdrawn') {
          merged.status = 'completed';
          merged.achievedAt = merged.achievedAt || getTodayISO();
        }
        return merged;
      }),
    }));
  };

  const deleteGoal = (id: string): { success: boolean; message?: string } => {
    const goal = state.goals.find((g) => g.id === id);
    if (!goal) return { success: false, message: 'Meta não encontrada.' };
    setState((prev) => applyDeleteGoal(prev, id).nextState);
    return { success: true };
  };

  const adjustGoalAccumulated = (
    id: string,
    deltaAmount: number,
    notes?: string,
    accountId?: string,
    options?: {
      destinationType?: GoalWithdrawalDestinationType;
      destinationEntityId?: string;
    }
  ): ActionFeedback => {
    const type = deltaAmount >= 0 ? 'deposit' : 'withdrawal';
    const res = applyGoalManualMovement(
      state,
      id,
      type,
      Math.abs(deltaAmount),
      state.selectedMonth,
      notes,
      accountId,
      options
    );
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const setGoalExecution = (
    goalId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => {
    setState(
      (prev) =>
        applyGoalExecution(prev, goalId, month, status, realizedAmount, accountId).nextState
    );
  };

  // --- Emergency Fund ---
  const updateEmergencyFundConfig = (config: Partial<Omit<EmergencyFund, 'transactions'>>) => {
    setState((prev) => ({
      ...prev,
      emergencyFund: {
        ...prev.emergencyFund,
        ...config,
      },
    }));
  };

  const addEmergencyTransaction = (
    type: 'deposit' | 'withdrawal',
    amount: number,
    reason: string,
    accountId?: string
  ): ActionFeedback => {
    const res = applyEmergencyManualTransaction(
      state,
      type,
      amount,
      reason,
      state.selectedMonth,
      accountId
    );
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const updateEmergencyTransaction: FinanceContextType['updateEmergencyTransaction'] = (
    txId,
    updates
  ) => {
    const res = applyUpdateEmergencyTransaction(state, txId, updates);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const deleteEmergencyTransaction: FinanceContextType['deleteEmergencyTransaction'] = (txId) => {
    const res = applyDeleteEmergencyTransaction(state, txId);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const redefineEmergencyFund: FinanceContextType['redefineEmergencyFund'] = (params) => {
    const res = applyRedefineEmergencyFund(state, params);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const setEmergencyExecution = (
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => {
    setState(
      (prev) =>
        applyEmergencyExecution(prev, month, status, realizedAmount, accountId).nextState
    );
  };

  // --- Debts ---
  const addDebt = (debt: Omit<Debt, 'id' | 'paidAmount' | 'remainingAmount'>) => {
    const newId = `debt-${Date.now()}`;
    const total = roundKz(debt.totalAmount);
    setState((prev) => ({
      ...prev,
      debts: [
        ...prev.debts,
        {
          ...debt,
          debtCategory: debt.debtCategory || 'personal',
          totalAmount: total,
          monthlyPayment: roundKz(debt.monthlyPayment),
          id: newId,
          paidAmount: 0,
          remainingAmount: total,
          status: debt.status || 'active',
          paymentHistory: [],
        },
      ],
    }));
  };

  const updateDebt = (id: string, updates: Partial<Debt>) => {
    setState((prev) => ({
      ...prev,
      debts: prev.debts.map((d) => {
        if (d.id !== id) return d;
        const updated = { ...d, ...updates };
        if (updates.totalAmount !== undefined || updates.paidAmount !== undefined) {
          const total = roundKz(updates.totalAmount ?? d.totalAmount);
          const paid = roundKz(updates.paidAmount ?? d.paidAmount);
          updated.totalAmount = total;
          updated.paidAmount = paid;
          updated.remainingAmount = Math.max(0, total - paid);
          if (updated.remainingAmount === 0) {
            updated.status = 'settled';
          }
        }
        return updated;
      }),
    }));
  };

  const deleteDebt = (id: string) => {
    setState((prev) => ({
      ...prev,
      debts: prev.debts.filter((d) => d.id !== id),
    }));
  };

  const recordDebtPayment = (
    debtId: string,
    amount: number,
    notes?: string,
    accountId?: string
  ): ActionFeedback => {
    const res = applyDebtManualPayment(
      state,
      debtId,
      amount,
      state.selectedMonth,
      notes,
      accountId
    );
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const setDebtExecution = (
    debtId: string,
    month: string,
    status: ExecutionStatus,
    realizedAmount?: number,
    accountId?: string
  ) => {
    setState(
      (prev) =>
        applyDebtExecution(prev, debtId, month, status, realizedAmount, accountId).nextState
    );
  };

  // --- Unspent Funds ---
  const allocateUnspentFunds = (
    allocation: Omit<UnspentAllocation, 'id' | 'date' | 'ledgerEntryId'>
  ): ActionFeedback => {
    const res = applyUnspentAllocation(state, allocation);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  // --- Subaccounts (Subcontas por Objectivos) ---
  const addSubAccount: FinanceContextType['addSubAccount'] = (sub) => {
    const newSub: SubAccount = {
      ...sub,
      name: sub.name.trim(),
      balance: 0,
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      subAccounts: [...(prev.subAccounts || []), newSub],
    }));
  };

  const updateSubAccount: FinanceContextType['updateSubAccount'] = (id, updates) => {
    setState((prev) => ({
      ...prev,
      subAccounts: (prev.subAccounts || []).map((sa) =>
        sa.id === id
          ? {
              ...sa,
              ...updates,
              name: updates.name !== undefined ? updates.name.trim() : sa.name,
            }
          : sa
      ),
    }));
  };

  const deleteSubAccount: FinanceContextType['deleteSubAccount'] = (id) => {
    const res = applyDeleteSubAccount(state, id);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const purgeOrphanedSubAccount: FinanceContextType['purgeOrphanedSubAccount'] = (subAccountId) => {
    const res = applyPurgeSubAccountHistory(state, subAccountId);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const depositToSubAccount: FinanceContextType['depositToSubAccount'] = (params) => {
    const res = applySubAccountDeposit(state, params);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const withdrawFromSubAccount: FinanceContextType['withdrawFromSubAccount'] = (params) => {
    const res = applySubAccountWithdrawal(state, params);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  // --- Third-Party Custody ---
  const addThirdPartyPerson = (person: Omit<ThirdPartyPerson, 'id' | 'createdAt'>) => {
    const newPerson: ThirdPartyPerson = {
      ...person,
      id: `tp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      thirdPartyPeople: [newPerson, ...prev.thirdPartyPeople],
    }));
  };

  const updateThirdPartyPerson = (id: string, updates: Partial<ThirdPartyPerson>) => {
    setState((prev) => ({
      ...prev,
      thirdPartyPeople: prev.thirdPartyPeople.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    }));
  };

  const deleteThirdPartyPerson: FinanceContextType['deleteThirdPartyPerson'] = (personId) => {
    const res = applyDeleteThirdPartyPerson(state, personId);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const recordThirdPartyMovement: FinanceContextType['recordThirdPartyMovement'] = (params) => {
    const res = applyThirdPartyMovement(state, params);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  // --- Loans ---
  const createLoan: FinanceContextType['createLoan'] = (params) => {
    const res = applyCreateLoan(state, params);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const recordLoanPayment: FinanceContextType['recordLoanPayment'] = (
    loanId,
    amount,
    date,
    notes,
    accountOptions
  ) => {
    const res = applyLoanRepayment(state, loanId, amount, date, notes, accountOptions);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  const deleteLoan: FinanceContextType['deleteLoan'] = (loanId) => {
    const res = applyDeleteLoan(state, loanId);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  // --- Reversal ---
  const reverseLedgerEntry = (entryId: string, reason: string): ActionFeedback => {
    const res = applyLedgerReversal(state, entryId, reason);
    if (res.success) setState(res.nextState);
    return { success: res.success, error: res.error };
  };

  // --- Backup, Auto-Backup & Restore ---
  const toggleAutoBackupEnabled = (enabled: boolean) => {
    persistAutoBackupEnabled(enabled);
    setAutoBackupEnabledState(enabled);
  };

  const createManualAutoBackup = async (): Promise<AutoBackupSnapshot | null> => {
    const res = await createAutoBackupSnapshot(state, 'manual', { force: true });
    setAutoBackups(res.snapshots);
    return res.snapshot || null;
  };

  const exportBackup = async (): Promise<ExportResult> => {
    return exportStateToFile(state);
  };

  const exportAutoBackup = async (snapshotId: string): Promise<ExportResult | null> => {
    const target = autoBackups.find((s) => s.id === snapshotId);
    if (!target) return null;
    const tag = target.createdAt.replace(/[:.]/g, '-').slice(0, 16);
    return exportRawBackupJson(target.backupJson, tag);
  };

  const importBackup = (
    jsonContent: string
  ): {
    success: boolean;
    summary?: AutoBackupSummary;
    exportedAt?: string;
    error?: string;
  } => {
    const validation = parseAndValidateBackup(jsonContent);
    if (!validation.valid || !validation.state) {
      return { success: false, error: validation.error || 'Backup inválido.' };
    }
    const prevState = state;
    void createAutoBackupSnapshot(prevState, 'pre_restore', { force: true }).then((res) => {
      setAutoBackups(res.snapshots);
    });
    setState(validation.state);
    setIsLocked(false);
    return {
      success: true,
      summary: validation.summary,
      exportedAt: validation.exportedAt,
    };
  };

  const restoreAutoBackup = (
    snapshotId: string
  ): { success: boolean; summary?: AutoBackupSummary; error?: string } => {
    const target = autoBackups.find((s) => s.id === snapshotId);
    if (!target) {
      return { success: false, error: 'Snapshot automático não encontrado.' };
    }
    return importBackup(target.backupJson);
  };

  const deleteAutoBackup = async (snapshotId: string): Promise<void> => {
    const updated = await deleteAutoBackupSnapshot(snapshotId);
    setAutoBackups(updated);
  };

  const resetToDefaults = () => {
    const prevState = state;
    void createAutoBackupSnapshot(prevState, 'pre_reset', { force: true }).then((res) => {
      setAutoBackups(res.snapshots);
    });
    setState(INITIAL_DEFAULT_STATE);
    setIsLocked(false);
  };

  // --- Computed Calculations & Projections ---
  const accountsInitialBalance = useMemo(
    () => (state.accounts || []).reduce((sum, acc) => sum + roundKz(acc.initialBalance), 0),
    [state.accounts]
  );

  const essentialExpenses = useMemo(() => {
    return calculateEssentialExpenses(
      state.expenses,
      state.selectedMonth,
      state.essentialCriteria
    );
  }, [state.expenses, state.selectedMonth, state.essentialCriteria]);

  const getSimulation = (monthCount: number, startMonth?: string): MonthlyBreakdown[] => {
    return simulateTimeline({
      startMonth: startMonth || state.selectedMonth,
      monthCount,
      initialBalance: state.initialBaselineBalance + accountsInitialBalance,
      incomes: state.incomes,
      expenses: state.expenses,
      goals: state.goals,
      emergencyFund: state.emergencyFund,
      debts: state.debts,
      unspentAllocations: state.unspentAllocations || [],
      essentialCriteria: state.essentialCriteria,
      ledger: state.ledger,
    });
  };

  const simulatedYear = useMemo(() => {
    return getSimulation(12, state.selectedMonth);
  }, [
    state.selectedMonth,
    state.initialBaselineBalance,
    accountsInitialBalance,
    state.incomes,
    state.expenses,
    state.goals,
    state.emergencyFund,
    state.debts,
    state.unspentAllocations,
    state.essentialCriteria,
    state.ledger,
  ]);

  const currentMonthBreakdown = useMemo(() => {
    if (simulatedYear.length > 0 && simulatedYear[0].month === state.selectedMonth) {
      return simulatedYear[0];
    }
    const goalsAccumulatedMap = new Map<string, number>();
    for (const g of state.goals) goalsAccumulatedMap.set(g.id, g.currentAmount);
    const debtsRemainingMap = new Map<string, number>();
    for (const d of state.debts) debtsRemainingMap.set(d.id, d.remainingAmount);

    return calculateMonthlyBreakdown({
      month: state.selectedMonth,
      initialBalance: state.initialBaselineBalance + accountsInitialBalance,
      incomes: state.incomes,
      expenses: state.expenses,
      goals: state.goals,
      emergencyFund: state.emergencyFund,
      debts: state.debts,
      unspentAllocations: state.unspentAllocations || [],
      goalsAccumulatedMap,
      debtsRemainingMap,
      emergencyFundBalance: state.emergencyFund.currentBalance,
      essentialCriteria: state.essentialCriteria,
      ledger: state.ledger,
    });
  }, [simulatedYear, state, accountsInitialBalance]);

  const accountsSummary = useMemo(
    () =>
      computeAccountsSummary(
        state.accounts || [],
        state.ledger,
        state.thirdPartyPeople,
        state.initialBaselineBalance,
        state.subAccounts || []
      ),
    [
      state.accounts,
      state.ledger,
      state.thirdPartyPeople,
      state.initialBaselineBalance,
      state.subAccounts,
    ]
  );

  const thirdPartySummary = useMemo(
    () => computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements),
    [state.thirdPartyPeople, state.thirdPartyMovements]
  );

  const loansSummary = useMemo(() => computeLoansSummary(state.loans), [state.loans]);

  const executiveSummary = useMemo(
    () =>
      computeExecutivePatrimonySummary({
        realizedPersonalCashBeforeLoans: currentMonthBreakdown.realizedFinalBalance,
        emergencyFundBalance: state.emergencyFund.currentBalance,
        goals: state.goals,
        debts: state.debts,
        thirdPartySummary,
        loansSummary,
        subAccounts: state.subAccounts || [],
      }),
    [
      currentMonthBreakdown.realizedFinalBalance,
      state.emergencyFund.currentBalance,
      state.goals,
      state.debts,
      thirdPartySummary,
      loansSummary,
      state.subAccounts,
    ]
  );

  // --- Executive Alerts (including overdue Debts & Loans, Realized/Projected deficits) ---
  const alerts = useMemo(() => {
    const list: AlertItem[] = [];
    const today = getTodayISO();

    if (currentMonthBreakdown.isRealizedDeficit) {
      list.push({
        id: 'alert-realized-deficit',
        type: 'error',
        title: 'Saldo Real em Caixa Negativo!',
        message: `As saídas já confirmadas em ${state.selectedMonth} superam o saldo e rendimentos recebidos até ao momento em ${Math.abs(
          currentMonthBreakdown.realizedFinalBalance
        ).toLocaleString('pt-AO')} Kz.`,
        month: state.selectedMonth,
      });
    } else if (currentMonthBreakdown.isDeficit) {
      list.push({
        id: 'alert-deficit-current',
        type: 'warning',
        title: 'Défice Previsto no Orçamento do Mês',
        message: `Considerando todas as despesas e alocações previstas em ${state.selectedMonth}, o orçamento projecta um défice de ${Math.abs(
          currentMonthBreakdown.finalBalance
        ).toLocaleString('pt-AO')} Kz.`,
        month: state.selectedMonth,
      });
    }

    // Overdue debts
    const overdueDebts = state.debts.filter(
      (d) => d.status !== 'settled' && d.remainingAmount > 0 && d.dueDate && d.dueDate < today
    );
    if (overdueDebts.length > 0) {
      list.push({
        id: 'alert-overdue-debts',
        type: 'error',
        title: `${overdueDebts.length} Dívida(s) com Vencimento Expirado`,
        message: `Verifique ${overdueDebts.map((d) => d.name).join(', ')} na secção de Gestão de Dívidas.`,
      });
    }

    // Overdue loans
    const overdueLoans = state.loans.filter(
      (l) =>
        l.status !== 'reversed' &&
        l.totalDueAmount > l.paidOrRecoveredAmount &&
        l.dueDate &&
        l.dueDate < today
    );
    if (overdueLoans.length > 0) {
      list.push({
        id: 'alert-overdue-loans',
        type: 'warning',
        title: `${overdueLoans.length} Empréstimo(s) com Prazo Vencido`,
        message: `Acompanhe os prazos de vencimento na secção de Empréstimos.`,
      });
    }

    if (currentMonthBreakdown.committedPercentage > 0.95 && !currentMonthBreakdown.isDeficit) {
      list.push({
        id: 'alert-commitment-high',
        type: 'warning',
        title: 'Orçamento com Margem Mínima',
        message: `${Math.round(
          currentMonthBreakdown.committedPercentage * 100
        )}% do rendimento previsto está comprometido.`,
        month: state.selectedMonth,
      });
    }

    const futureDeficit = simulatedYear.find((m, idx) => idx > 0 && idx < 6 && m.isDeficit);
    if (futureDeficit) {
      list.push({
        id: `alert-future-deficit-${futureDeficit.month}`,
        type: 'warning',
        title: `Aviso de Défice Projectado em ${futureDeficit.month}`,
        message: `A simulação indica saldo previsto negativo de ${Math.abs(
          futureDeficit.finalBalance
        ).toLocaleString('pt-AO')} Kz em ${futureDeficit.month}.`,
        month: futureDeficit.month,
      });
    }

    return list;
  }, [currentMonthBreakdown, simulatedYear, state.selectedMonth, state.debts, state.loans]);

  return (
    <FinanceContext.Provider
      value={{
        state,
        selectedMonth: state.selectedMonth,
        setSelectedMonth,
        setInitialBaselineBalance,
        theme: state.theme,
        toggleTheme,
        setEssentialCriteria,
        dismissMigrationReport,
        isLocked,
        enablePin,
        disablePin,
        lockApp,
        unlockApp,
        addAccount,
        updateAccount,
        deleteAccount,
        transferBetweenAccounts,
        accountsSummary,
        addIncome,
        updateIncome,
        deleteIncome,
        setIncomeExecution,
        addExpense,
        updateExpense,
        deleteExpense,
        togglePauseExpense,
        setExpenseExecution,
        addGoal,
        updateGoal,
        deleteGoal,
        adjustGoalAccumulated,
        setGoalExecution,
        updateEmergencyFundConfig,
        addEmergencyTransaction,
        updateEmergencyTransaction,
        deleteEmergencyTransaction,
        redefineEmergencyFund,
        setEmergencyExecution,
        addDebt,
        updateDebt,
        deleteDebt,
        recordDebtPayment,
        setDebtExecution,
        allocateUnspentFunds,
        addSubAccount,
        updateSubAccount,
        deleteSubAccount,
        purgeOrphanedSubAccount,
        depositToSubAccount,
        withdrawFromSubAccount,
        addThirdPartyPerson,
        updateThirdPartyPerson,
        deleteThirdPartyPerson,
        recordThirdPartyMovement,
        createLoan,
        recordLoanPayment,
        deleteLoan,
        reverseLedgerEntry,
        autoBackups,
        autoBackupEnabled,
        toggleAutoBackupEnabled,
        createManualAutoBackup,
        restoreAutoBackup,
        deleteAutoBackup,
        exportAutoBackup,
        exportBackup,
        importBackup,
        resetToDefaults,
        currentMonthBreakdown,
        simulatedYear,
        getSimulation,
        thirdPartySummary,
        loansSummary,
        executiveSummary,
        alerts,
        essentialExpenses,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = (): FinanceContextType => {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
};
