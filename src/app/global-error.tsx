"use client";

/**
 * 全局根错误边界（App Router 约定文件）。
 * 当 root layout 本身或整棵树抛出未被内层 ErrorBoundary 捕获的错误时，
 * Next 会渲染本页，替换整个 document，确保绝不白屏 / about:blank。
 */
import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("[GlobalError]", error);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf7f2",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 420,
            background: "#fff",
            borderRadius: 24,
            padding: 32,
            textAlign: "center",
            boxShadow: "0 10px 30px rgba(0,0,0,0.06)",
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 12 }}>🛠️</div>
          <h1 style={{ fontSize: 20, fontWeight: 900, color: "#1f2937", margin: "0 0 8px" }}>
            哎哟，页面有点小状况
          </h1>
          <p style={{ fontSize: 14, color: "#6b7280", margin: "0 0 20px" }}>
            可能是网络开小差了，或者服务器还在准备中，别担心，点下面按钮试试！
          </p>
          <button
            onClick={reset}
            style={{
              background: "#ff7a45",
              color: "#fff",
              border: "none",
              borderRadius: 999,
              padding: "12px 32px",
              fontSize: 16,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            点我重新加载
          </button>
        </div>
      </body>
    </html>
  );
}
