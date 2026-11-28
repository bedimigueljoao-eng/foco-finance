/**
 * Offline-First Persistence, IndexedDB + LocalStorage Mirror,
 * Schema Migration (v1/v2 -> v3 with pre-migration snapshot & inconsistency report),
 * and Integrity-Checked Backup Export/Import Service for FocoFinance 2.0
 */

import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  AccountLocation,
  Debt,
  EmergencyFund,
  EssentialCriteria,
  Expense,
  FinancialGoal,
  Income,
  LedgerEntry,
  Loan,
  MigrationReport,
  SecuritySettings,
  SubAccount,
  SubAccountMovement,
  ThirdPartyMovement,
  ThirdPartyPerson,
  UnspentAllocation,
} from '../types/finance';
import { DEFAULT_ESSENTIAL_CRITERIA } from '../utils/calculations';
import { roundKz } from '../utils/formatters';

export const STORAGE_KEY_V3 = 'focofinance_state_v3';
export const STORAGE_KEY_V2 = 'focofinance_state_v2';
export const STORAGE_KEY_V1 = 'focofinance_state_v1';
export const PRE_MIGRATION_SNAPSHOT_KEY = 'focofinance_backup_pre_v3';
export const AUTO_BACKUP_STORAGE_KEY = 'focofinance_auto_backups_v1';
export const AUTO_BACKUP_ENABLED_KEY = 'focofinance_auto_backup_enabled';

const IDB_NAME = 'FocoFinanceDB';
const IDB_VERSION = 2;
const IDB_STORE = 'app_state';
const IDB_KEY = 'primary_state_v3';
const IDB_AUTO_BACKUPS_STORE = 'auto_backups';
const IDB_AUTO_BACKUPS_KEY = 'snapshots_v1';
const MAX_AUTO_BACKUPS_IDB = 10;
const MAX_AUTO_BACKUPS_LS = 3;

export type AppTheme = 'light' | 'dark';

export interface AppState {
  version: number;
  selectedMonth: string;
  initialBaselineBalance: number;
  theme: AppTheme;
  essentialCriteria: EssentialCriteria;
  security: SecuritySettings;
  accounts: AccountLocation[];
  incomes: Income[];
  expenses: Expense[];
  goals: FinancialGoal[];
  emergencyFund: EmergencyFund;
  debts: Debt[];
  unspentAllocations: UnspentAllocation[];
  thirdPartyPeople: ThirdPartyPerson[];
  thirdPartyMovements: ThirdPartyMovement[];
  subAccounts: SubAccount[];
  subAccountMovements: SubAccountMovement[];
  loans: Loan[];
  ledger: LedgerEntry[];
  migrationReport?: MigrationReport;
}

export const INITIAL_DEFAULT_STATE: AppState = {
  version: 3,
  selectedMonth: '2026-11',
  initialBaselineBalance: 0,
  theme: 'light',
  essentialCriteria: DEFAULT_ESSENTIAL_CRITERIA,
  security: {
    pinEnabled: false,
    autoLockOnStart: true,
  },
  accounts: [
    {
      id: 'acc-bai',
      name: 'Banco BAI',
      type: 'bank',
      initialBalance: 0,
      notes: 'Conta bancária principal',
      createdAt: '2026-11-01T08:00:00Z',
    },
    {
      id: 'acc-cash',
      name: 'Dinheiro em Mão',
      type: 'cash',
      initialBalance: 0,
      notes: 'Numerário na carteira',
      createdAt: '2026-11-01T08:00:00Z',
    },
  ],
  unspentAllocations: [],
  thirdPartyPeople: [],
  thirdPartyMovements: [],
  subAccounts: [],
  subAccountMovements: [],
  loans: [],
  ledger: [],
  incomes: [
    {
      id: 'inc-salary-1',
      name: 'Salário Principal',
      amount: 350000,
      type: 'salary_main',
      frequency: 'monthly',
      startMonth: '2026-11',
      isRecurring: true,
      active: true,
      notes: 'Salário base mensal recebido no final do mês',
    },
    {
      id: 'inc-extra-1',
      name: 'Trabalho Adicional / Freelance',
      amount: 45000,
      type: 'side_job',
      frequency: 'one_time',
      startMonth: '2026-12',
      isRecurring: false,
      active: true,
      notes: 'Consultoria e serviços de apoio técnico de fim de ano',
    },
  ],
  expenses: [
    {
      id: 'exp-fam-1',
      name: 'Universidade da irmã',
      category: 'family',
      recurrence: 'fixa',
      amount: 65000,
      startMonth: '2026-11',
      paymentDay: 5,
      priority: 'essential',
      isPaused: false,
      notes: 'Propina universitária da irmã',
    },
    {
      id: 'exp-fam-2',
      name: 'Ajuda ao irmão',
      category: 'family',
      recurrence: 'fixa',
      amount: 30000,
      startMonth: '2026-11',
      paymentDay: 8,
      priority: 'high',
      isPaused: false,
      notes: 'Apoio nas despesas do irmão',
    },
    {
      id: 'exp-fam-3',
      name: 'Ajuda Midoi',
      category: 'family',
      recurrence: 'fixa',
      amount: 6000,
      startMonth: '2026-11',
      paymentDay: 10,
      priority: 'medium',
      isPaused: false,
      notes: 'Apoio mensal para Midoi',
    },
    {
      id: 'exp-pes-1',
      name: 'Táxi / Transporte diário',
      category: 'transport',
      recurrence: 'fixa',
      amount: 26400,
      startMonth: '2026-11',
      priority: 'essential',
      isPaused: false,
      notes: 'Transporte diário para deslocações e trabalho',
    },
    {
      id: 'exp-pes-2',
      name: 'Saldo / Recargas telemóvel',
      category: 'communication',
      recurrence: 'fixa',
      amount: 5000,
      startMonth: '2026-11',
      priority: 'high',
      isPaused: false,
      notes: 'Comunicação e pacotes de internet',
    },
    {
      id: 'exp-pes-3',
      name: 'Material de higiene',
      category: 'personal',
      recurrence: 'fixa',
      amount: 10000,
      startMonth: '2026-11',
      priority: 'essential',
      isPaused: false,
      notes: 'Artigos de higiene pessoal mensal',
    },
    {
      id: 'exp-pes-4',
      name: 'Passeio com namorada',
      category: 'leisure',
      recurrence: 'fixa',
      amount: 10000,
      startMonth: '2026-11',
      priority: 'medium',
      isPaused: false,
      notes: 'Lazer e momentos a dois no fim de semana',
    },
    {
      id: 'exp-pes-5',
      name: 'Ideias com amigos',
      category: 'leisure',
      recurrence: 'fixa',
      amount: 10000,
      startMonth: '2026-11',
      priority: 'medium',
      isPaused: false,
      notes: 'Convivência e momentos de descontracção',
    },
    {
      id: 'exp-pes-6',
      name: 'Camisas e sapatos',
      category: 'personal',
      recurrence: 'variavel',
      amount: 5000,
      startMonth: '2026-11',
      priority: 'low',
      isPaused: false,
      notes: 'Compra pontual de vestuário e calçado',
    },
    {
      id: 'exp-pes-7',
      name: 'Dinheiro semanal (bolso)',
      category: 'personal',
      recurrence: 'fixa',
      amount: 20000,
      startMonth: '2026-11',
      priority: 'high',
      isPaused: false,
      notes: 'Pequenas despesas pontuais ao longo da semana',
    },
    {
      id: 'exp-pes-8',
      name: 'Rita saldo',
      category: 'communication',
      recurrence: 'fixa',
      amount: 2000,
      startMonth: '2026-11',
      priority: 'medium',
      isPaused: false,
      notes: 'Recarga mensal Rita',
    },
  ],
  goals: [
    {
      id: 'goal-passaporte',
      name: 'Passaporte',
      description: 'Emissão e taxas oficiais do passaporte angolano',
      category: 'documents',
      targetAmount: 35000,
      currentAmount: 0,
      priority: 'essential',
      desiredCompletionDate: '2026-11',
      startMonth: '2026-11',
      monthlyContribution: 35000,
      frequency: 'monthly',
      status: 'in_progress',
      notes: 'Objectivo urgente para documentação oficial',
      movements: [],
    },
    {
      id: 'goal-conducao',
      name: 'Escola de condução',
      description: 'Inscrição na auto-escola e aulas para carta ligeira',
      category: 'vehicle',
      targetAmount: 120000,
      currentAmount: 0,
      priority: 'high',
      desiredCompletionDate: '2027-03',
      startMonth: '2026-12',
      monthlyContribution: 30000,
      frequency: 'monthly',
      status: 'not_started',
      notes: 'Poupança de 30.000 Kz durante 4 meses',
      movements: [],
    },
    {
      id: 'goal-livros',
      name: 'Comprar livros',
      description: 'Livros de desenvolvimento pessoal, tecnologia e finanças',
      category: 'education',
      targetAmount: 25000,
      currentAmount: 0,
      priority: 'medium',
      desiredCompletionDate: '2026-12',
      startMonth: '2026-11',
      monthlyContribution: 10000,
      frequency: 'monthly',
      status: 'in_progress',
      notes: 'Investimento em conhecimento contínuo',
      movements: [],
    },
    {
      id: 'goal-cursos',
      name: 'Cursos profissionais',
      description: 'Especializações e certificações na área profissional',
      category: 'education',
      targetAmount: 60000,
      currentAmount: 0,
      priority: 'high',
      desiredCompletionDate: '2027-04',
      startMonth: '2027-01',
      monthlyContribution: 20000,
      frequency: 'monthly',
      status: 'not_started',
      notes: 'Avançar na carreira com novas certificações',
      movements: [],
    },
    {
      id: 'goal-projetos',
      name: 'Projectos pessoais',
      description: 'Fundo para arranque de iniciativa empresarial e protótipos',
      category: 'career',
      targetAmount: 150000,
      currentAmount: 0,
      priority: 'medium',
      desiredCompletionDate: '2027-08',
      startMonth: '2027-03',
      monthlyContribution: 25000,
      frequency: 'monthly',
      status: 'not_started',
      notes: 'Capital semente para iniciativa própria',
      movements: [],
    },
    {
      id: 'goal-mae',
      name: 'Reformar a casa da mãe',
      description: 'Pintura, melhorias na cozinha e arranjos prioritários',
      category: 'family',
      targetAmount: 450000,
      currentAmount: 0,
      priority: 'high',
      desiredCompletionDate: '2028-02',
      startMonth: '2027-04',
      monthlyContribution: 40000,
      frequency: 'monthly',
      status: 'not_started',
      notes: 'Compromisso com o conforto da mãe',
      movements: [],
    },
    {
      id: 'goal-independencia',
      name: 'Sair de casa / Independência',
      description: 'Caução de arrendamento e primeiros equipamentos para moradia própria',
      category: 'housing',
      targetAmount: 600000,
      currentAmount: 0,
      priority: 'high',
      desiredCompletionDate: '2028-06',
      startMonth: '2027-05',
      monthlyContribution: 50000,
      frequency: 'monthly',
      status: 'not_started',
      notes: 'Conquista da independência habitacional',
      movements: [],
    },
  ],
  emergencyFund: {
    targetMonths: 3,
    currentBalance: 50000,
    monthlyContribution: 20000,
    startMonth: '2026-11',
    transactions: [
      {
        id: 'tx-ef-1',
        date: '2026-10-15T10:00:00Z',
        month: '2026-10',
        type: 'deposit',
        amount: 50000,
        reason: 'Aporte inicial para abertura da reserva de emergência',
      },
    ],
  },
  debts: [
    {
      id: 'debt-1',
      name: 'Dívida Inicial',
      creditor: 'Credor Particular',
      debtCategory: 'personal',
      totalAmount: 190000,
      paidAmount: 0,
      remainingAmount: 190000,
      monthlyPayment: 60000,
      startMonth: '2026-11',
      status: 'active',
      notes: 'Dívida a liquidar com pagamentos de 60.000 Kz/mês',
      paymentHistory: [],
    },
  ],
};

/**
 * Safely migrates raw legacy state (v1/v2 or partial v3) into a validated AppState v3
 * without inventing missing data and recording any detected inconsistencies.
 */
export function migrateAndValidateState(rawParsed: any, fromVersionHint?: number): AppState {
  if (!rawParsed || typeof rawParsed !== 'object') {
    return INITIAL_DEFAULT_STATE;
  }

  const warnings: string[] = [];
  const fixedInconsistencies: string[] = [];
  const detectedVersion = Number(rawParsed.version || fromVersionHint || 1);

  const incomes: Income[] = Array.isArray(rawParsed.incomes)
    ? rawParsed.incomes.map((inc: any) => ({
        ...inc,
        amount: Math.max(0, roundKz(Number(inc.amount) || 0)),
        frequency: inc.frequency || 'monthly',
        active: inc.active !== undefined ? Boolean(inc.active) : true,
      }))
    : [];

  const expenses: Expense[] = Array.isArray(rawParsed.expenses)
    ? rawParsed.expenses.map((exp: any) => ({
        ...exp,
        amount: Math.max(0, roundKz(Number(exp.amount) || 0)),
        recurrence: exp.recurrence || 'fixa',
        isPaused: Boolean(exp.isPaused),
      }))
    : [];

  const goals: FinancialGoal[] = Array.isArray(rawParsed.goals)
    ? rawParsed.goals.map((g: any) => {
        const target = Math.max(0, roundKz(Number(g.targetAmount) || 0));
        let current = roundKz(Number(g.currentAmount) || 0);
        if (current < 0) {
          fixedInconsistencies.push(`Meta "${g.name}": saldo acumulado negativo (${current}) ajustado para 0 Kz.`);
          current = 0;
        }
        const withdrawnAmount = Math.max(0, roundKz(Number(g.withdrawnAmount) || 0));
        const status =
          g.status === 'withdrawn'
            ? 'withdrawn'
            : target > 0 && current >= target
            ? 'completed'
            : g.status || 'in_progress';
        return {
          ...g,
          targetAmount: target,
          currentAmount: current,
          withdrawnAmount: withdrawnAmount > 0 ? withdrawnAmount : undefined,
          achievedAt: g.achievedAt || undefined,
          withdrawnAt: g.withdrawnAt || undefined,
          status,
          monthlyContribution: Math.max(0, roundKz(Number(g.monthlyContribution) || 0)),
          movements: Array.isArray(g.movements) ? g.movements : [],
        };
      })
    : [];

  const debts: Debt[] = Array.isArray(rawParsed.debts)
    ? rawParsed.debts.map((d: any) => {
        const total = Math.max(0, roundKz(Number(d.totalAmount) || 0));
        let paid = Math.max(0, roundKz(Number(d.paidAmount) || 0));
        if (paid > total) {
          warnings.push(`Dívida "${d.name}": valor pago (${paid} Kz) excede o total (${total} Kz); saldo restante mantido em 0 Kz.`);
          paid = total;
        }
        const computedRemaining = Math.max(0, total - paid);
        if (d.remainingAmount !== undefined && roundKz(Number(d.remainingAmount)) !== computedRemaining) {
          fixedInconsistencies.push(
            `Dívida "${d.name}": saldo restante recalculado de ${roundKz(Number(d.remainingAmount))} para ${computedRemaining} Kz.`
          );
        }
        return {
          ...d,
          debtCategory: d.debtCategory || 'personal',
          totalAmount: total,
          paidAmount: paid,
          remainingAmount: computedRemaining,
          monthlyPayment: Math.max(0, roundKz(Number(d.monthlyPayment) || 0)),
          status: computedRemaining === 0 ? 'settled' : d.status || 'active',
          paymentHistory: Array.isArray(d.paymentHistory) ? d.paymentHistory : [],
        };
      })
    : [];

  const rawEf = rawParsed.emergencyFund || {};
  let efBalance = roundKz(Number(rawEf.currentBalance) || 0);
  if (efBalance < 0) {
    fixedInconsistencies.push('Fundo de Emergência tinha saldo negativo; ajustado para 0 Kz.');
    efBalance = 0;
  }

  const emergencyFund: EmergencyFund = {
    targetMonths: Number(rawEf.targetMonths) > 0 ? Number(rawEf.targetMonths) : 3,
    customTargetAmount:
      rawEf.customTargetAmount !== undefined ? roundKz(Number(rawEf.customTargetAmount)) : undefined,
    currentBalance: efBalance,
    monthlyContribution: Math.max(0, roundKz(Number(rawEf.monthlyContribution) || 0)),
    startMonth: rawEf.startMonth || rawParsed.selectedMonth || '2026-11',
    accountId: rawEf.accountId ? String(rawEf.accountId) : undefined,
    transactions: Array.isArray(rawEf.transactions) ? rawEf.transactions : [],
    monthExecutions: rawEf.monthExecutions,
  };

  let baseline = roundKz(Number(rawParsed.initialBaselineBalance) || 0);
  if (detectedVersion < 3 && baseline === 30000) {
    baseline = 0;
    fixedInconsistencies.push('Saldo inicial legado artificial de 30.000 Kz limpo para 0 Kz.');
  }

  // Warn if unspent allocations lacked cash deduction in v2
  const unspentAllocations: UnspentAllocation[] = Array.isArray(rawParsed.unspentAllocations)
    ? rawParsed.unspentAllocations
    : [];

  const migrationReport: MigrationReport | undefined =
    detectedVersion < 3
      ? {
          migratedFromVersion: detectedVersion,
          snapshotKey: PRE_MIGRATION_SNAPSHOT_KEY,
          migratedAt: new Date().toISOString(),
          warnings,
          fixedInconsistencies,
          preservedCounts: {
            incomes: incomes.length,
            expenses: expenses.length,
            goals: goals.length,
            debts: debts.length,
          },
        }
      : rawParsed.migrationReport;

  const accounts: AccountLocation[] = Array.isArray(rawParsed.accounts)
    ? rawParsed.accounts.map((acc: any) => ({
        ...acc,
        name: String(acc.name || 'Conta').trim(),
        type: acc.type || 'bank',
        initialBalance: roundKz(Number(acc.initialBalance) || 0),
        createdAt: acc.createdAt || new Date().toISOString(),
      }))
    : detectedVersion < 3
    ? INITIAL_DEFAULT_STATE.accounts
    : [];

  return {
    version: 3,
    selectedMonth: rawParsed.selectedMonth || '2026-11',
    initialBaselineBalance: baseline,
    theme: rawParsed.theme === 'dark' ? 'dark' : 'light',
    essentialCriteria: rawParsed.essentialCriteria || DEFAULT_ESSENTIAL_CRITERIA,
    security: rawParsed.security || { pinEnabled: false, autoLockOnStart: true },
    accounts,
    incomes,
    expenses,
    goals,
    emergencyFund,
    debts,
    unspentAllocations,
    thirdPartyPeople: Array.isArray(rawParsed.thirdPartyPeople) ? rawParsed.thirdPartyPeople : [],
    thirdPartyMovements: Array.isArray(rawParsed.thirdPartyMovements)
      ? rawParsed.thirdPartyMovements
      : [],
    subAccounts: Array.isArray(rawParsed.subAccounts)
      ? rawParsed.subAccounts.map((sa: any) => ({
          ...sa,
          name: String(sa.name || 'Subconta').trim(),
          balance: Math.max(0, roundKz(Number(sa.balance) || 0)),
          createdAt: sa.createdAt || new Date().toISOString(),
        }))
      : [],
    subAccountMovements: Array.isArray(rawParsed.subAccountMovements)
      ? rawParsed.subAccountMovements
      : [],
    loans: Array.isArray(rawParsed.loans) ? rawParsed.loans : [],
    ledger: Array.isArray(rawParsed.ledger) ? rawParsed.ledger : [],
    migrationReport,
  };
}

/**
 * Synchronous load from LocalStorage (also checks v2 & v1 keys and creates pre-migration snapshot).
 */
export function loadAppState(): AppState {
  if (typeof localStorage === 'undefined') {
    return INITIAL_DEFAULT_STATE;
  }

  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY_V3);
    if (rawV3) {
      const parsed = JSON.parse(rawV3);
      return migrateAndValidateState(parsed, 3);
    }

    // Check legacy v2 or v1 for migration
    const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      if (!localStorage.getItem(PRE_MIGRATION_SNAPSHOT_KEY)) {
        localStorage.setItem(PRE_MIGRATION_SNAPSHOT_KEY, rawV2);
      }
      const migrated = migrateAndValidateState(JSON.parse(rawV2), 2);
      saveAppStateSync(migrated);
      return migrated;
    }

    const rawV1 = localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      if (!localStorage.getItem(PRE_MIGRATION_SNAPSHOT_KEY)) {
        localStorage.setItem(PRE_MIGRATION_SNAPSHOT_KEY, rawV1);
      }
      const migrated = migrateAndValidateState(JSON.parse(rawV1), 1);
      saveAppStateSync(migrated);
      return migrated;
    }

    return INITIAL_DEFAULT_STATE;
  } catch (err) {
    console.error('Erro ao carregar estado do armazenamento local:', err);
    return INITIAL_DEFAULT_STATE;
  }
}

export function saveAppStateSync(state: AppState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(state));
  } catch (err) {
    console.error('Erro ao guardar estado em localStorage:', err);
  }
}

// ======================================================
// IndexedDB Asynchronous Mirror (Offline Resilience)
// ======================================================

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
        if (!db.objectStoreNames.contains(IDB_AUTO_BACKUPS_STORE)) {
          db.createObjectStore(IDB_AUTO_BACKUPS_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAppStateToIDB(state: AppState): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAppStateFromIDB(): Promise<AppState | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(migrateAndValidateState(req.result, req.result.version || 3));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function saveAppState(state: AppState): void {
  saveAppStateSync(state);
  void saveAppStateToIDB(state);
}

// ======================================================
// Integrity-Checked Backup Export, Auto-Backups & Import
// ======================================================

export interface BackupEnvelope {
  app: 'FocoFinance';
  schemaVersion: number;
  exportedAt: string;
  checksum: string;
  payload: AppState;
}

export interface AutoBackupSummary {
  accountsCount: number;
  incomesCount: number;
  expensesCount: number;
  goalsCount: number;
  subAccountsCount: number;
  thirdPartyCount: number;
  loansCount: number;
  ledgerCount: number;
}

export type AutoBackupReason =
  | 'auto_daily'
  | 'auto_periodic'
  | 'manual'
  | 'pre_restore'
  | 'pre_reset';

export interface AutoBackupSnapshot {
  id: string;
  createdAt: string;
  reason: AutoBackupReason;
  checksum: string;
  sizeBytes: number;
  summary: AutoBackupSummary;
  backupJson: string;
}

export interface ExportResult {
  success: boolean;
  method: 'native_share' | 'native_documents' | 'browser_download' | 'fallback';
  filename: string;
  content: string;
  mimeType: string;
  savedLocation?: string;
  error?: string;
}

export function computeBackupSummary(state: AppState): AutoBackupSummary {
  return {
    accountsCount: (state.accounts || []).length,
    incomesCount: state.incomes.length,
    expensesCount: state.expenses.length,
    goalsCount: state.goals.length,
    subAccountsCount: (state.subAccounts || []).length,
    thirdPartyCount: (state.thirdPartyPeople || []).length,
    loansCount: (state.loans || []).length,
    ledgerCount: (state.ledger || []).length,
  };
}

export function computeBackupChecksum(payloadStr: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payloadStr.length; i++) {
    hash ^= payloadStr.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createBackupString(state: AppState): string {
  const payloadStr = JSON.stringify(state);
  const envelope: BackupEnvelope = {
    app: 'FocoFinance',
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    checksum: computeBackupChecksum(payloadStr),
    payload: state,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseAndValidateBackup(jsonContent: string): {
  valid: boolean;
  state?: AppState;
  summary?: AutoBackupSummary;
  exportedAt?: string;
  error?: string;
} {
  try {
    const clean = (jsonContent || '').replace(/^\uFEFF/, '').trim();
    if (!clean) {
      return { valid: false, error: 'O ficheiro ou texto de backup está vazio.' };
    }

    const parsed = JSON.parse(clean);
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'Ficheiro JSON inválido.' };
    }

    // Support both v3 BackupEnvelope and legacy v1/v2 raw AppState
    if (parsed.app === 'FocoFinance' && parsed.payload) {
      const payloadStr = JSON.stringify(parsed.payload);
      const expectedChecksum = computeBackupChecksum(payloadStr);
      if (parsed.checksum && parsed.checksum !== expectedChecksum) {
        return {
          valid: false,
          error: 'Falha de integridade: o ficheiro de cópia de segurança foi alterado ou está corrompido.',
        };
      }
      const migrated = migrateAndValidateState(parsed.payload, parsed.schemaVersion || 3);
      return {
        valid: true,
        state: migrated,
        summary: computeBackupSummary(migrated),
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      };
    }

    if (Array.isArray(parsed.incomes) && Array.isArray(parsed.expenses)) {
      const migrated = migrateAndValidateState(parsed, parsed.version || 2);
      return {
        valid: true,
        state: migrated,
        summary: computeBackupSummary(migrated),
      };
    }

    return { valid: false, error: 'Estrutura de dados incompatível com o FocoFinance.' };
  } catch {
    return { valid: false, error: 'Não foi possível ler o ficheiro JSON.' };
  }
}

export function getAutoBackupEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    const val = localStorage.getItem(AUTO_BACKUP_ENABLED_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setAutoBackupEnabled(enabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage quota issues
  }
}

function loadAutoBackupsFromLS(): AutoBackupSnapshot[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAutoBackupsToLS(snapshots: AutoBackupSnapshot[]): void {
  if (typeof localStorage === 'undefined') return;
  const subset = snapshots.slice(0, MAX_AUTO_BACKUPS_LS);
  try {
    localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(subset));
  } catch {
    // Fallback to just the newest 1 snapshot if quota is tight
    try {
      if (subset.length > 0) {
        localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify([subset[0]]));
      }
    } catch {
      // ignore if quota exceeded
    }
  }
}

async function loadAutoBackupsFromIDB(): Promise<AutoBackupSnapshot[] | null> {
  const db = await openDB();
  if (!db || !db.objectStoreNames.contains(IDB_AUTO_BACKUPS_STORE)) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_AUTO_BACKUPS_STORE, 'readonly');
      const req = tx.objectStore(IDB_AUTO_BACKUPS_STORE).get(IDB_AUTO_BACKUPS_KEY);
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? req.result : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveAutoBackupsToIDB(snapshots: AutoBackupSnapshot[]): Promise<void> {
  const db = await openDB();
  if (!db || !db.objectStoreNames.contains(IDB_AUTO_BACKUPS_STORE)) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_AUTO_BACKUPS_STORE, 'readwrite');
      tx.objectStore(IDB_AUTO_BACKUPS_STORE).put(
        snapshots.slice(0, MAX_AUTO_BACKUPS_IDB),
        IDB_AUTO_BACKUPS_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listAutoBackups(): Promise<AutoBackupSnapshot[]> {
  const [idbList, lsList] = await Promise.all([
    loadAutoBackupsFromIDB(),
    Promise.resolve(loadAutoBackupsFromLS()),
  ]);

  const mergedMap = new Map<string, AutoBackupSnapshot>();
  for (const item of lsList) {
    if (item?.id && item?.backupJson) mergedMap.set(item.id, item);
  }
  for (const item of idbList || []) {
    if (item?.id && item?.backupJson) mergedMap.set(item.id, item);
  }

  return Array.from(mergedMap.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_AUTO_BACKUPS_IDB);
}

async function persistAutoBackups(snapshots: AutoBackupSnapshot[]): Promise<AutoBackupSnapshot[]> {
  const trimmed = [...snapshots]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_AUTO_BACKUPS_IDB);
  saveAutoBackupsToLS(trimmed);
  await saveAutoBackupsToIDB(trimmed);
  return trimmed;
}

export async function createAutoBackupSnapshot(
  state: AppState,
  reason: AutoBackupReason,
  options?: { force?: boolean }
): Promise<{
  snapshots: AutoBackupSnapshot[];
  created: boolean;
  snapshot?: AutoBackupSnapshot;
}> {
  const existing = await listAutoBackups();
  const payloadStr = JSON.stringify(state);
  const checksum = computeBackupChecksum(payloadStr);
  const nowIso = new Date().toISOString();

  if (!options?.force && existing.length > 0) {
    const latest = existing[0];
    if (latest.checksum === checksum) {
      return { snapshots: existing, created: false };
    }

    if (reason === 'auto_periodic') {
      const sameDay = latest.createdAt.slice(0, 10) === nowIso.slice(0, 10);
      const elapsedMs = Date.now() - new Date(latest.createdAt).getTime();
      if (sameDay && elapsedMs >= 0 && elapsedMs < 2 * 60 * 1000) {
        return { snapshots: existing, created: false };
      }
    }
  }

  const today = nowIso.slice(0, 10);
  const hasTodayBackup = existing.some((s) => s.createdAt.slice(0, 10) === today);
  const effectiveReason: AutoBackupReason =
    reason === 'auto_periodic' && !hasTodayBackup ? 'auto_daily' : reason;

  const backupJson = createBackupString(state);
  const sizeBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(backupJson).length
      : backupJson.length;

  const snapshot: AutoBackupSnapshot = {
    id: `autobkp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: nowIso,
    reason: effectiveReason,
    checksum,
    sizeBytes,
    summary: computeBackupSummary(state),
    backupJson,
  };

  const saved = await persistAutoBackups([snapshot, ...existing]);
  return { snapshots: saved, created: true, snapshot };
}

export async function deleteAutoBackupSnapshot(id: string): Promise<AutoBackupSnapshot[]> {
  const existing = await listAutoBackups();
  const filtered = existing.filter((s) => s.id !== id);
  return persistAutoBackups(filtered);
}

// ======================================================
// Cross-Platform File Export (Capacitor Native + Web)
// ======================================================

export async function deliverExportFile(params: {
  filename: string;
  content: string;
  mimeType: string;
  addUtf8Bom?: boolean;
}): Promise<ExportResult> {
  const finalContent = params.addUtf8Bom ? '\ufeff' + params.content : params.content;

  if (Capacitor.isNativePlatform()) {
    let savedToDocuments = false;
    let savedLocation: string | undefined;

    try {
      await Filesystem.writeFile({
        path: `FocoFinance/${params.filename}`,
        data: finalContent,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      savedToDocuments = true;
      savedLocation = `Documentos/FocoFinance/${params.filename}`;
    } catch {
      // Android Scoped Storage or OS restriction on Documents folder; Cache + Share remains available
    }

    try {
      const cacheRes = await Filesystem.writeFile({
        path: params.filename,
        data: finalContent,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      await Share.share({
        title: params.filename,
        text: `Exportação FocoFinance: ${params.filename}`,
        url: cacheRes.uri,
        dialogTitle: 'Guardar ou Partilhar Ficheiro',
      });

      return {
        success: true,
        method: 'native_share',
        filename: params.filename,
        content: finalContent,
        mimeType: params.mimeType,
        savedLocation,
      };
    } catch {
      if (savedToDocuments) {
        return {
          success: true,
          method: 'native_documents',
          filename: params.filename,
          content: finalContent,
          mimeType: params.mimeType,
          savedLocation,
        };
      }
      return {
        success: false,
        method: 'fallback',
        filename: params.filename,
        content: finalContent,
        mimeType: params.mimeType,
        error: 'Não foi possível concluir a partilha nativa. Pode copiar o conteúdo manualmente abaixo.',
      };
    }
  }

  // Web / PWA / Desktop Browser
  try {
    const blob = new Blob([finalContent], { type: params.mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = params.filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Keep object URL alive for mobile browsers / download managers
    setTimeout(() => URL.revokeObjectURL(url), 15000);

    return {
      success: true,
      method: 'browser_download',
      filename: params.filename,
      content: finalContent,
      mimeType: params.mimeType,
    };
  } catch {
    return {
      success: false,
      method: 'fallback',
      filename: params.filename,
      content: finalContent,
      mimeType: params.mimeType,
      error: 'O navegador bloqueou a transferência directa. Utilize a opção Ver / Copiar Conteúdo.',
    };
  }
}

export async function exportStateToFile(state: AppState): Promise<ExportResult> {
  const backupJson = createBackupString(state);
  const timestamp = new Date().toISOString().split('T')[0];
  return deliverExportFile({
    filename: `FocoFinance_Backup_${timestamp}.json`,
    content: backupJson,
    mimeType: 'application/json;charset=utf-8',
  });
}

export async function exportRawBackupJson(
  backupJson: string,
  dateTag?: string
): Promise<ExportResult> {
  const tag = dateTag || new Date().toISOString().split('T')[0];
  return deliverExportFile({
    filename: `FocoFinance_Backup_${tag}.json`,
    content: backupJson,
    mimeType: 'application/json;charset=utf-8',
  });
}

export async function exportSimulationToCSV(
  monthsData: Array<{
    month: string;
    totalIncome: number;
    totalPlannedExpenses: number;
    totalRealizedExpenses: number;
    totalRealizedGoalsContribution: number;
    totalRealizedDebtPayments: number;
    netMonthUnspentAvailable: number;
    finalBalance: number;
    isDeficit: boolean;
  }>
): Promise<ExportResult> {
  const headers = [
    'Mês',
    'Rendimento (Kz)',
    'Despesas Previstas (Kz)',
    'Despesas Realizadas (Kz)',
    'Poupança Metas (Kz)',
    'Pagamento Dívidas (Kz)',
    'Saldo Não Utilizado (Kz)',
    'Saldo Final (Kz)',
    'Situação',
  ];

  const rows = monthsData.map((m) => [
    m.month,
    m.totalIncome,
    m.totalPlannedExpenses,
    m.totalRealizedExpenses,
    m.totalRealizedGoalsContribution,
    m.totalRealizedDebtPayments,
    m.netMonthUnspentAvailable,
    m.finalBalance,
    m.isDeficit ? 'ALERTA: DÉFICE' : 'Equilibrado',
  ]);

  const csvContent = [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n');
  return deliverExportFile({
    filename: `FocoFinance_Planeamento_${new Date().toISOString().split('T')[0]}.csv`,
    content: csvContent,
    mimeType: 'text/csv;charset=utf-8',
    addUtf8Bom: true,
  });
}

export async function exportLedgerToCSV(entries: LedgerEntry[]): Promise<ExportResult> {
  const headers = [
    'ID',
    'Data',
    'Mês',
    'Tipo',
    'Valor (Kz)',
    'Carteira Origem',
    'Conta Origem',
    'Carteira Destino',
    'Conta Destino',
    'Categoria',
    'Descrição',
    'Estado',
    'Notas',
  ];

  const escape = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;

  const rows = entries.map((e) => [
    e.id,
    e.date,
    e.month,
    e.type,
    e.amountKz,
    e.originWallet,
    escape(e.originAccountName || ''),
    e.destinationWallet,
    escape(e.destinationAccountName || ''),
    escape(e.category),
    escape(e.description),
    e.status,
    escape(e.notes || ''),
  ]);

  const csvContent = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  return deliverExportFile({
    filename: `FocoFinance_Movimentacoes_${new Date().toISOString().split('T')[0]}.csv`,
    content: csvContent,
    mimeType: 'text/csv;charset=utf-8',
    addUtf8Bom: true,
  });
}
