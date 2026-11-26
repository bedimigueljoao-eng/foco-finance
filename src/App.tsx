/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { FinanceProvider } from './context/FinanceContext';
import { Sidebar, NavTab } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { MobileNav } from './components/layout/MobileNav';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { PINLockOverlay } from './components/common/PINLockOverlay';

import { DashboardView } from './components/dashboard/DashboardView';
import { IncomesView } from './components/incomes/IncomesView';
import { ExpensesView } from './components/expenses/ExpensesView';
import { GoalsView } from './components/goals/GoalsView';
import { DebtsView } from './components/debts/DebtsView';
import { EmergencyFundView } from './components/emergency/EmergencyFundView';
import { MonthlyPlanningView } from './components/planning/MonthlyPlanningView';
import { SimulatorView } from './components/simulator/SimulatorView';
import { ReportsView } from './components/reports/ReportsView';
import { ThirdPartiesView } from './components/thirdparties/ThirdPartiesView';
import { LoansView } from './components/loans/LoansView';
import { SubAccountsView } from './components/subaccounts/SubAccountsView';
import { AccountsView } from './components/accounts/AccountsView';

function MainLayout() {
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const navigateToTab = (tab: NavTab, accountId?: string) => {
    setSelectedAccountId(accountId || null);
    setCurrentTab(tab);
  };

  const renderActiveView = () => {
    switch (currentTab) {
      case 'dashboard':
        return <DashboardView onNavigateTab={navigateToTab} />;
      case 'accounts':
        return (
          <AccountsView
            initialSelectedAccountId={selectedAccountId}
            onClearInitialSelection={() => setSelectedAccountId(null)}
          />
        );
      case 'subaccounts':
        return <SubAccountsView />;
      case 'incomes':
        return <IncomesView />;
      case 'expenses':
        return <ExpensesView />;
      case 'goals':
        return <GoalsView />;
      case 'debts':
        return <DebtsView />;
      case 'loans':
        return <LoansView />;
      case 'third_parties':
        return <ThirdPartiesView />;
      case 'emergency':
        return <EmergencyFundView />;
      case 'planning':
        return <MonthlyPlanningView />;
      case 'simulator':
        return <SimulatorView />;
      case 'reports':
        return <ReportsView />;
      default:
        return <DashboardView onNavigateTab={navigateToTab} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row antialiased text-slate-900 dark:text-slate-100 transition-colors">
      {/* Offline PIN Lock Screen */}
      <PINLockOverlay />

      {/* Offline Status Warning */}
      <OfflineIndicator />

      {/* Desktop Sidebar */}
      <Sidebar currentTab={currentTab} onSelectTab={(tab) => setCurrentTab(tab)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-8">
        <Header onToggleMobileMenu={() => setIsMobileDrawerOpen(true)} />

        <main className="flex-1 px-3.5 py-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-in fade-in duration-200">
          {renderActiveView()}
        </main>
      </div>

      {/* Mobile Bottom Navigation & Drawer */}
      <MobileNav
        currentTab={currentTab}
        onSelectTab={(tab) => setCurrentTab(tab)}
        isOpenDrawer={isMobileDrawerOpen}
        onOpenDrawer={() => setIsMobileDrawerOpen(true)}
        onCloseDrawer={() => setIsMobileDrawerOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <FinanceProvider>
      <MainLayout />
    </FinanceProvider>
  );
}
