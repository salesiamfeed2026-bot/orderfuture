import React from 'react';
import { CuteIcon } from './CuteIcons';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error) {
        displayMsg = `${parsed.error}${parsed.operationType ? ` (${parsed.operationType})` : ''}`;
      }
    } catch {
      // Keep raw error message
    }
    return { hasError: true, message: displayMsg };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl glass-card-rose p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-200">
              <CuteIcon name="error" size={32} ambient />
              <h1 className="font-headline text-headline-md">เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล</h1>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[46px] w-full rounded-2xl cta-animated-gradient text-white font-label text-label-lg font-bold shadow-md"
            >
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
