import React from 'react';
import { MotionConfig } from 'motion/react';
import { AppShell } from './components/AppShell';
import { CustomerConfirm } from './components/CustomerConfirm';
import { DailyControl } from './components/DailyControl';
import { DailySurplus } from './components/DailySurplus';
import { DarkLampLogin } from './components/DarkLampLogin';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { PreorderDesktop } from './components/PreorderDesktop';
import { PreorderHub } from './components/PreorderHub';
import { SystemSettings } from './components/SystemSettings';
import { WorkModeSelector } from './components/WorkModeSelector';
import { AppProvider, useAppStore } from './store/useAppStore';

const ScreenRouter: React.FC = () => {
  const { screen } = useAppStore();

  if (screen === 'login') {
    return <DarkLampLogin />;
  }

  if (screen === 'mode-select') {
    return <WorkModeSelector />;
  }

  let content: React.ReactNode;
  switch (screen) {
    case 'home':
      content = <HomeView />;
      break;
    case 'daily-control':
      content = <DailyControl />;
      break;
    case 'preorder-hub':
      content = <PreorderHub />;
      break;
    case 'preorder-desktop':
      content = <PreorderDesktop />;
      break;
    case 'daily-surplus':
      content = <DailySurplus />;
      break;
    case 'customer-confirm':
      content = <CustomerConfirm />;
      break;
    case 'settings':
      content = <SystemSettings />;
      break;
    default:
      content = <HomeView />;
  }

  return <AppShell>{content}</AppShell>;
};

export default function App() {
  return (
    <MotionConfig reducedMotion="never">
      <ErrorBoundary>
        <AppProvider>
          <ScreenRouter />
        </AppProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
