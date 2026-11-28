/**
 * Types & Domain Models for FocoFinance 2.0
 */

export type ExecutionStatus = 'prevista' | 'realizada' | 'parcial' | 'nao_realizada';

export type WalletType =
  | 'personal_cash'
  | 'sub_accounts'
  | 'emergency_fund'
  | 'goals_savings'
  | 'third_party_custody'
  | 'external';

export type AccountType = 'bank' | 'cash' | 'digital_wallet' | 'vault' | 'other';

export interface AccountLocation {
  id: string;
  name: string; // Ex: Banco BAI, Banco Atlântico, Em Mão, Cofre
  type: AccountType;
  initialBalance: number; // Saldo pessoal de abertura nesta conta (Kz)
  notes?: string;
  createdAt: string;
}

export type IncomeType =
  | 'salary_main'       // Salário principal
  | 'salary_extra'      // Salário extraordinário
  | 'allowance'         // Subsídio
  | 'bonus'             // Bónus
  | 'side_job'          // Trabalho adicional
  | 'other';            // Outros rendimentos

export type ExpenseCategory =
  | 'family'            // Compromissos familiares
  | 'transport'         // Transporte & Táxi
  | 'education'         // Educação & Estudos
  | 'food'              // Alimentação
  | 'personal'          // Despesas pessoais & Higiene
  | 'communication'     // Saldo & Internet
  | 'housing'           // Habitação & Contas
  | 'debt'              // Pagamento de dívidas
  | 'investments'       // Investimentos & Projectos
  | 'leisure'           // Lazer & Passeios
  | 'health'            // Saúde
  | 'other';            // Outras despesas

export type ExpenseRecurrence = 'fixa' | 'variavel';
export type ExpenseType = ExpenseRecurrence;

export type Priority = 'essential' | 'high' | 'medium' | 'low';

export type GoalCategory =
  | 'documents'         // Passaporte e documentação
  | 'education'         // Formação e cursos
  | 'housing'           // Casa própria / Sair de casa / Reforma
  | 'family'            // Apoio familiar e legado
  | 'career'            // Ferramentas de trabalho e projetos
  | 'vehicle'           // Condução e transportes
  | 'purchase'          // Compras e equipamentos
  | 'other';

export type GoalStatus = 'not_started' | 'in_progress' | 'completed' | 'withdrawn' | 'paused';

export interface MonthExecutionItem {
  status: ExecutionStatus;
  realizedAmount: number;
  notes?: string;
  ledgerEntryId?: string;
  updatedAt?: string;
}

export interface Income {
  id: string;
  name: string;
  amount: number;
  type: IncomeType;
  frequency: 'monthly' | 'one_time' | 'annual';
  startMonth: string; // YYYY-MM
  endMonth?: string;   // YYYY-MM (optional)
  isRecurring: boolean;
  accountId?: string; // Conta/Banco onde normalmente entra
  notes?: string;
  active: boolean;
  monthExecutions?: Record<string, MonthExecutionItem>;
}

export interface Expense {
  id: string;
  name: string;
  category: ExpenseCategory;
  recurrence: ExpenseRecurrence; // 'fixa' ou 'variavel'
  amount: number; // Valor previsto (Kz inteiro)
  startMonth: string; // YYYY-MM
  endMonth?: string;   // YYYY-MM (optional para fixa)
  paymentDay?: number; // 1 - 31
  priority: Priority;
  isPaused: boolean;
  accountId?: string; // Conta/Banco de onde normalmente sai
  subAccountId?: string; // Se o gasto foi pago directamente a partir de uma subconta pessoal
  subAccountName?: string;
  notes?: string;
  monthExecutions?: Record<string, MonthExecutionItem>;
}

export type GoalWithdrawalDestinationType =
  | 'personal_cash'
  | 'goal'
  | 'sub_account'
  | 'emergency'
  | 'external';

export interface GoalMovement {
  id: string;
  date: string;
  month: string;
  type: 'deposit' | 'withdrawal';
  amount: number;
  notes?: string;
  ledgerEntryId?: string;
  reversed?: boolean;
  destinationType?: GoalWithdrawalDestinationType;
  destinationName?: string;
}

export interface FinancialGoal {
  id: string;
  name: string;
  description?: string;
  category: GoalCategory;
  targetAmount: number;
  currentAmount: number; // Já acumulado actualmente na meta
  withdrawnAmount?: number; // Total já levantado após a meta ter sido alcançada
  achievedAt?: string; // YYYY-MM-DD em que atingiu o valor alvo
  withdrawnAt?: string; // YYYY-MM-DD em que foi levantada / encerrada
  priority: Priority;
  desiredCompletionDate?: string; // YYYY-MM
  startMonth: string; // YYYY-MM
  monthlyContribution: number;
  frequency: 'monthly';
  status: GoalStatus;
  accountId?: string; // Conta/Banco onde a reserva/aporte da meta é guardado
  notes?: string;
  monthExecutions?: Record<string, MonthExecutionItem>;
  movements?: GoalMovement[];
}

export interface GoalsPortfolioSummary {
  totalPlannedTarget: number; // Total Previsto das Metas (ativas + alcançadas não levantadas)
  totalAccumulated: number; // Saldo Acumulado nas Metas
  overallProgressPercent: number; // Percentual real do que está em jogo
  activeCount: number;
  inProgressCount: number;
  notStartedCount: number;
  completedCount: number; // Alcançadas (ainda com saldo ou pendentes de levantamento total)
  withdrawnCount: number; // Levantadas / Encerradas (histórico conquistado)
  totalConqueredValue: number;
  totalWithdrawnValue: number;
}

export interface EmergencyTransaction {
  id: string;
  date: string; // ISO string
  month: string; // YYYY-MM
  type: 'deposit' | 'withdrawal';
  amount: number;
  reason: string;
  ledgerEntryId?: string;
  reversed?: boolean;
}

export interface EssentialCriteria {
  priorities: Priority[];
  categories: ExpenseCategory[];
  includeFixed: boolean;
}

export interface EmergencyFund {
  targetMonths: number;
  customTargetAmount?: number;
  currentBalance: number;
  monthlyContribution: number;
  startMonth: string; // YYYY-MM
  accountId?: string; // Conta/Banco associada ao fundo de emergência
  transactions: EmergencyTransaction[];
  monthExecutions?: Record<string, MonthExecutionItem>;
}

export type DebtCategory = 'personal' | 'to_third_party' | 'from_third_party';

export interface DebtPaymentRecord {
  id: string;
  date: string;
  month: string;
  amount: number;
  notes?: string;
  ledgerEntryId?: string;
  reversed?: boolean;
}

export interface Debt {
  id: string;
  name: string;
  creditor: string;
  debtCategory?: DebtCategory;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  startMonth: string; // YYYY-MM
  dueDate?: string; // YYYY-MM-DD
  interestRate?: number; // % opcional
  monthlyPayment: number;
  paymentPercentage?: number;
  status: 'active' | 'settled' | 'paused';
  accountId?: string; // Conta/Banco de saída padrão
  linkedLoanId?: string;
  notes?: string;
  monthExecutions?: Record<string, MonthExecutionItem>;
  paymentHistory?: DebtPaymentRecord[];
}

export interface UnspentAllocation {
  id: string;
  fromMonth: string; // YYYY-MM
  amount: number;
  targetType: 'goal' | 'emergency' | 'debt' | 'future_expense' | 'available_buffer';
  targetId?: string;
  targetName: string;
  accountId?: string;
  date: string; // ISO string
  notes?: string;
  ledgerEntryId?: string;
  reversed?: boolean;
}

export interface UnspentOriginItem {
  sourceType: 'expense' | 'goal' | 'debt' | 'emergency';
  id: string;
  name: string;
  plannedAmount: number;
  realizedAmount: number;
  unspentAmount: number;
  status: ExecutionStatus;
}

// ==========================================
// FocoFinance 2.0 New Financial Modules
// ==========================================

export interface ThirdPartyPerson {
  id: string;
  name: string;
  contact?: string;
  notes?: string;
  createdAt: string;
}

export type ThirdPartyMovementType =
  | 'receipt'            // Recebimento / Entrada para guarda
  | 'withdrawal'         // Levantamento pelo dono
  | 'return'             // Devolução ao dono
  | 'authorized_use'     // Uso temporário autorizado (ex: empréstimo financiado por terceiros)
  | 'authorized_return'; // Reposição de uso autorizado

export interface ThirdPartyMovement {
  id: string;
  personId: string;
  personName: string;
  type: ThirdPartyMovementType;
  amount: number;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  responsibleName: string;
  reason: string;
  accountId?: string;
  accountName?: string;
  authorizationNote?: string;
  relatedLoanId?: string;
  ledgerEntryId?: string;
  reversed?: boolean;
  createdAt: string;
}

export interface SubAccount {
  id: string;
  name: string; // Ex: Passeio, Formação, Compras, Outros objetivos
  category?: ExpenseCategory;
  accountId?: string; // Conta/Banco padrão associada
  balance: number;
  notes?: string;
  createdAt: string;
}

export interface SubAccountMovement {
  id: string;
  subAccountId: string;
  subAccountName: string;
  type: 'deposit' | 'withdrawal';
  amount: number;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  accountId?: string;
  accountName?: string;
  expenseCategory?: ExpenseCategory;
  reason: string;
  notes?: string;
  relatedExpenseId?: string;
  ledgerEntryId?: string;
  reversed?: boolean;
  createdAt: string;
}

export type LoanDirection = 'granted' | 'received';
export type LoanFundingSource = 'personal' | 'third_party';
export type LoanCounterpartyType = 'external' | 'internal';
export type LoanStatus = 'active' | 'settled' | 'overdue' | 'reversed';

export interface LoanPayment {
  id: string;
  loanId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  sourceAccountId?: string;
  sourceAccountName?: string;
  destinationAccountId?: string;
  destinationAccountName?: string;
  notes?: string;
  ledgerEntryId?: string;
  reversed?: boolean;
  createdAt: string;
}

export interface Loan {
  id: string;
  direction: LoanDirection;
  partyName: string; // Mutuário (se concedido) ou Credor (se recebido)
  counterpartyType?: LoanCounterpartyType; // 'external' (padrão) | 'internal' (pessoa registada)
  counterpartyPersonId?: string; // ID da pessoa interna (se counterpartyType === 'internal')
  originAccountId?: string; // Banco/Conta de onde o dinheiro sai
  originAccountName?: string;
  destinationAccountId?: string; // Banco/Conta interna onde o dinheiro entra
  destinationAccountName?: string;
  externalAccountInfo?: string; // Banco/IBAN externo opcional
  fundingSource: LoanFundingSource; // 'personal' | 'third_party' (para concedidos)
  fundingPersonId?: string; // ID da pessoa dona do dinheiro (se third_party)
  fundingPersonName?: string;
  authorizationNote?: string;
  principalAmount: number;
  interestRate?: number; // % opcional
  totalDueAmount: number; // principal + juros
  paidOrRecoveredAmount: number;
  loanDate: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  dueDate?: string; // YYYY-MM-DD
  status: LoanStatus;
  notes?: string;
  payments: LoanPayment[];
  ledgerEntryId?: string;
  createdAt: string;
}

export type LedgerMovementType =
  | 'income'
  | 'expense'
  | 'goal_deposit'
  | 'goal_withdrawal'
  | 'emergency_deposit'
  | 'emergency_withdrawal'
  | 'emergency_adjustment'
  | 'sub_account_deposit'
  | 'sub_account_withdrawal'
  | 'debt_payment'
  | 'unspent_allocation'
  | 'third_party_receipt'
  | 'third_party_withdrawal'
  | 'third_party_return'
  | 'third_party_authorized_use'
  | 'third_party_authorized_return'
  | 'loan_granted'
  | 'loan_granted_repayment'
  | 'loan_received'
  | 'loan_received_repayment'
  | 'wallet_transfer'
  | 'account_transfer'
  | 'reversal';

export type LedgerStatus = 'confirmed' | 'planned' | 'reversed';

export interface LedgerEntry {
  id: string;
  createdAt: string; // ISO timestamp
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  type: LedgerMovementType;
  amountKz: number; // Always positive integer Kz
  originWallet: WalletType;
  destinationWallet: WalletType;
  originAccountId?: string;
  originAccountName?: string;
  destinationAccountId?: string;
  destinationAccountName?: string;
  category: string;
  description: string;
  personId?: string;
  subAccountId?: string;
  relatedEntityType?: 'income' | 'expense' | 'goal' | 'debt' | 'emergency' | 'third_party' | 'loan' | 'unspent' | 'account' | 'sub_account';
  relatedEntityId?: string;
  destinationEntityType?: 'goal' | 'sub_account' | 'emergency';
  destinationEntityId?: string;
  status: LedgerStatus;
  reversedEntryId?: string; // If this entry IS a reversal, points to original
  reversedByEntryId?: string; // If this entry WAS reversed, points to reversal entry
  reversalReason?: string;
  notes?: string;
}

export interface SecuritySettings {
  pinEnabled: boolean;
  pinHash?: string;
  pinSalt?: string;
  autoLockOnStart: boolean;
}

export interface MigrationReport {
  migratedFromVersion: number;
  snapshotKey?: string;
  migratedAt: string;
  warnings: string[];
  fixedInconsistencies: string[];
  preservedCounts: {
    incomes: number;
    expenses: number;
    goals: number;
    debts: number;
  };
}

export interface MonthlyBreakdown {
  month: string; // YYYY-MM
  initialBalance: number;
  initialRealizedBalance: number;

  // Incomes
  incomes: Array<{
    item: Income;
    plannedAmount: number;
    realizedAmount: number;
    amount: number; // Planned/active amount for display compatibility
    status: ExecutionStatus;
  }>;
  totalIncome: number; // Planned + active incomes
  totalRealizedIncome: number; // Strictly confirmed/partial received

  // Expenses
  expenses: Array<{
    item: Expense;
    plannedAmount: number;
    realizedAmount: number;
    status: ExecutionStatus;
    unspentAmount: number;
  }>;
  totalPlannedExpenses: number;
  totalRealizedExpenses: number;
  totalFixedExpenses: number;
  totalVariableExpenses: number;
  totalFamilyExpenses: number;
  totalPersonalExpenses: number;

  // Goals
  goalsContributions: Array<{
    goal: FinancialGoal;
    plannedContribution: number;
    realizedContribution: number;
    status: ExecutionStatus;
    unspentAmount: number;
    accumulatedAfter: number;
    isCompletedThisMonth: boolean;
  }>;
  totalPlannedGoalsContribution: number;
  totalRealizedGoalsContribution: number;

  // Debts
  debtsPayments: Array<{
    debt: Debt;
    plannedPayment: number;
    realizedPayment: number;
    status: ExecutionStatus;
    unspentAmount: number;
    remainingAfter: number;
    isSettledThisMonth: boolean;
  }>;
  totalPlannedDebtPayments: number;
  totalRealizedDebtPayments: number;

  // Emergency Fund
  emergencyFundPlannedContribution: number;
  emergencyFundContribution: number; // Realized or projected transfer
  emergencyFundRealizedContribution: number;
  emergencyFundRealizedWithdrawal: number;
  emergencyFundStatus: ExecutionStatus;
  emergencyFundBalanceAfter: number;

  // Unspent Balances (Saldo Não Realizado)
  unspentOrigins: UnspentOriginItem[];
  unspentFromExpenses: number;
  unspentFromGoals: number;
  unspentFromDebts: number;
  totalMonthUnspentGenerated: number;
  totalAllocationsFromUnspent: number;
  totalCashReducingAllocations: number;
  netMonthUnspentAvailable: number;

  // Personal Cash & Projections
  totalPlannedOutflows: number;
  totalRealizedOutflows: number; // Actual expenses + debts + transfers to goals/EF
  totalRealizedConsumption: number; // Actual expenses + debt payments (excludes internal transfers to EF/Goals)
  netCashFlow: number; // Projected net cash flow
  realizedNetCashFlow: number; // Strictly realized inflows - realized outflows
  finalBalance: number; // Projected final balance
  realizedFinalBalance: number; // Strictly realized cash balance
  availablePersonalMoney: number; // Realized balance minus remaining planned obligations

  // Ratios
  committedPercentage: number;
  savingsRate: number;

  // Status flags
  isDeficit: boolean;
  isRealizedDeficit: boolean;
  goalsStarted: FinancialGoal[];
  goalsCompleted: FinancialGoal[];
}

export interface ThirdPartyPersonSummary {
  person: ThirdPartyPerson;
  totalReceived: number;
  totalWithdrawn: number;
  totalReturned: number;
  custodyBalance: number; // Total guardado / responsabilidade
  authorizedInUse: number; // Em uso autorizado (ex: empréstimo a terceiros)
  availableForReturn: number; // Disponível imediatamente para devolver
}

export interface ThirdPartyGlobalSummary {
  people: ThirdPartyPersonSummary[];
  totalThirdPartyCustody: number;
  totalThirdPartyInAuthorizedUse: number;
  totalThirdPartyAvailableToReturn: number;
}

export interface LoansGlobalSummary {
  grantedActiveCount: number;
  grantedOverdueCount: number;
  totalGrantedPrincipal: number;
  totalGrantedDue: number;
  totalGrantedRecovered: number;
  totalGrantedReceivable: number;
  personalGrantedReceivable: number;
  thirdPartyFundedReceivable: number;

  receivedActiveCount: number;
  receivedOverdueCount: number;
  totalReceivedPrincipal: number;
  totalReceivedDue: number;
  totalReceivedPaid: number;
  totalReceivedOwed: number;

  // Cash delta on personal cash from all confirmed loans & repayments
  netPersonalCashImpact: number;
}

export interface ExecutivePatrimonySummary {
  // 1. Finanças Pessoais
  personalCashAvailable: number; // Caixa pessoal real (após movimentos realizados + empréstimos pessoais)
  subAccountsTotal: number; // Total guardado em Subcontas por objectivos
  emergencyFundBalance: number;
  goalsAccumulatedTotal: number;
  personalLoansReceivable: number;
  personalLiquidAssets: number; // Caixa pessoal + Subcontas + Fundo de Emergência + Metas
  personalGrossWealth: number; // Liquidez + Empréstimos pessoais a receber
  personalDebtsTotal: number; // Dívidas próprias
  receivedLoansOwedTotal: number; // Empréstimos recebidos a pagar
  personalLiabilitiesTotal: number;
  personalNetWorth: number; // Património líquido pessoal

  // 2. Dinheiro de Terceiros (Completamente Separado!)
  thirdPartyCustodyTotal: number;
  thirdPartyInAuthorizedUse: number;
  thirdPartyAvailableToReturn: number;

  // 3. Dinheiro Físico/Bancário Total Sob Gestão
  physicalCashUnderManagement: number; // personalCashAvailable + subAccountsTotal + thirdPartyAvailableToReturn
}

export interface AccountPersonBreakdown {
  personId: string;
  personName: string;
  balance: number;
}

export interface AccountSubAccountBreakdown {
  subAccountId: string;
  subAccountName: string;
  balance: number;
}

export interface AccountSummary {
  account: AccountLocation;
  personalCashBalance: number;
  personalSubAccountsBalance: number; // Saldo das subcontas por objectivos nesta conta
  subAccountsBreakdown: AccountSubAccountBreakdown[];
  personalReservesBalance: number; // Metas + Fundo de Emergência registados nesta conta
  personalTotalBalance: number;
  thirdPartyBreakdown: AccountPersonBreakdown[];
  thirdPartyTotalBalance: number;
  totalPhysicalBalance: number; // personalTotalBalance + thirdPartyTotalBalance
  movementCount: number;
}

export interface AccountsGlobalSummary {
  accounts: AccountSummary[];
  deletedAccountsSummaries: AccountSummary[];
  unassignedPersonalCash: number;
  unassignedPersonalSubAccounts: number;
  unassignedPersonalReserves: number;
  unassignedThirdPartyTotal: number;
  unassignedThirdPartyBreakdown: AccountPersonBreakdown[];
  totalInAccounts: number;
  totalPersonalInAccounts: number;
  totalThirdPartyInAccounts: number;
}

