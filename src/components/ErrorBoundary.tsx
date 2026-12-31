import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Last line of defence: if malformed data or a rendering bug throws, show a
 * friendly recovery screen instead of a blank white page.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('DentalisFolio crashed:', error, info);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-[#F6F8F7] p-6 text-slate-900"
      >
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-extrabold">حدث خطأ غير متوقع في العرض</h1>
          <p className="text-sm text-slate-600">
            An unexpected error occurred while rendering DentalisFolio. Reload the page to try again.
          </p>
          {this.state.message && (
            <p
              dir="ltr"
              className="rounded-xl bg-slate-100 px-3 py-2 font-mono text-xs text-slate-600"
            >
              {this.state.message}
            </p>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-[#0D5C53] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#09423C]"
          >
            إعادة تحميل الصفحة / Reload
          </button>
        </div>
      </div>
    );
  }
}
