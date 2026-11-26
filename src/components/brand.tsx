import React from "react";

/** 品牌名（统一从此处改，避免散落硬编码） */
export const BRAND_NAME = "瓦力贝尔成长智学平台";

/** 方形机器人 logo（256×256，透明底）—— 小尺寸位置、导航、favicon 用 */
const LOGO_ICON = "/logo_icon.png";
/** 横向完整 logo（robot + 机构全称，990×228，透明底）—— 登录页等大 logo 位用 */
const LOGO_FULL = "/logo_full.png";

/**
 * 品牌方形图标。适用于小尺寸位置（导航 34-40px）。
 * 外层为白色圆角衬底 + 轻投影，保证黑色机器人图案在浅色 / 深色导航上都清晰可见。
 */
export function BrandLogo({
  size = 40,
  variant = "light",
  className = "",
}: {
  size?: number;
  /** 兼容保留：白底圆角衬底在浅/深背景均适用，不随 actual 变色 */
  variant?: "light" | "white";
  className?: string;
}) {
  void variant;
  // 随尺寸微调内边距，让机器人图案在衬底内留白舒适
  const pad = size >= 36 ? 6 : 5;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm ${className}`}
      style={{ width: size, height: size, padding: pad }}
      role="img"
      aria-label={BRAND_NAME}
    >
      <img
        src={LOGO_ICON}
        alt={BRAND_NAME}
        width={256}
        height={256}
        loading="lazy"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

/**
 * 横向完整 logo（robot + 机构全称）。
 * 登录页等突出品牌的大 logo 位使用：透明底直接放置，不加白色圆角底块。
 */
export function BrandLogoFull({
  height = 64,
  className = "",
}: {
  height?: number;
  className?: string;
}) {
  // 横版 logo 原始比例 990:228。按高度推导等比宽度，再用 min(...,100%) 保证窄屏不溢出；
  // 不写死 height、不加 shrink-0，避免在 flex 容器里把页面撑宽产生横向滚动。
  const derivedWidth = Math.round((height * 990) / 228);
  return (
    <img
      src={LOGO_FULL}
      alt={BRAND_NAME}
      width={990}
      height={228}
      loading="lazy"
      draggable={false}
      className={`mx-auto block h-auto w-auto max-w-full object-contain ${className}`}
      style={{ width: `min(${derivedWidth}px, 100%)` }}
    />
  );
}