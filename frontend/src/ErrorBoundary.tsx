import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  fallbackRender?: (error: Error, reset: () => void) => ReactNode;
  onReset?: () => void;
  componentName?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    console.error(`[ErrorBoundary] Caught error in ${this.props.componentName || 'component'}:`, error, errorInfo);
  }

  resetError = () => {
    this.props.onReset?.();
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallbackRender && this.state.error) {
        return this.props.fallbackRender(this.state.error, this.resetError);
      }
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const componentLabel = this.props.componentName
        ? `Error in ${this.props.componentName}`
        : 'Application Error Encountered';

      return (
        <div className="min-h-[140px] p-6 m-4 bg-red-50 border border-red-200 rounded-xl shadow-sm text-red-900 flex flex-col justify-between">
          <div className="flex items-start space-x-3">
            <div className="p-2 bg-red-100 rounded-lg shrink-0">
              <AlertTriangle className="w-5 h-5 text-red-600" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-bold text-red-800">{componentLabel}</h3>
              <p className="text-xs text-red-700 mt-1 font-mono break-words">
                {this.state.error?.message || 'An unexpected runtime error occurred.'}
              </p>
              {this.state.error?.stack && (
                <details className="mt-2 text-[11px] text-red-600 cursor-pointer">
                  <summary className="font-semibold select-none hover:underline">
                    View Technical Call Stack
                  </summary>
                  <pre className="mt-1.5 p-2 bg-red-100/60 rounded text-[10px] font-mono whitespace-pre-wrap max-h-40 overflow-y-auto border border-red-200">
                    {this.state.error.stack}
                  </pre>
                </details>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-red-200 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={this.resetError}
              className="px-3 py-1.5 bg-white border border-red-300 hover:bg-red-100/50 text-red-800 rounded-lg text-xs font-medium flex items-center space-x-1.5 transition shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Component</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-medium flex items-center space-x-1.5 transition shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
