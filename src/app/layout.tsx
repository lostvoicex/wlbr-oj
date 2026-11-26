import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ErrorBoundary } from '@/components/error-boundary';

export const metadata: Metadata = {
  title: {
    default: '瓦力贝尔成长智学平台',
    template: '%s | 瓦力贝尔成长智学平台',
  },
  description: '瓦力贝尔成长智学平台：少儿编程练习、智能组卷与成长报告',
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