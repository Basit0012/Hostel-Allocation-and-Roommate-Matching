import React from 'react';
import { ErrorState } from '../common/Feedback';

interface ErrorBoundaryProps {
  /** A change of page clears the failure. */
  resetKey: string;
  children: React.ReactNode;
}

/** Keeps the menu usable when a page fails to render, or its files are gone after an update. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page pt-10">
        <ErrorState
          title="This page could not be shown"
          message="Nothing you saved is lost. Reload the page to continue."
          onRetry={() => window.location.reload()}
        />
      </div>
    );
  }
}
