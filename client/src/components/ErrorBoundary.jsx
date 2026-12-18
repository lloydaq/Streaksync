// The one class component (Module 2: React classes). React still needs a class for an error
// boundary, because only classes have componentDidCatch / getDerivedStateFromError.
import { Component } from 'react';
import { dismissSplash } from '../lib/splash.js';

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
    dismissSplash(); // never leave the splash covering the error
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid min-h-screen place-items-center bg-bg p-6 text-fg">
          <div className="panel w-full max-w-md text-center">
            <h1 className="mb-2 text-xl font-semibold">Something went wrong</h1>
            <p className="mb-5 text-sm text-muted">{this.state.error.message}</p>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
