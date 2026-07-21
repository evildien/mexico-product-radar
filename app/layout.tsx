import type { Metadata } from "next";
import "./globals.css";

const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_ORIGIN ?? "https://mexico-product-radar.pages.dev";

export const metadata: Metadata = {
  title: { default: "墨西哥选品雷达", template: "%s" },
  description: "每日追踪墨西哥 TK、Mercado Libre 与 Temu 的带电带芯片热卖选品。",
  openGraph: { title: "墨西哥选品雷达", description: "每日一款带电带芯片产品，保留价格、证据、风险和历史记录。", type: "website", locale: "zh_CN", images: [{ url: `${SITE_ORIGIN}/og.png`, width: 1734, height: 907, alt: "墨西哥选品雷达" }] },
  twitter: { card: "summary_large_image", title: "墨西哥选品雷达", description: "每日一款 · 数据有据 · 历史可查", images: [`${SITE_ORIGIN}/og.png`] },
};

export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) { return <html lang="zh-CN"><body>{children}</body></html>; }
