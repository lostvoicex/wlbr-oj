import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ErrorBoundary } from '@/components/error-boundary';

export const metadata: Metadata = {
  title: {
    default: 'wlbr小助手 | 少儿在线刷题',
    template: '%s | wlbr小助手',
  },
  description:
    '面向 9~12 岁少儿的编程在线刷题平台，支持 C++ 与 Python，趣味题目 + AI 助教陪学。',
};

// 三端（手机 / 平板 / 桌面）自适应：保证移动端按设备宽度正确缩放
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#ff7a45',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <ErrorBoundary>{children}</ErrorBoundary>
      </body>
    </html>
  );
}