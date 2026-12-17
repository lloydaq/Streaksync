// The one class component (Module 2: React classes). React still needs a class for an error
// boundary, because only classes have componentDidCatch / getDerivedStateFromError.
import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Something broke while rendering:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid min-h-screen place-items-center bg-bg p-6 text-fg">
          <div className="max-w-md rounded-xl border border-line bg-surface p-6 text-center">
            <h1 className="mb-2 text-xl font-semibold">Something went wrong</h1>
            <p className="mb-4 text-sm text-muted">{this.state.error.message}</p>
            <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white" onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
