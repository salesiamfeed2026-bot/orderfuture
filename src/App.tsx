import React from 'react';
import { CustomerConfirm } from './components/CustomerConfirm';
import { DailySurplus } from './components/DailySurplus';
import { DarkLampLogin } from './components/DarkLampLogin';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { PreorderDesktop } from './components/PreorderDesktop';
import { PreorderHub } from './components/PreorderHub';
import { SystemSettings } from './components/SystemSettings';
import { AppProvider, useAppStore } from './store/useAppStore';

const ScreenRouter: React.FC = () => {
  const { screen } = useAppStore();

  switch (screen) {
    case 'login':
      return <DarkLampLogin />;
    case 'home':
      return <HomeView />;
    case 'preorder-hub':
      return <PreorderHub />;
    case 'preorder-desktop':
      return <PreorderDesktop />;
    case 'daily-surplus':
      return <DailySurplus />;
    case 'customer-confirm':
      return <CustomerConfirm />;
    case 'settings':
      return <SystemSettings />;
    default:
      return <DarkLampLogin />;
  }
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ScreenRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
