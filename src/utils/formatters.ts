/**
 * Currency, Date, Integer Math & Portuguese Label Formatters for FocoFinance 2.0
 */

import {
  AccountType,
  DebtCategory,
  ExpenseCategory,
  ExpenseType,
  GoalCategory,
  GoalStatus,
  IncomeType,
  LedgerMovementType,
  Priority,
  ThirdPartyMovementType,
  WalletType,
} from '../types/finance';

/**
 * Enforces exact integer Kwanza arithmetic (no floating point drift)
 */
export function roundKz(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export function sanitizeKzInput(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

/**
 * Formats a number into Angolan Kwanza standard format: e.g. 350.000 Kz or -26.400 Kz
 */
export function formatKwanza(
  amount: number | null | undefined,
  options?: { showSign?: boolean; showSymbol?: boolean }
): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '0 Kz';
  }

  const { showSign = false, showSymbol = true } = options || {};
  const rounded = roundKz(amount);
  const isNegative = rounded < 0;
  const absVal = Math.abs(rounded);

  const formattedNumber = absVal
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  let prefix = '';
  if (isNegative) {
    prefix = '-';
  } else if (showSign && rounded > 0) {
    prefix = '+';
  }

  const symbol = showSymbol ? ' Kz' : '';
  return `${prefix}${formattedNumber}${symbol}`;
}

export function formatPercent(value: number): string {
  if (isNaN(value) || !Number.isFinite(value)) return '0%';
  return `${Math.round(value * 100)}%`;
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function formatMonthYear(ym: string): string {
  if (!ym || !ym.includes('-')) return ym || '';
  const [yearStr, monthStr] = ym.split('-');
  const monthIdx = parseInt(monthStr, 10) - 1;
  const monthName = MONTH_NAMES_PT[monthIdx] || monthStr;
  return `${monthName} de ${yearStr}`;
}

export function formatMonthShort(ym: string): string {
  if (!ym || !ym.includes('-')) return ym || '';
  const [yearStr, monthStr] = ym.split('-');
  const monthIdx = parseInt(monthStr, 10) - 1;
  const monthName = MONTH_SHORT_PT[monthIdx] || monthStr;
  return `${monthName} ${yearStr}`;
}

export function addMonths(ym: string, monthsToAdd: number): string {
  if (!ym || !ym.includes('-')) return ym;
  const [yearStr, monthStr] = ym.split('-');
  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10) - 1 + monthsToAdd;

  year += Math.floor(month / 12);
  month = ((month % 12) + 12) % 12;

  const paddedMonth = String(month + 1).padStart(2, '0');
  return `${year}-${paddedMonth}`;
}

export function getMonthsDiff(ym1: string, ym2: string): number {
  if (!ym1 || !ym2 || !ym1.includes('-') || !ym2.includes('-')) return 0;
  const [y1, m1] = ym1.split('-').map(Number);
  const [y2, m2] = ym2.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function maxMonth(ym1: string, ym2: string): string {
  return ym1 >= ym2 ? ym1 : ym2;
}

export function generateMonthList(startMonth: string, count: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(addMonths(startMonth, i));
  }
  return result;
}

export function getTodayISO(): string {
  return new Date().toISOString().split('T')[0];
}

export function formatDatePT(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// Human readable labels for domain types
export const INCOME_TYPE_LABELS: Record<IncomeType, string> = {
  salary_main: 'Salário principal',
  salary_extra: 'Salário extraordinário',
  allowance: 'Subsídio',
  bonus: 'Bónus',
  side_job: 'Trabalho adicional',
  other: 'Outros rendimentos',
};

export const INCOME_FREQUENCY_LABELS: Record<'monthly' | 'one_time' | 'annual', string> = {
  monthly: 'Mensal recorrente',
  one_time: 'Pontual (mês único)',
  annual: 'Anual (a cada 12 meses)',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  family: 'Compromissos familiares',
  transport: 'Transporte & Táxi',
  education: 'Educação & Estudos',
  food: 'Alimentação',
  personal: 'Despesas pessoais & Higiene',
  communication: 'Saldo & Internet',
  housing: 'Habitação & Contas',
  debt: 'Pagamento de dívidas',
  investments: 'Investimentos & Projectos',
  leisure: 'Lazer & Passeios',
  health: 'Saúde & Farmácia',
  other: 'Outras despesas',
};

export const EXPENSE_TYPE_LABELS: Record<ExpenseType, string> = {
  fixa: 'Despesa fixa (mensal recorrente)',
  variavel: 'Despesa variável (mês pontual)',
};

export const PRIORITY_LABELS: Record<Priority, { label: string; color: string; badge: string }> = {
  essential: { label: 'Essencial', color: 'text-red-700 bg-red-50 border-red-200', badge: 'bg-red-500' },
  high: { label: 'Alta', color: 'text-amber-800 bg-amber-50 border-amber-200', badge: 'bg-amber-500' },
  medium: { label: 'Média', color: 'text-blue-800 bg-blue-50 border-blue-200', badge: 'bg-blue-500' },
  low: { label: 'Baixa', color: 'text-slate-700 bg-slate-100 border-slate-200', badge: 'bg-slate-400' },
};

export const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  documents: 'Documentos & Burocracia',
  education: 'Educação & Cursos',
  housing: 'Habitação & Reforma',
  family: 'Família & Apoio',
  career: 'Carreira & Negócios',
  vehicle: 'Condução & Transporte',
  purchase: 'Equipamentos & Bens',
  other: 'Outros objectivos',
};

export const GOAL_STATUS_LABELS: Record<GoalStatus, { label: string; color: string }> = {
  not_started: {
    label: 'Não iniciada',
    color: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
  },
  in_progress: {
    label: 'Em andamento',
    color: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800',
  },
  completed: {
    label: 'Alcançada',
    color: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  },
  withdrawn: {
    label: 'Levantada',
    color: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
  },
  paused: {
    label: 'Pausada',
    color: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  },
};

export const EXECUTION_STATUS_LABELS = {
  prevista: {
    label: 'Prevista',
    color: 'bg-slate-100 text-slate-700 border-slate-300',
    description: 'Valor orçamentado (ainda não entrou/saiu do caixa real)',
  },
  realizada: {
    label: 'Realizada',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-300',
    description: 'Confirmada no valor integral',
  },
  parcial: {
    label: 'Realizada parcialmente',
    color: 'bg-amber-50 text-amber-700 border-amber-300',
    description: 'Valor parcial confirmado; diferença não gasta',
  },
  nao_realizada: {
    label: 'Não realizada',
    color: 'bg-rose-50 text-rose-700 border-rose-300',
    description: 'Cancelada / não efectuada no mês',
  },
} as const;

export const EXPENSE_RECURRENCE_LABELS = {
  fixa: 'Despesa fixa (recorrente nos meses seguintes)',
  variavel: 'Despesa variável (apenas no mês indicado)',
} as const;

export const DEBT_CATEGORY_LABELS: Record<DebtCategory, string> = {
  personal: 'Dívida Pessoal',
  to_third_party: 'Dívida com Terceiro',
  from_third_party: 'Dívida Assumida de Terceiro',
};

export const WALLET_LABELS: Record<WalletType, string> = {
  personal_cash: 'Caixa Pessoal',
  sub_accounts: 'Subcontas (Objetivos)',
  emergency_fund: 'Fundo de Emergência',
  goals_savings: 'Poupança de Metas',
  third_party_custody: 'Custódia de Terceiros',
  external: 'Entidade Externa',
};

export const THIRD_PARTY_MOVEMENT_LABELS: Record<ThirdPartyMovementType, string> = {
  receipt: 'Recebimento (Guarda)',
  withdrawal: 'Levantamento pelo Dono',
  return: 'Devolução ao Dono',
  authorized_use: 'Uso Autorizado',
  authorized_return: 'Reposição de Uso Autorizado',
};

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: 'Conta Bancária',
  cash: 'Dinheiro em Mão / Numerário',
  digital_wallet: 'Carteira Digital',
  vault: 'Cofre / Reserva Física',
  other: 'Outro Local',
};

export const LEDGER_TYPE_LABELS: Record<LedgerMovementType, string> = {
  income: 'Rendimento Recebido',
  expense: 'Despesa Paga',
  goal_deposit: 'Aporte em Meta',
  goal_withdrawal: 'Levantamento de Meta',
  emergency_deposit: 'Transferência p/ Fundo de Emergência',
  emergency_withdrawal: 'Levantamento do Fundo de Emergência',
  emergency_adjustment: 'Redefinição de Saldo do Fundo de Emergência',
  sub_account_deposit: 'Entrada em Subconta (Objetivo)',
  sub_account_withdrawal: 'Saída / Gasto de Subconta',
  debt_payment: 'Pagamento de Dívida',
  unspent_allocation: 'Alocação de Saldo Não Gasto',
  third_party_receipt: 'Recebimento de Terceiro',
  third_party_withdrawal: 'Levantamento de Terceiro',
  third_party_return: 'Devolução a Terceiro',
  third_party_authorized_use: 'Uso Autorizado de Terceiro',
  third_party_authorized_return: 'Reposição de Uso Autorizado',
  loan_granted: 'Empréstimo Concedido',
  loan_granted_repayment: 'Recebimento de Empréstimo Concedido',
  loan_received: 'Empréstimo Recebido (Passivo)',
  loan_received_repayment: 'Pagamento de Empréstimo Recebido',
  wallet_transfer: 'Transferência Entre Carteiras',
  account_transfer: 'Transferência Entre Contas / Bancos',
  reversal: 'Estorno / Anulação',
};
