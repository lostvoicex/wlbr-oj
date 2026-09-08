import React from "react";

/**
 * 品牌 Logo 位（占位）。
 * 明天替换为真实 logo 时：把 <LogoPlaceholder> 内部换成
 * <img src="/logo.png" alt="wlbr小助手" className="h-full w-full object-contain" /> 即可，
 * 外层圆角/尺寸容器保持不变。
 */
export function BrandLogo({
  size = 40,
  variant = "light",
  className = "",
}: {
  size?: number;
  /** light=浅色底（用于深色/渐变导航）；white=白底下浅色描边（用于浅色背景） */
  variant?: "light" | "white";
  className?: string;
}) {
  const box =
    variant === "light"
      ? "bg-white/90 text-indigo-500 shadow-md"
      : "bg-indigo-50 text-indigo-500 ring-1 ring-indigo-100";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl ${box} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {/* 占位小图标，明天替换为真实 logo 图片 */}
      <span style={{ fontSize: size * 0.5 }}>🚀</span>
    </span>
  );
}

/** 品牌名（统一从此处改，避免散落硬编码） */
export const BRAND_NAME = "wlbr小助手";
