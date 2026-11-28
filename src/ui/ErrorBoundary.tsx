import { Component, type ReactNode } from 'react';
import { useI18n } from './i18n/I18nProvider';

// S2 (NFR-REL-003): render errors AND uncaught async errors land here instead of a blank window.
// A separate flag, not truthiness: `reject()` / `throw null` must still reach S2.
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: unknown }> {
  state = { hasError: false, error: undefined as unknown };
  static getDerivedStateFromError(error: unknown) { return { hasError: true, error }; }

  // ErrorEvents without an Error object are browser notices (e.g. "ResizeObserver loop completed…")
  // or third-party script noise, not app crashes.
  private onError = (e: ErrorEvent) => { if (e.error != null) this.setState({ hasError: true, error: e.error }); };
  private onRejection = (e: PromiseRejectionEvent) => this.setState({ hasError: true, error: e.reason });
  componentDidMount() {
    window.addEventListener('error', this.onError);
    window.addEventListener('unhandledrejection', this.onRejection);
  }
  componentWillUnmount() {
    window.removeEventListener('error', this.onError);
    window.removeEventListener('unhandledrejection', this.onRejection);
  }

  render() {
    return this.state.hasError ? <ErrorScreen error={this.state.error} /> : this.props.children;
  }
}

function ErrorScreen({ error }: { error: unknown }) {
  const { t } = useI18n();
  return (
    <main role="alert" className="min-h-full grid place-items-center p-6">
      <div className="w-full max-w-[480px] bg-graphite rounded-lg hairline shadow-panel p-6 sm:p-8">
        <h1 className="text-heading font-normal">{t.error.title}</h1>
        <p className="mt-3 text-chalk leading-[1.5]">{t.error.body}</p>
        <button type="button" onClick={() => location.reload()} className="mt-6 min-h-11 px-5 rounded-pill bg-bone text-ink press">{t.error.reload}</button>
        <details className="mt-6 text-fog">
          <summary className="cursor-pointer min-h-11 flex items-center">{t.error.details}</summary>
          <pre className="mt-2 p-3 rounded-sm bg-charcoal text-xs text-chalk whitespace-pre-wrap break-words">{String(error instanceof Error ? error.stack ?? error.message : error)}</pre>
        </details>
      </div>
    </main>
  );
}
