import { ErrorState } from "@/components/ErrorState";
import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Global UI error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[var(--color-page)] px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <ErrorState
              title="Something broke in the interface"
              description="The page hit an unexpected rendering issue. Refresh the page to try again."
            />
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
