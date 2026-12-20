import { Component, type ReactNode } from 'react';

const RETRY_KEY = 'crashRetryAt';

/** Catches a screen that fails to draw. It reloads once by itself, then shows what went wrong instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(error);
    try {
      const last = Number(sessionStorage.getItem(RETRY_KEY) ?? 0);
      if (Date.now() - last > 30000) {
        sessionStorage.setItem(RETRY_KEY, String(Date.now()));
        window.location.reload();
      }
    } catch {
      /* storage unavailable: the message below is shown */
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="signin">
        <div className="card narrow">
          <h1>Something went wrong</h1>
          <p>The page could not be drawn. Reloading usually fixes it.</p>
          <p className="error" role="alert">{this.state.error.message}</p>
          <button className="accent" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
