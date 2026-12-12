import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AntiReaGuard } from "../components/AntiReaGuard";
import { FeedbackWidget } from "../components/FeedbackWidget";
import { GlobalCommandPalette } from "../components/GlobalCommandPalette";
import { OfflineIndicator } from "../components/OfflineIndicator";
import { PWARegister } from "../components/PWARegister";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
});

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#5b55ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f19" },
  ],
};

export const metadata: Metadata = {
  title: "FlowBoard | Backlog Proyek & Sinkronisasi CLI",
  description: "Kelola backlog proyek Kanban bersama tim, jalankan di desktop/lokal/WiFi, dan sinkronkan ke kode lokal lewat CLI.",
  authors: [{ name: "Putu Sutha Satyawan", url: "https://github.com/Temlearnt" }],
  creator: "Putu Sutha Satyawan",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FlowBoard",
  },
  icons: {
    icon: [
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "FlowBoard | Backlog Proyek & Sinkronisasi CLI",
    description: "Kelola backlog proyek Kanban bersama tim, jalankan di desktop/lokal/WiFi, dan sinkronkan ke kode lokal lewat CLI.",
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
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script
          id="flowboard-theme-init"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('flowboard.theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-[#F8FAFC] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 transition-colors">
        <AntiReaGuard />
        <PWARegister />
        <OfflineIndicator />
        {children}
        <Suspense fallback={null}>
          <GlobalCommandPalette />
        </Suspense>
        <FeedbackWidget />
      </body>
    </html>
  );
}
