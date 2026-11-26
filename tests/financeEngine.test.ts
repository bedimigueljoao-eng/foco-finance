import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateDebtProjection,
  calculateGoalProjection,
  computeAccountsSummary,
  computeExecutivePatrimonySummary,
  computeLoansSummary,
  computeThirdPartySummary,
  getPersonBalanceInAccount,
  getSubAccountBalanceInAccount,
  isIncomeActiveInMonth,
  simulateTimeline,
} from '../src/utils/calculations';
import {
  applyAccountTransfer,
  applyCreateLoan,
  applyDebtExecution,
  applyDeleteEmergencyTransaction,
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
  applyRedefineEmergencyFund,
  applySubAccountDeposit,
  applySubAccountWithdrawal,
  applyThirdPartyMovement,
  applyUnspentAllocation,
  applyUpdateEmergencyTransaction,
} from '../src/utils/ledgerOperations';
import {
  AppState,
  createBackupString,
  INITIAL_DEFAULT_STATE,
  migrateAndValidateState,
  parseAndValidateBackup,
} from '../src/services/storage';
import { generateSalt, hashPin, verifyPin } from '../src/services/security';
import { roundKz } from '../src/utils/formatters';

function makeEmptyState(month = '2026-11'): AppState {
  return {
    ...INITIAL_DEFAULT_STATE,
    version: 3,
    selectedMonth: month,
    initialBaselineBalance: 0,
    incomes: [],
    expenses: [],
    goals: [],
    debts: [],
    unspentAllocations: [],
    thirdPartyPeople: [],
    thirdPartyMovements: [],
    loans: [],
    ledger: [],
    emergencyFund: {
      targetMonths: 3,
      currentBalance: 0,
      monthlyContribution: 0,
      startMonth: month,
      transactions: [],
      monthExecutions: {},
    },
  };
}

test('Exemplo 1: Salário 350.000 Kz, Reserva 20.000 Kz e Custódia João 100.000 Kz mantém património isolado', () => {
  let state = makeEmptyState('2026-11');
  state.incomes = [
    {
      id: 'inc-1',
      name: 'Salário',
      amount: 350000,
      type: 'salary_main',
      frequency: 'monthly',
      startMonth: '2026-11',
      isRecurring: true,
      active: true,
    },
  ];
  state.emergencyFund.monthlyContribution = 20000;
  state.thirdPartyPeople = [
    { id: 'tp-joao', name: 'João', createdAt: '2026-11-01T10:00:00Z' },
  ];

  // 1) Receber salário 350.000 Kz
  let res = applyIncomeExecution(state, 'inc-1', '2026-11', 'realizada');
  assert.equal(res.success, true);
  state = res.nextState;

  // 2) Transferir 20.000 Kz para Fundo de Emergência
  res = applyEmergencyExecution(state, '2026-11', 'realizada');
  assert.equal(res.success, true);
  state = res.nextState;

  // 3) Guardar 100.000 Kz de terceiros (João)
  res = applyThirdPartyMovement(state, {
    personId: 'tp-joao',
    type: 'receipt',
    amount: 100000,
    date: '2026-11-10',
    responsibleName: 'Titular',
    reason: 'Guarda temporária de valor',
  });
  assert.equal(res.success, true);
  state = res.nextState;

  const sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: state.initialBaselineBalance,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
  });

  const tpSummary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  const loansSummary = computeLoansSummary(state.loans, '2026-11-15');
  const exec = computeExecutivePatrimonySummary({
    realizedPersonalCashBeforeLoans: sim[0].realizedFinalBalance,
    emergencyFundBalance: state.emergencyFund.currentBalance,
    goals: state.goals,
    debts: state.debts,
    thirdPartySummary: tpSummary,
    loansSummary,
  });

  assert.equal(exec.personalCashAvailable, 330000);
  assert.equal(exec.emergencyFundBalance, 20000);
  assert.equal(exec.personalNetWorth, 350000);
  assert.equal(exec.thirdPartyCustodyTotal, 100000);
  assert.equal(exec.thirdPartyAvailableToReturn, 100000);
  assert.equal(exec.physicalCashUnderManagement, 430000);
});

test('Exemplos 2 e 3: Custódia de Maria 100.000 Kz -> Empréstimo autorizado 60.000 Kz a Carlos -> Reembolso 25.000 Kz', () => {
  let state = makeEmptyState('2026-11');
  state.thirdPartyPeople = [
    { id: 'tp-maria', name: 'Maria', createdAt: '2026-11-01T10:00:00Z' },
  ];

  // Guardar 100.000 Kz de Maria
  let res = applyThirdPartyMovement(state, {
    personId: 'tp-maria',
    type: 'receipt',
    amount: 100000,
    date: '2026-11-02',
    responsibleName: 'Titular',
    reason: 'Custódia Maria',
  });
  assert.equal(res.success, true);
  state = res.nextState;

  // Emprestar 60.000 Kz a Carlos usando dinheiro autorizado de Maria
  res = applyCreateLoan(state, {
    direction: 'granted',
    partyName: 'Carlos',
    fundingSource: 'third_party',
    fundingPersonId: 'tp-maria',
    authorizationNote: 'Autorização verbal registada de Maria',
    principalAmount: 60000,
    loanDate: '2026-11-05',
    dueDate: '2026-12-05',
  });
  assert.equal(res.success, true);
  state = res.nextState;

  let tpSummary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  let loansSummary = computeLoansSummary(state.loans, '2026-11-10');
  let exec = computeExecutivePatrimonySummary({
    realizedPersonalCashBeforeLoans: 0,
    emergencyFundBalance: 0,
    goals: state.goals,
    debts: state.debts,
    thirdPartySummary: tpSummary,
    loansSummary,
  });

  // Exemplo 2 assertions
  assert.equal(tpSummary.totalThirdPartyCustody, 100000);
  assert.equal(tpSummary.totalThirdPartyAvailableToReturn, 40000);
  assert.equal(tpSummary.totalThirdPartyInAuthorizedUse, 60000);
  assert.equal(loansSummary.totalGrantedReceivable, 60000);
  assert.equal(loansSummary.personalGrantedReceivable, 0);
  assert.equal(exec.personalNetWorth, 0);

  // Exemplo 3: Carlos devolve 25.000 Kz
  const loanId = state.loans[0].id;
  res = applyLoanRepayment(state, loanId, 25000, '2026-11-20', 'Devolução parcial Carlos');
  assert.equal(res.success, true);
  state = res.nextState;

  tpSummary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  loansSummary = computeLoansSummary(state.loans, '2026-11-21');
  exec = computeExecutivePatrimonySummary({
    realizedPersonalCashBeforeLoans: 0,
    emergencyFundBalance: 0,
    goals: state.goals,
    debts: state.debts,
    thirdPartySummary: tpSummary,
    loansSummary,
  });

  assert.equal(loansSummary.totalGrantedReceivable, 35000);
  assert.equal(tpSummary.totalThirdPartyAvailableToReturn, 65000);
  assert.equal(tpSummary.totalThirdPartyInAuthorizedUse, 35000);
  assert.equal(exec.personalNetWorth, 0);
});

test('Exemplo 4: Empréstimo recebido de Pedro 80.000 Kz aumenta caixa pessoal e dívida, mas NUNCA é rendimento nem aumenta património líquido', () => {
  let state = makeEmptyState('2026-11');

  const res = applyCreateLoan(state, {
    direction: 'received',
    partyName: 'Pedro',
    fundingSource: 'personal',
    principalAmount: 80000,
    loanDate: '2026-11-08',
    dueDate: '2027-01-08',
  });
  assert.equal(res.success, true);
  state = res.nextState;

  const sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: 0,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
  });

  const tpSummary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  const loansSummary = computeLoansSummary(state.loans, '2026-11-10');
  const exec = computeExecutivePatrimonySummary({
    realizedPersonalCashBeforeLoans: sim[0].realizedFinalBalance,
    emergencyFundBalance: 0,
    goals: state.goals,
    debts: state.debts,
    thirdPartySummary: tpSummary,
    loansSummary,
  });

  assert.equal(sim[0].totalIncome, 0);
  assert.equal(sim[0].totalRealizedIncome, 0);
  assert.equal(exec.personalCashAvailable, 80000);
  assert.equal(exec.receivedLoansOwedTotal, 80000);
  assert.equal(exec.personalNetWorth, 0);
});

test('Exemplo 5: Despesa prevista 20.000 Kz realizada em 12.000 Kz gera 8.000 Kz não utilizado; alocação para meta sem dupla contagem', () => {
  let state = makeEmptyState('2026-11');
  state.incomes = [
    {
      id: 'inc-sal',
      name: 'Salário',
      amount: 100000,
      type: 'salary_main',
      frequency: 'monthly',
      startMonth: '2026-11',
      isRecurring: true,
      active: true,
    },
  ];
  state.expenses = [
    {
      id: 'exp-1',
      name: 'Transporte',
      category: 'transport',
      recurrence: 'fixa',
      amount: 20000,
      startMonth: '2026-11',
      priority: 'essential',
      isPaused: false,
    },
  ];
  state.goals = [
    {
      id: 'goal-1',
      name: 'Passaporte',
      category: 'documents',
      targetAmount: 35000,
      currentAmount: 0,
      priority: 'essential',
      startMonth: '2026-12',
      monthlyContribution: 10000,
      frequency: 'monthly',
      status: 'in_progress',
      movements: [],
    },
  ];

  // Salário realizado 100.000 Kz + Despesa realizada parcialmente 12.000 Kz
  state = applyIncomeExecution(state, 'inc-sal', '2026-11', 'realizada').nextState;
  state = applyExpenseExecution(state, 'exp-1', '2026-11', 'parcial', 12000).nextState;

  let sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: 0,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
  });

  assert.equal(sim[0].totalRealizedExpenses, 12000);
  assert.equal(sim[0].totalMonthUnspentGenerated, 8000);
  assert.equal(sim[0].netMonthUnspentAvailable, 8000);
  // 100.000 - 12.000 = 88.000 (saldo não gasto nunca se soma como renda!)
  assert.equal(sim[0].realizedFinalBalance, 88000);

  // Alocar os 8.000 Kz libertados à Meta 'Passaporte'
  const allocRes = applyUnspentAllocation(state, {
    fromMonth: '2026-11',
    amount: 8000,
    targetType: 'goal',
    targetId: 'goal-1',
    targetName: 'Meta: Passaporte',
  });
  assert.equal(allocRes.success, true);
  state = allocRes.nextState;

  // Tentar alocar mais 1.000 Kz deve falhar
  const overAllocRes = applyUnspentAllocation(state, {
    fromMonth: '2026-11',
    amount: 1000,
    targetType: 'emergency',
    targetName: 'Fundo de Emergência',
  });
  assert.equal(overAllocRes.success, false);

  sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: 0,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
  });

  assert.equal(state.goals[0].currentAmount, 8000);
  assert.equal(sim[0].netMonthUnspentAvailable, 0);
  // 88.000 - 8.000 transferido para carteira de metas = 80.000 caixa corrente (zero dupla contagem!)
  assert.equal(sim[0].realizedFinalBalance, 80000);
});

test('Rendimento anual (annual) e separação estrita Previsto vs Realizado', () => {
  const annualIncome = {
    id: 'inc-ann',
    name: 'Subsídio Anual',
    amount: 120000,
    type: 'bonus' as const,
    frequency: 'annual' as const,
    startMonth: '2026-11',
    isRecurring: true,
    active: true,
  };

  assert.equal(isIncomeActiveInMonth(annualIncome, '2026-10'), false);
  assert.equal(isIncomeActiveInMonth(annualIncome, '2026-11'), true);
  assert.equal(isIncomeActiveInMonth(annualIncome, '2026-12'), false);
  assert.equal(isIncomeActiveInMonth(annualIncome, '2027-10'), false);
  assert.equal(isIncomeActiveInMonth(annualIncome, '2027-11'), true);

  // Item 'prevista' não afecta o saldo realizado em caixa
  const state = makeEmptyState('2026-11');
  state.incomes = [annualIncome];
  state.expenses = [
    {
      id: 'exp-prev',
      name: 'Renda prevista',
      category: 'housing',
      recurrence: 'fixa',
      amount: 50000,
      startMonth: '2026-11',
      priority: 'essential',
      isPaused: false,
    },
  ];

  const sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: 10000,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: [],
    emergencyFund: state.emergencyFund,
    debts: [],
    unspentAllocations: [],
    essentialCriteria: state.essentialCriteria,
  });

  // Caixa real mantém 10.000 Kz porque nem o rendimento nem a despesa estão marcados como realizados
  assert.equal(sim[0].realizedFinalBalance, 10000);
  assert.equal(sim[0].totalIncome, 120000);
  assert.equal(sim[0].totalRealizedIncome, 0);
  // Previsão orçamental do mês inclui o planeado: 10.000 + 120.000 - 50.000 = 80.000
  assert.equal(sim[0].finalBalance, 80000);
});

test('Projeções de Metas e Dívidas respeitam referenceMonth e evitam dupla contagem na simulação', () => {
  let state = makeEmptyState('2026-12');
  state.goals = [
    {
      id: 'g-1',
      name: 'Curso',
      category: 'education',
      targetAmount: 60000,
      currentAmount: 20000,
      priority: 'high',
      startMonth: '2026-11',
      monthlyContribution: 20000,
      frequency: 'monthly',
      status: 'in_progress',
    },
  ];
  state.debts = [
    {
      id: 'd-1',
      name: 'Empréstimo Loja',
      creditor: 'Loja X',
      debtCategory: 'personal',
      totalAmount: 100000,
      paidAmount: 40000,
      remainingAmount: 60000,
      monthlyPayment: 30000,
      startMonth: '2026-11',
      status: 'active',
    },
  ];

  // A partir de 2026-12, faltam 40.000 / 20.000 = 2 meses -> 2026-12 e 2027-01 => conclusão 2027-01
  const goalProj = calculateGoalProjection(state.goals[0], undefined, '2026-12');
  assert.equal(goalProj.monthsNeeded, 2);
  assert.equal(goalProj.projectedEndMonth, '2027-01');

  // Dívida: faltam 60.000 / 30.000 = 2 meses -> 2026-12 e 2027-01 => conclusão 2027-01
  const debtProj = calculateDebtProjection(state.debts[0], undefined, '2026-12');
  assert.equal(debtProj.monthsNeeded, 2);
  assert.equal(debtProj.projectedEndMonth, '2027-01');

  // Marcar execução em 2026-12 na Meta não pode somar 2x na simulação
  state = applyGoalExecution(state, 'g-1', '2026-12', 'realizada').nextState;
  state = applyDebtExecution(state, 'd-1', '2026-12', 'realizada').nextState;

  assert.equal(state.goals[0].currentAmount, 40000);
  assert.equal(state.debts[0].paidAmount, 70000);

  const sim = simulateTimeline({
    startMonth: '2026-12',
    monthCount: 2,
    initialBalance: 100000,
    incomes: [],
    expenses: [],
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: [],
    essentialCriteria: state.essentialCriteria,
  });

  // Em 2026-12 acumulado após aporte deve ser 40.000 (não 60.000!)
  assert.equal(sim[0].goalsContributions[0].accumulatedAfter, 40000);
  // Em 2027-01 completa 60.000
  assert.equal(sim[1].goalsContributions[0].accumulatedAfter, 60000);
  // Em 2026-12 saldo restante da dívida deve ser 30.000 (100.000 - 70.000)
  assert.equal(sim[0].debtsPayments[0].remainingAfter, 30000);
  assert.equal(sim[1].debtsPayments[0].remainingAfter, 0);
});

test('Estorno (applyLedgerReversal) e protecção contra levantamentos/reembolsos inválidos', () => {
  let state = makeEmptyState('2026-11');
  state.goals = [
    {
      id: 'g-rev',
      name: 'Passaporte',
      category: 'documents',
      targetAmount: 50000,
      currentAmount: 10000,
      priority: 'essential',
      startMonth: '2026-11',
      monthlyContribution: 10000,
      frequency: 'monthly',
      status: 'in_progress',
      movements: [],
    },
  ];

  // Levantamento acima do acumulado deve falhar
  const invalidW = applyGoalManualMovement(state, 'g-rev', 'withdrawal', 15000, '2026-11');
  assert.equal(invalidW.success, false);

  // Depósito manual de 15.000 Kz + Estorno explícito deve restaurar 10.000 Kz
  const dep = applyGoalManualMovement(state, 'g-rev', 'deposit', 15000, '2026-11', 'Teste depósito');
  assert.equal(dep.success, true);
  assert.equal(dep.nextState.goals[0].currentAmount, 25000);
  assert.ok(dep.createdLedgerId);

  const rev = applyLedgerReversal(dep.nextState, dep.createdLedgerId!, 'Erro de lançamento');
  assert.equal(rev.success, true);
  assert.equal(rev.nextState.goals[0].currentAmount, 10000);
  assert.equal(rev.nextState.ledger[0].type, 'reversal');
});

test('Migração v2 -> v3 com relatório de inconsistências, Backup com Checksum e Autenticação PIN', async () => {
  const legacyV2Raw = {
    version: 2,
    selectedMonth: '2026-11',
    incomes: [{ id: 'i1', name: 'Salário', amount: 250000, type: 'salary_main', frequency: 'monthly', startMonth: '2026-11', isRecurring: true, active: true }],
    expenses: [],
    goals: [{ id: 'g1', name: 'Teste', category: 'other', targetAmount: 20000, currentAmount: -500, priority: 'low', startMonth: '2026-11', monthlyContribution: 5000, frequency: 'monthly', status: 'in_progress' }],
    debts: [{ id: 'd1', name: 'Dívida X', creditor: 'Credor', totalAmount: 50000, paidAmount: 60000, remainingAmount: -10000, monthlyPayment: 10000, startMonth: '2026-11', status: 'active' }],
    emergencyFund: { targetMonths: 3, currentBalance: -100, monthlyContribution: 10000, startMonth: '2026-11', transactions: [] },
  };

  const migrated = migrateAndValidateState(legacyV2Raw, 2);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.goals[0].currentAmount, 0);
  assert.equal(migrated.debts[0].paidAmount, 50000);
  assert.equal(migrated.debts[0].remainingAmount, 0);
  assert.equal(migrated.emergencyFund.currentBalance, 0);
  assert.ok(migrated.migrationReport);
  assert.ok(migrated.migrationReport.fixedInconsistencies.length >= 2);

  // Backup export/import checksum integrity
  const backupStr = createBackupString(migrated);
  const validImport = parseAndValidateBackup(backupStr);
  assert.equal(validImport.valid, true);

  const tampered = backupStr.replace('250000', '999999');
  const invalidImport = parseAndValidateBackup(tampered);
  assert.equal(invalidImport.valid, false);

  // Offline PIN hashing & verification
  const salt = generateSalt();
  const hash = await hashPin('4829', salt);
  assert.equal(await verifyPin('4829', hash, salt), true);
  assert.equal(await verifyPin('0000', hash, salt), false);
});

test('Contas & Bancos: Entrada no BAI, Transferência BAI -> Atlântico, Saída no Atlântico e rejeição por saldo insuficiente', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 50000, createdAt: '2026-11-01T00:00:00Z' },
    { id: 'acc-atl', name: 'Banco Atlântico', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.incomes = [
    {
      id: 'inc-bai',
      name: 'Salário',
      amount: 200000,
      type: 'salary_main',
      frequency: 'monthly',
      startMonth: '2026-11',
      isRecurring: true,
      accountId: 'acc-bai',
      active: true,
    },
  ];
  state.expenses = [
    {
      id: 'exp-atl',
      name: 'Renda',
      category: 'housing',
      recurrence: 'fixa',
      amount: 80000,
      startMonth: '2026-11',
      priority: 'essential',
      isPaused: false,
      accountId: 'acc-atl',
    },
  ];

  // Receber 200.000 no BAI -> BAI fica 250.000
  state = applyIncomeExecution(state, 'inc-bai', '2026-11', 'realizada').nextState;

  // Transferência acima do saldo no BAI deve falhar
  const overTransfer = applyAccountTransfer(state, {
    fromAccountId: 'acc-bai',
    toAccountId: 'acc-atl',
    amount: 300000,
    date: '2026-11-05',
  });
  assert.equal(overTransfer.success, false);

  // Transferir 100.000 BAI -> Atlântico -> BAI 150.000, Atlântico 100.000
  const okTransfer = applyAccountTransfer(state, {
    fromAccountId: 'acc-bai',
    toAccountId: 'acc-atl',
    amount: 100000,
    date: '2026-11-05',
    notes: 'Provisão renda',
  });
  assert.equal(okTransfer.success, true);
  state = okTransfer.nextState;

  // Pagar 80.000 no Atlântico -> Atlântico fica 20.000
  state = applyExpenseExecution(state, 'exp-atl', '2026-11', 'realizada').nextState;

  const accSummary = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance
  );
  const bai = accSummary.accounts.find((a) => a.account.id === 'acc-bai')!;
  const atl = accSummary.accounts.find((a) => a.account.id === 'acc-atl')!;

  assert.equal(bai.personalCashBalance, 150000);
  assert.equal(atl.personalCashBalance, 20000);
  assert.equal(accSummary.totalPersonalInAccounts, 170000);
});

test('Mistura de donos na mesma conta: BAI guarda Caixa Pessoal + Reservas (Metas/FE) + Custódia João sem contaminar Património Pessoal', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.incomes = [
    {
      id: 'inc-1',
      name: 'Salário',
      amount: 300000,
      type: 'salary_main',
      frequency: 'monthly',
      startMonth: '2026-11',
      isRecurring: true,
      accountId: 'acc-bai',
      active: true,
    },
  ];
  state.goals = [
    {
      id: 'g-bai',
      name: 'Passaporte',
      category: 'documents',
      targetAmount: 100000,
      currentAmount: 0,
      priority: 'high',
      startMonth: '2026-11',
      monthlyContribution: 40000,
      frequency: 'monthly',
      status: 'in_progress',
      accountId: 'acc-bai',
      movements: [],
    },
  ];
  state.emergencyFund.monthlyContribution = 30000;
  state.emergencyFund.accountId = 'acc-bai';
  state.thirdPartyPeople = [{ id: 'tp-joao', name: 'João', createdAt: '2026-11-01T00:00:00Z' }];

  state = applyIncomeExecution(state, 'inc-1', '2026-11', 'realizada').nextState;
  state = applyGoalExecution(state, 'g-bai', '2026-11', 'realizada').nextState;
  state = applyEmergencyExecution(state, '2026-11', 'realizada').nextState;
  state = applyThirdPartyMovement(state, {
    personId: 'tp-joao',
    type: 'receipt',
    amount: 120000,
    date: '2026-11-10',
    responsibleName: 'Titular',
    reason: 'Custódia João no BAI',
    accountId: 'acc-bai',
  }).nextState;

  const accSummary = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance
  );
  const bai = accSummary.accounts.find((a) => a.account.id === 'acc-bai')!;

  // No BAI: 230.000 caixa pessoal + 70.000 reservas (40k meta + 30k FE) + 120.000 João = 420.000 físico
  assert.equal(bai.personalCashBalance, 230000);
  assert.equal(bai.personalReservesBalance, 70000);
  assert.equal(bai.personalTotalBalance, 300000);
  assert.equal(bai.thirdPartyTotalBalance, 120000);
  assert.equal(bai.totalPhysicalBalance, 420000);

  const sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: 0,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: [],
    essentialCriteria: state.essentialCriteria,
  });
  const tpSummary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  const loansSummary = computeLoansSummary(state.loans);
  const exec = computeExecutivePatrimonySummary({
    realizedPersonalCashBeforeLoans: sim[0].realizedFinalBalance,
    emergencyFundBalance: state.emergencyFund.currentBalance,
    goals: state.goals,
    debts: state.debts,
    thirdPartySummary: tpSummary,
    loansSummary,
  });

  // Património líquido pessoal exclui totalmente os 120.000 de João
  assert.equal(exec.personalNetWorth, 300000);
  assert.equal(exec.thirdPartyCustodyTotal, 120000);
});

test('Empréstimo Interno entre contas (Maria BAI -> Carlos Atlântico), reembolso parcial e estorno em cascata', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
    { id: 'acc-atl', name: 'Banco Atlântico', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.thirdPartyPeople = [
    { id: 'tp-maria', name: 'Maria', createdAt: '2026-11-01T00:00:00Z' },
    { id: 'tp-carlos', name: 'Carlos', createdAt: '2026-11-01T00:00:00Z' },
  ];

  // Maria tem 100.000 Kz no Banco BAI
  state = applyThirdPartyMovement(state, {
    personId: 'tp-maria',
    type: 'receipt',
    amount: 100000,
    date: '2026-11-01',
    responsibleName: 'Titular',
    reason: 'Depósito Maria BAI',
    accountId: 'acc-bai',
  }).nextState;

  // Emprestar 60.000 Kz de Maria (BAI) para Carlos (Atlântico)
  const createRes = applyCreateLoan(state, {
    direction: 'granted',
    partyName: 'Carlos',
    counterpartyType: 'internal',
    counterpartyPersonId: 'tp-carlos',
    originAccountId: 'acc-bai',
    destinationAccountId: 'acc-atl',
    fundingSource: 'third_party',
    fundingPersonId: 'tp-maria',
    authorizationNote: 'Maria autorizou empréstimo para Carlos',
    principalAmount: 60000,
    loanDate: '2026-11-05',
  });
  assert.equal(createRes.success, true);
  state = createRes.nextState;

  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-maria', state.ledger), 40000);
  assert.equal(getPersonBalanceInAccount('acc-atl', 'tp-carlos', state.ledger), 60000);
  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-carlos', state.ledger), 0);

  const loanId = state.loans[0].id;

  // Tentar reembolsar tirando do BAI onde Carlos tem 0 deve falhar
  const invalidRepay = applyLoanRepayment(
    state,
    loanId,
    20000,
    '2026-11-10',
    'Tentativa conta errada',
    { sourceAccountId: 'acc-bai', destinationAccountId: 'acc-bai' }
  );
  assert.equal(invalidRepay.success, false);

  // Reembolso parcial válido: 25.000 de Carlos (Atlântico) -> Maria (BAI)
  const repayRes = applyLoanRepayment(
    state,
    loanId,
    25000,
    '2026-11-12',
    'Devolução parcial',
    { sourceAccountId: 'acc-atl', destinationAccountId: 'acc-bai' }
  );
  assert.equal(repayRes.success, true);
  state = repayRes.nextState;

  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-maria', state.ledger), 65000);
  assert.equal(getPersonBalanceInAccount('acc-atl', 'tp-carlos', state.ledger), 35000);
  assert.equal(state.loans[0].paidOrRecoveredAmount, 25000);

  // Estorno em cascata do pagamento repõe os saldos anteriores (Maria BAI 40.000, Carlos Atlântico 60.000)
  const repayLedgerId = repayRes.createdLedgerId!;
  const revRepay = applyLedgerReversal(state, repayLedgerId, 'Estorno pagamento');
  assert.equal(revRepay.success, true);
  state = revRepay.nextState;

  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-maria', state.ledger), 40000);
  assert.equal(getPersonBalanceInAccount('acc-atl', 'tp-carlos', state.ledger), 60000);
  assert.equal(state.loans[0].paidOrRecoveredAmount, 0);

  // Estorno em cascata do empréstimo original restaura 100.000 para Maria no BAI e 0 para Carlos
  const loanLedgerId = state.loans[0].ledgerEntryId!;
  const revLoan = applyLedgerReversal(state, loanLedgerId, 'Cancelamento empréstimo');
  assert.equal(revLoan.success, true);
  state = revLoan.nextState;

  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-maria', state.ledger), 100000);
  assert.equal(getPersonBalanceInAccount('acc-atl', 'tp-carlos', state.ledger), 0);
  assert.equal(state.loans[0].status, 'reversed');
});

test('Empréstimo Recebido Interno (Pedro custódia BAI -> Caixa Pessoal Atlântico) mantém Património Líquido Pessoal inalterado e preserva histórico após remover conta', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
    { id: 'acc-atl', name: 'Banco Atlântico', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.thirdPartyPeople = [
    { id: 'tp-pedro', name: 'Pedro', createdAt: '2026-11-01T00:00:00Z' },
  ];

  state = applyThirdPartyMovement(state, {
    personId: 'tp-pedro',
    type: 'receipt',
    amount: 100000,
    date: '2026-11-02',
    responsibleName: 'Titular',
    reason: 'Guarda Pedro',
    accountId: 'acc-bai',
  }).nextState;

  const recLoan = applyCreateLoan(state, {
    direction: 'received',
    partyName: 'Pedro',
    counterpartyType: 'internal',
    counterpartyPersonId: 'tp-pedro',
    originAccountId: 'acc-bai',
    destinationAccountId: 'acc-atl',
    fundingSource: 'personal',
    principalAmount: 60000,
    loanDate: '2026-11-05',
  });
  assert.equal(recLoan.success, true);
  state = recLoan.nextState;

  const tpSummary = computeThirdPartySummary(state.thirdPartyPeople, state.thirdPartyMovements);
  const loansSummary = computeLoansSummary(state.loans);
  const exec = computeExecutivePatrimonySummary({
    realizedPersonalCashBeforeLoans: 0,
    emergencyFundBalance: 0,
    goals: [],
    debts: [],
    thirdPartySummary: tpSummary,
    loansSummary,
  });

  // Nunca cria dívida falsa em state.debts e mantém Património Líquido em 0
  assert.equal(state.debts.length, 0);
  assert.equal(exec.personalCashAvailable, 60000);
  assert.equal(exec.receivedLoansOwedTotal, 60000);
  assert.equal(exec.personalNetWorth, 0);
  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-pedro', state.ledger), 40000);

  // Remover Banco BAI preserva o histórico auditável como "(Conta removida)"
  const stateWithoutBai: AppState = {
    ...state,
    accounts: state.accounts.filter((a) => a.id !== 'acc-bai'),
  };
  const accSummaryAfterDelete = computeAccountsSummary(
    stateWithoutBai.accounts,
    stateWithoutBai.ledger,
    stateWithoutBai.thirdPartyPeople,
    stateWithoutBai.initialBaselineBalance
  );
  assert.equal(accSummaryAfterDelete.deletedAccountsSummaries.length, 1);
  assert.equal(
    accSummaryAfterDelete.deletedAccountsSummaries[0].account.name,
    'Banco BAI (Conta removida)'
  );
  assert.equal(accSummaryAfterDelete.deletedAccountsSummaries[0].thirdPartyTotalBalance, 40000);
});

test('Valores arbitrários em Kwanzas (100 Kz, 101 Kz) e crédito imediato de rendimento no banco', () => {
  assert.equal(roundKz(100), 100);
  assert.equal(roundKz(101), 101);

  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.incomes = [
    {
      id: 'inc-101',
      name: 'Biscate',
      amount: 101,
      type: 'side_job',
      frequency: 'one_time',
      startMonth: '2026-11',
      isRecurring: false,
      accountId: 'acc-bai',
      active: true,
    },
  ];

  const incRes = applyIncomeExecution(state, 'inc-101', '2026-11', 'realizada');
  assert.equal(incRes.success, true);
  state = incRes.nextState;

  const accSum = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance,
    state.subAccounts
  );
  const bai = accSum.accounts.find((a) => a.account.id === 'acc-bai')!;
  assert.equal(bai.personalCashBalance, 101);
});

test('Subcontas por Objectivos: entrada no BAI, bloqueio de saída > saldo, gasto com despesa automática sem dupla contagem, estorno e encerramento', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 2000, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.subAccounts = [
    {
      id: 'sub-passeio',
      name: 'Passeio',
      category: 'leisure',
      balance: 0,
      accountId: 'acc-bai',
      createdAt: '2026-11-01T00:00:00Z',
    },
  ];

  // 1) Depositar 1.000 Kz do Banco BAI para subconta Passeio
  const depRes = applySubAccountDeposit(state, {
    subAccountId: 'sub-passeio',
    amount: 1000,
    date: '2026-11-10',
    accountId: 'acc-bai',
    reason: 'Reserva para fim de semana',
  });
  assert.equal(depRes.success, true);
  state = depRes.nextState;

  assert.equal(state.subAccounts[0].balance, 1000);
  assert.equal(getSubAccountBalanceInAccount('acc-bai', 'sub-passeio', state.ledger), 1000);

  let accSum = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance,
    state.subAccounts
  );
  let bai = accSum.accounts.find((a) => a.account.id === 'acc-bai')!;
  assert.equal(bai.personalCashBalance, 1000);
  assert.equal(bai.personalSubAccountsBalance, 1000);
  assert.equal(bai.personalTotalBalance, 2000);

  // 2) Tentar saída superior ao saldo (1.001 Kz > 1.000 Kz) deve ser rejeitada
  const overSpend = applySubAccountWithdrawal(state, {
    subAccountId: 'sub-passeio',
    amount: 1001,
    date: '2026-11-11',
    accountId: 'acc-bai',
    expenseCategory: 'leisure',
    reason: 'Excesso',
  });
  assert.equal(overSpend.success, false);
  assert.equal(state.subAccounts[0].balance, 1000);

  // 3) Gasto válido de 400 Kz cria despesa realizada automática sem descontar 2x da caixa pessoal
  const spendRes = applySubAccountWithdrawal(state, {
    subAccountId: 'sub-passeio',
    amount: 400,
    date: '2026-11-12',
    accountId: 'acc-bai',
    expenseCategory: 'leisure',
    reason: 'Bilhetes cinema',
  });
  assert.equal(spendRes.success, true);
  state = spendRes.nextState;

  assert.equal(state.subAccounts[0].balance, 600);
  assert.equal(state.expenses.length, 1);
  assert.equal(state.expenses[0].subAccountId, 'sub-passeio');
  assert.equal(state.expenses[0].amount, 400);

  const sim = simulateTimeline({
    startMonth: '2026-11',
    monthCount: 1,
    initialBalance: 2000,
    incomes: state.incomes,
    expenses: state.expenses,
    goals: state.goals,
    emergencyFund: state.emergencyFund,
    debts: state.debts,
    unspentAllocations: state.unspentAllocations,
    essentialCriteria: state.essentialCriteria,
    ledger: state.ledger,
  });
  // Saldo livre em personal_cash mantém 1.000 Kz (apenas a entrada de 1.000 Kz saiu de personal_cash)
  assert.equal(sim[0].realizedFinalBalance, 1000);
  assert.equal(sim[0].totalRealizedExpenses, 400);

  // 4) Estorno da saída devolve 400 Kz à subconta e remove a despesa automática
  const spendLedgerId = spendRes.createdLedgerId!;
  const revSpend = applyLedgerReversal(state, spendLedgerId, 'Compra cancelada');
  assert.equal(revSpend.success, true);
  state = revSpend.nextState;
  assert.equal(state.subAccounts[0].balance, 1000);
  assert.equal(state.expenses.length, 0);

  // 5) Eliminar subconta devolve saldo remanescente ao caixa pessoal do BAI
  const delSub = applyDeleteSubAccount(state, 'sub-passeio');
  assert.equal(delSub.success, true);
  state = delSub.nextState;
  assert.equal(state.subAccounts.length, 0);

  accSum = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance,
    state.subAccounts
  );
  bai = accSum.accounts.find((a) => a.account.id === 'acc-bai')!;
  assert.equal(bai.personalCashBalance, 2000);
  assert.equal(bai.personalSubAccountsBalance, 0);
});

test('Eliminação segura de Empréstimo e Conta de Terceiros (com rollback em cascata)', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 0, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.thirdPartyPeople = [
    { id: 'tp-ana', name: 'Ana', createdAt: '2026-11-01T00:00:00Z' },
  ];

  // Ana deposita 50.000 Kz no BAI
  state = applyThirdPartyMovement(state, {
    personId: 'tp-ana',
    type: 'receipt',
    amount: 50000,
    date: '2026-11-01',
    responsibleName: 'Titular',
    reason: 'Guarda Ana',
    accountId: 'acc-bai',
  }).nextState;

  // Empréstimo concedido externo financiado por Ana (20.000 Kz)
  const loanRes = applyCreateLoan(state, {
    direction: 'granted',
    partyName: 'Bruno',
    fundingSource: 'third_party',
    fundingPersonId: 'tp-ana',
    originAccountId: 'acc-bai',
    principalAmount: 20000,
    loanDate: '2026-11-05',
  });
  assert.equal(loanRes.success, true);
  state = loanRes.nextState;

  // Tentar eliminar Ana enquanto o empréstimo está activo deve ser bloqueado
  const blockedDeletePerson = applyDeleteThirdPartyPerson(state, 'tp-ana');
  assert.equal(blockedDeletePerson.success, false);

  // Eliminar empréstimo deve repor custódia de Ana para 50.000 Kz e remover o empréstimo
  const delLoanRes = applyDeleteLoan(state, state.loans[0].id);
  assert.equal(delLoanRes.success, true);
  state = delLoanRes.nextState;
  assert.equal(state.loans.length, 0);
  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-ana', state.ledger), 50000);

  // Agora eliminar a conta de terceiro Ana funciona e limpa movimentos + saldo no banco
  const delPersonRes = applyDeleteThirdPartyPerson(state, 'tp-ana');
  assert.equal(delPersonRes.success, true);
  state = delPersonRes.nextState;
  assert.equal(state.thirdPartyPeople.length, 0);
  assert.equal(state.thirdPartyMovements.length, 0);
  assert.equal(getPersonBalanceInAccount('acc-bai', 'tp-ana', state.ledger), 0);
});

test('Fundo de Emergência: edição de transacção, eliminação segura e redefinição directa de saldo', () => {
  let state = makeEmptyState('2026-11');
  state.accounts = [
    { id: 'acc-bai', name: 'Banco BAI', type: 'bank', initialBalance: 100000, createdAt: '2026-11-01T00:00:00Z' },
  ];
  state.emergencyFund.accountId = 'acc-bai';

  // 1) Depósito manual de 30.000 Kz
  const dep = applyEmergencyManualTransaction(state, 'deposit', 30000, 'Reserva inicial', '2026-11', 'acc-bai');
  assert.equal(dep.success, true);
  state = dep.nextState;
  assert.equal(state.emergencyFund.currentBalance, 30000);

  const txId = state.emergencyFund.transactions[0].id;

  // 2) Editar transacção para 45.000 Kz
  const upd = applyUpdateEmergencyTransaction(state, txId, {
    type: 'deposit',
    amount: 45000,
    reason: 'Reserva corrigida',
    month: '2026-11',
    accountId: 'acc-bai',
  });
  assert.equal(upd.success, true);
  state = upd.nextState;
  assert.equal(state.emergencyFund.currentBalance, 45000);
  assert.equal(state.emergencyFund.transactions[0].reason, 'Reserva corrigida');

  // 3) Eliminar transacção repõe saldo a 0 Kz
  const del = applyDeleteEmergencyTransaction(state, txId);
  assert.equal(del.success, true);
  state = del.nextState;
  assert.equal(state.emergencyFund.currentBalance, 0);
  assert.equal(state.emergencyFund.transactions.length, 0);

  // 4) Redefinir saldo directamente para 75.500 Kz e meta personalizada 300.000 Kz
  const red = applyRedefineEmergencyFund(state, {
    currentBalance: 75500,
    customTargetAmount: 300000,
    monthlyContribution: 15000,
    accountId: 'acc-bai',
  });
  assert.equal(red.success, true);
  state = red.nextState;
  assert.equal(state.emergencyFund.currentBalance, 75500);
  assert.equal(state.emergencyFund.customTargetAmount, 300000);
  assert.equal(state.emergencyFund.monthlyContribution, 15000);

  const accSum = computeAccountsSummary(
    state.accounts,
    state.ledger,
    state.thirdPartyPeople,
    state.initialBaselineBalance,
    state.subAccounts
  );
  const bai = accSum.accounts.find((a) => a.account.id === 'acc-bai')!;
  assert.equal(bai.personalReservesBalance, 75500);
});


