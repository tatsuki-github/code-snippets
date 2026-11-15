/**
 * ErrorBoundary — 子コンポーネントの描画エラーを捕捉してフォールバックを表示
 *
 * 設計参考: React 公式のエラーバウンダリーパターン
 * - fallback に関数を渡すとエラーと reset を受け取れる。resetKeys が変わると自動で復帰
 * - onError でログ送信などを差し込める
 */

import { Component, ErrorInfo, ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((args: { error: Error; reset: () => void }) => ReactNode);
  onError?: (error: Error, info: ErrorInfo) => void;
  resetKeys?: unknown[];
}

interface State {
  error: Error | null;
}

const sameKeys = (a: unknown[] = [], b: unknown[] = []) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  override componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.error && !sameKeys(prev.resetKeys, this.props.resetKeys)) this.reset();
  }

  reset = () => this.setState({ error: null });

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback } = this.props;
    if (typeof fallback === "function") return fallback({ error, reset: this.reset });
    if (fallback !== undefined) return fallback;
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-semibold">問題が発生しました</p>
        <p className="mt-1 break-words">{error.message}</p>
        <button type="button" onClick={this.reset} className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700">
          再試行
        </button>
      </div>
    );
  }
}
