import React from 'react';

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
          <div className="max-w-md w-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-2 border-brand-red p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2 text-brand-red dark:text-dark-primary">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                error
              </span>
              <h1 className="font-headline text-headline-md">เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล</h1>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full rounded-md bg-brand-red text-light-on-primary-container font-label text-label-lg"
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
