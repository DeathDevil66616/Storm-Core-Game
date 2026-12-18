import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode | ((reset: () => void, error: Error | null) => React.ReactNode);
  title?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[StormCore ErrorBoundary]', error, info);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      if (typeof this.props.fallback === 'function') {
        return this.props.fallback(this.handleReset, this.state.error);
      }
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      return (
        <div className="fixed inset-0 z-[9998] bg-[#090705] text-stone-100 flex items-center justify-center p-6 select-none">
          <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-stone-950/95 p-6 shadow-2xl text-center space-y-4">
            <h2 className="text-lg font-bold text-amber-200">
              {this.props.title || 'Não foi possível carregar esta tela'}
            </h2>
            <p className="text-sm text-stone-400">
              Ocorreu uma falha inesperada durante a inicialização gráfica. Você pode tentar novamente ou recarregar o jogo.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Tentar Novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-sm font-semibold border border-stone-700 transition-colors cursor-pointer"
              >
                Recarregar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
