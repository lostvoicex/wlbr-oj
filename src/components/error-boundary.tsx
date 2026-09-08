"use client";

import React from "react";

function ErrorScreen({
  error,
  onRetry,
}: {
  error: Error | null;
  onRetry: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf7f2] px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-3xl">
          🛠️
        </div>
        <h1 className="mb-2 text-xl font-black text-slate-800">
          哎哟，页面有点小状况
        </h1>
        <p className="mb-1 text-sm text-slate-500">
          可能是网络开小差了，或者服务器还在准备中，别担心！
        </p>
        {error && (
          <p className="mb-4 text-xs text-slate-400">{error.message}</p>
        )}
        <button
          onClick={onRetry}
          className="rounded-full bg-[#ff7a45] px-8 py-3 text-base font-bold text-white shadow-md transition hover:brightness-105 active:scale-95"
        >
          点我重新加载
        </button>
      </div>
    </div>
  );
}

/**
 * 全局错误边界：任何子组件渲染抛错都不会白屏，
 * 而是给出少儿化友好提示 + 重试按钮。
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[ErrorBoundary]", error);
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorScreen
          error={this.state.error}
          onRetry={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}

/** 可复用的接口错误提示块（区分“加载失败 / 空数据”）。 */
export function FetchError({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex w-full flex-col items-center justify-center rounded-2xl bg-white/70 px-6 py-10 text-center">
      <div className="mb-2 text-3xl">🌧️</div>
      <p className="mb-4 text-slate-600">
        {message || "网络开小差啦，点我重试"}
      </p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-full border border-[#ff7a45] px-6 py-2 text-sm font-bold text-[#ff7a45] transition hover:bg-[#ff7a45]/10 active:scale-95"
        >
          再试一次
        </button>
      )}
    </div>
  );
}