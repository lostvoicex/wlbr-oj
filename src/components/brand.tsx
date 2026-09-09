import React from "react";

/**
 * 品牌 Logo。
 * 使用真实机构 logo（透明横幅图 /logo.png，990×228）。
 */
export function BrandLogo({
  size = 40,
  variant = "light",
  className = "",
}: {
  size?: number;
  /** 兼容保留：透明图在浅/深背景均适用，无需底色 */
  variant?: "light" | "white";
  className?: string;
}) {
  void variant; // 兼容历史调用，透明图不依赖底色
  return (
    <img
      src="/logo.png"
      alt={BRAND_NAME}
      width={990}
      height={228}
      loading="lazy"
      className={`h-auto w-auto shrink-0 object-contain ${className}`}
      style={{ height: size }}
    />
  );
}

/** 品牌名（统一从此处改，避免散落硬编码） */
export const BRAND_NAME = "wlbr小助手";
