import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { FeedbackWidget } from "../components/FeedbackWidget";
import { PWARegister } from "../components/PWARegister";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FlowBoard | Backlog Proyek Anda",
  description: "Kelola proyek dan backlog Kanban, lalu sinkronkan snapshot melalui CLI FlowBoard.",
  openGraph: {
    title: "FlowBoard | Backlog Proyek Anda",
    description: "Kelola proyek dan backlog Kanban, lalu sinkronkan snapshot melalui CLI FlowBoard.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><PWARegister />{children}<FeedbackWidget /></body>
    </html>
  );
}
